import { describe, expect, it } from "vitest";
import type { PdbAtom } from "./pdb";
import { mixedEntry } from "../../test/mixedEntry";
import { biopolymerOf } from "./biopolymer";
import { atomSaid, atomsOfResidues, bondSaid, MOST_NAMED, partsNamed, residueInChain, residueSaid, residuesNear, residuesOfAtoms, residuesOfChains, waterOf } from "./entryParts";

const { atoms, biopolymer } = mixedEntry();
const bp = biopolymer!;
const places = atoms.flatMap((a) => [a.x, a.y, a.z]);
const said = (residues: readonly number[]) => residues.map((r) => residueInChain(bp.residues[r]));
const names = (text: string, first?: string) => partsNamed(bp, atoms, text, first).map((p) => p.name);

describe("the parts of an entry", () => {
  it("names a residue by its name, its number and its insertion code, and its chain where the file gives one", () => {
    expect(residueSaid(bp.residues[3])).toBe("TYR 100A");
    expect(residueInChain(bp.residues[3])).toBe("TYR 100A (A)");
    expect(residueInChain({ ...bp.residues[0], chain: "" })).toBe("HIS 57");
  });

  it("says an atom by its residue, its chain and its name, and a bond by its residue, or both it joins", () => {
    expect(atomSaid(bp, 11)).toBe("TYR 100A (A) CB");
    expect(bondSaid(bp, 9, 11)).toBe("TYR 100A (A)");
    expect(bondSaid(bp, 2, 16)).toBe("HIS 57 (A), LEU 57 (H)");
  });

  it("has every atom of a residue, and of a chain all the file gives its letter: its ligand, its ion and its water too", () => {
    expect(atomsOfResidues(bp, [3])).toEqual([9, 10, 11]);
    const a = residuesOfChains(bp, ["A"]);
    expect(said(a)).toEqual(["HIS 57 (A)", "GLY 58 (A)", "SER 100 (A)", "TYR 100A (A)", "ASP 102 (A)", "STI 201 (A)", "ZN 202 (A)", "HOH 301 (A)", "HOH 57 (A)"]);
    expect(atomsOfResidues(bp, a)).toHaveLength(15 + 2 + 1 + 2);
    expect(atomsOfResidues(bp, residuesOfChains(bp, ["B"]))).toHaveLength(4);
    expect(atomsOfResidues(bp, residuesOfChains(bp, ["A", "B", "H"]))).toHaveLength(atoms.length);
    expect(said(waterOf(bp))).toEqual(["HOH 301 (A)", "HOH 57 (A)", "HOH 301 (H)"]);
  });

  it("says which residues some atoms are of, each once", () => {
    expect(residuesOfAtoms(bp, [0, 2, 9])).toEqual([0, 3]);
    expect(residuesOfAtoms(bp, [])).toEqual([]);
  });

  it("finds what is near a ligand - within 4.5 A, atom to atom - the ion near a residue, and never water or itself", () => {
    const ligand = bp.residues.findIndex((r) => r.name === "STI" && r.chain === "A");
    // (GLY 58's CB is 3.5 A off; HIS 57's and SER 100's, 5.2 A; a water 2.4 A off is none)
    expect(said(residuesNear(bp, places, [ligand]))).toEqual(["GLY 58 (A)"]);
    const zinc = bp.residues.findIndex((r) => r.name === "ZN");
    // (2.6 A off ASP 102's alpha carbon, 4.6 A off TYR 100A's)
    expect(said(residuesNear(bp, places, [zinc]))).toEqual(["ASP 102 (A)"]);
    expect(said(residuesNear(bp, places, [4]))).toEqual(["TYR 100A (A)", "ZN 202 (A)"]);
    expect(residuesNear(bp, places, [])).toEqual([]);
  });

  it("finds by the frame shown, not by the first", () => {
    const ligand = bp.residues.findIndex((r) => r.name === "STI" && r.chain === "A");
    const moved = atoms.flatMap((a, i) => (bp.residueOf[i] === ligand ? [a.x, a.y + 30, a.z] : [a.x, a.y, a.z]));
    expect(said(residuesNear(bp, moved, [ligand]))).toEqual(["VAL 58 (H)", "STI 201 (H)"]);
  });

  it("is the same found through its cubes as by every pair of atoms", () => {
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cloud = atoms.flatMap(() => [next() * 16 - 8, next() * 16 - 8, next() * 16 - 8]);
    for (let r = 0; r < bp.residues.length; r++) {
      const own = atomsOfResidues(bp, [r]);
      const plain = bp.residues.flatMap((x, k) =>
        k !== r && x.name !== "HOH" && atomsOfResidues(bp, [k]).some((i) => own.some((j) => Math.hypot(cloud[3 * i] - cloud[3 * j], cloud[3 * i + 1] - cloud[3 * j + 1], cloud[3 * i + 2] - cloud[3 * j + 2]) <= 4.5)) ? [k] : [],
      );
      expect(residuesNear(bp, cloud, [r])).toEqual(plain);
    }
  });
});

describe("a part of an entry typed", () => {
  it("is a residue by its number, one for each chain that has it: the pointer's chain first, water last", () => {
    expect(names("57")).toEqual(["HIS 57 (A)", "LEU 57 (H)", "HOH 57 (A)"]);
    expect(names("57", "H")).toEqual(["LEU 57 (H)", "HIS 57 (A)", "HOH 57 (A)"]);
    expect(names("57", "A")).toEqual(["HIS 57 (A)", "LEU 57 (H)", "HOH 57 (A)"]);
    expect(names("102")).toEqual(["ASP 102 (A)"]);
    expect(names("999")).toEqual([]);
  });

  it("is a residue by its number with its name, its letter or its chain, however they are written", () => {
    for (const text of ["HIS 57", "his57", "A HIS 57", "HIS A 57", "a/his/57", " HIS 57 "]) expect(names(text), text).toEqual(["HIS 57 (A)"]);
    expect(names("L57")).toEqual(["LEU 57 (H)"]);
    expect(names("A 57")).toEqual(["HIS 57 (A)", "HOH 57 (A)"]);
    expect(names("A:58")).toEqual(["GLY 58 (A)"]);
    expect(names("HIS 58")).toEqual([]);
    expect(names("B HIS 57")).toEqual([]);
  });

  it("reads a letter that is a chain's and an amino acid's as both", () => {
    expect(names("H57")).toEqual(["HIS 57 (A)", "LEU 57 (H)"]);
  });

  it("takes a letter after the number for its insertion code, or else its chain", () => {
    expect(names("100")).toEqual(["SER 100 (A)", "TYR 100A (A)"]);
    expect(names("100A")).toEqual(["TYR 100A (A)"]);
    expect(names("57H")).toEqual(["LEU 57 (H)"]);
    expect(names("100Z")).toEqual([]);
  });

  it("is every residue of a name, and each; a chain; the ligands; the water", () => {
    expect(names("STI")).toEqual(["All 2 STI", "STI 201 (A)", "STI 201 (H)"]);
    expect(names("sti h")).toEqual(["STI 201 (H)"]);
    expect(names("zn")).toEqual(["ZN 202 (A)"]);
    expect(names("chain h")).toEqual(["Chain H"]);
    expect(names("H")).toEqual(["Chain H"]);
    expect(names("h")).toEqual([]);
    expect(names("chain Z")).toEqual([]);
    expect(names("ligand")).toEqual(["STI 201 (A)", "STI 201 (H)", "ZN 202 (A)"]);
    expect(names("water")).toEqual(["All water"]);
    expect(names("HOH")).toEqual(["All water"]);
    expect(partsNamed(bp, atoms, "HOH A")[0]).toEqual({ name: "All water in chain A", residues: [13, 14] });
    expect(partsNamed(bp, atoms, "DA")).toEqual([{ name: "DA 1 (B)", residues: [8] }]);
  });

  it("reads a residue as Meno writes it: its chain after its number, and its name there too", () => {
    for (const text of ["HIS 57 (A)", "HIS 57(A)", "his 57 a", "A HIS 57"]) expect(names(text), text).toEqual(["HIS 57 (A)"]);
    expect(names("57 LEU")).toEqual(["LEU 57 (H)"]);
    expect(names("TYR 100A (A)")).toEqual(["TYR 100A (A)"]);
    expect(names("HIS 57 (H)")).toEqual([]);
  });

  it("is nothing where the text names nothing of the entry: a SMILES, a molecule's name", () => {
    for (const text of ["", "CCO", "c1ccccc1", "benzene", "chain", "C6H6", "A B C 57"]) expect(names(text), text).toEqual([]);
  });

  it("offers a few at most, of many chains that have the number", () => {
    const peptide = (chain: string, x: number): PdbAtom => ({ record: "ATOM", serial: 0, name: "CA", altLoc: "", resName: "ALA", chainID: chain, resSeq: 7, iCode: "", x, y: 0, z: 0, element: "C" });
    const many = Array.from({ length: 20 }, (_, k) => peptide(String.fromCharCode(65 + k), 100 * k));
    const of = biopolymerOf(many, [], [])!;
    const at = many.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z }));
    expect(partsNamed(of, at, "7")).toHaveLength(MOST_NAMED);
    expect(partsNamed(of, at, "7", "T")[0].name).toBe("ALA 7 (T)");
    expect(partsNamed(of, at, "ALA").map((p) => p.name)).toEqual(["All 20 ALA"]);
  });
});
