import { describe, expect, it } from "vitest";
import { inventedPdb, listedEntry } from "../../testing/inventedChain";
import { readStructures } from "../io/structures";
import { withAdded } from "./biopolymer";
import { pdbSaid, type PdbSpokenOf } from "./pdbSaid";
import { writePdb } from "./pdbWriter";

/** An invented entry of residues in chains, as Meno opens it. */
function entry(name: string, chains: string, change: (line: string) => string = (l) => l): PdbSpokenOf & { bonds: { a1: number; a2: number }[] } {
  const text = inventedPdb([...chains].map((chain, k) => ({ name: "GLY", chain, seq: k + 1 })));
  const m = readStructures("pdb", `${name}.pdb`, text.split("\n").map(change).join("\n")).molecules3d![0];
  return { atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer ?? m.fileResidues, name };
}
const letters = (molecules: Parameters<typeof writePdb>[0][number]) => [...new Set(writePdb([molecules]).split("\n").filter((l) => /^(ATOM|HETATM)/.test(l)).map((l) => l[21]))].join("");
const at = (x: number) => ({ x, y: 0, z: 0 });

describe("what the chemist reads of a PDB file before it is written", () => {
  it("is nothing of an entry written by itself as its file has it, nor of a molecule of one's own", () => {
    expect(pdbSaid([entry("one", "AB")])).toEqual([]);
    expect(pdbSaid([{ atoms: [{ el: "O", ...at(0) }] }])).toEqual([]);
  });

  it("names each entry whose chain's letter was taken, and the letter it is written with", () => {
    const [one, two] = [entry("1ONE", "A"), entry("2TWO", "A")];
    expect(pdbSaid([one, two])).toEqual(["2TWO's chain A is written as chain B."]);
    expect(letters([one, two])).toBe("AB");
    // (a letter that another entry has is not given out, whichever comes first)
    expect(pdbSaid([one, two, entry("3TRE", "BC")])).toEqual(["2TWO's chain A is written as chain D."]);
    expect(pdbSaid([entry("1ONE", "ABC"), entry("2TWO", "ABC")])).toEqual(["2TWO's chains A, B and C are written as chains D, E and F."]);
    // (one entry twice, and one that has no name)
    expect(pdbSaid([one, one, one])).toEqual(["The second 1ONE's chain A is written as chain B.", "The third 1ONE's chain A is written as chain C."]);
    expect(pdbSaid([one, { ...two, name: undefined }])).toEqual(["The second molecule's chain A is written as chain B."]);
  });

  it("says of a chain without a letter that it is given one, where another has none too", () => {
    const [one, two] = ["1ONE", "2TWO"].map((name) => entry(name, " "));
    expect(one.biopolymer!.residues[0].chain).toBe("");
    expect(pdbSaid([one, two])).toEqual(["2TWO's chain that has no letter is written as chain A."]);
    expect(letters([one, two])).toBe(" A");
  });

  it("counts the chains of an entry, and the entries, where they are too many to name", () => {
    const [one, two] = ["1ONE", "2TWO"].map((name) => entry(name, "ABCDE"));
    expect(pdbSaid([one, two])).toEqual(["2TWO's chains are written with other letters: 5 of them have a letter that a chain before them has."]);
    expect(pdbSaid("123456".split("").map((n) => entry(n, "A")))).toEqual(["5 chains are written with a letter other than their own, which a chain before them has."]);
  });

  it("says of chains of two letters how they are written: with both, or with one where a residue's name takes the column", () => {
    const two = (name: string, chains: string[], residue?: string) => {
      const m = entry(name, "A".repeat(chains.length));
      return { ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r, i) => ({ ...r, chain: chains[i], ends: true as const, name: residue && !i ? residue : r.name })) } };
    };
    const rest = "written with both letters, as other programs' files have such chains: the format itself has room for one.";
    expect(pdbSaid([two("1ONE", ["BA"])])).toEqual([`Chain BA is ${rest}`]);
    expect(pdbSaid([two("1ONE", ["BA", "CA", "A"])])).toEqual([`Chains BA and CA are ${rest}`]);
    expect(pdbSaid([two("1ONE", ["BA", "CA", "DA", "EA", "FA"])])).toEqual([`5 chains are ${rest}`]);
    const four = "GLYP is written with all four letters, as simulation programs' files have such names: the format itself has room for three.";
    expect(pdbSaid([two("1ONE", ["BA"], "GLYP")])).toEqual(["1ONE's chain BA is written as chain A.", four]);
    expect(pdbSaid([two("1ONE", ["BA", "CA", "AB", "D"], "GLYP")])).toEqual(["1ONE's chains BA, CA and AB are written as chains A, B and C.", four]);
    // (more than are named, some of them for another chain's letter before them; and of more entries than are named)
    const many = two("2TWO", ["BA", "CA", "DA", "EA", "F"], "GLYP");
    expect(pdbSaid([entry("1ONE", "F"), many])).toEqual(["2TWO's chains are written with other letters: 1 of them have a letter that a chain before them has, 4 of them have two letters, and are written with one.", four]);
    expect(pdbSaid([..."123456"].map((n) => two(n, ["BA"], "GLYP")))).toEqual(["6 chains are written with a letter other than their own.", four]);
    // (one entry twice: the second's chain with a letter of its own)
    expect(pdbSaid([two("1ONE", ["BA"]), two("2TWO", ["BA"])])).toEqual(["2TWO's chain BA is written as chain A.", `Chain BA is ${rest}`]);
  });

  it("says why chains past the letters there are cannot be written, as the writer refuses them", () => {
    const one = entry("1ONE", "A");
    // (an entry of an atom in each of the 62 chains there are letters for)
    const many = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"];
    const residues = many.map((chain) => ({ ...one.biopolymer!.residues[0], chain }));
    const all = [{ name: "ALL", atoms: many.map((_, i) => ({ el: "C", ...at(9 * i) })), bonds: [], biopolymer: { names: many.map(() => "CA"), residueOf: many.map((_, i) => i), residues, structure: many.map(() => null), entry: {} } }, one];
    const why = "A PDB file gives each chain one letter or digit, and there are more chains here than those.";
    expect(pdbSaid(all)).toEqual([why]);
    expect(() => writePdb([all])).toThrow(why);
    expect(letters([all[0]])).toHaveLength(62);
  });

  it("says that the occupancies and B factors of an entry saved before Meno kept them are not known, and what is written", () => {
    const { names, residueOf, residues, structure } = entry("3NIR", "A").biopolymer!;
    const old = { ...entry("3NIR", "A"), biopolymer: { names, residueOf, residues, structure } };
    const said = "3NIR's occupancies and B factors are not known, as an earlier version of Meno kept none: 1.00 and 0.00 are written. Open the file again to have them.";
    expect(pdbSaid([old])).toEqual([said]);
    expect(writePdb([[old]]).split("\n")[0].slice(54, 66)).toBe("  1.00  0.00");
    // (beside one that has them: of the one alone)
    expect(pdbSaid([entry("1ONE", "B"), old])).toEqual([said]);
    // (kept, though its file says nothing more: known)
    expect(entry("3NIR", "A").biopolymer!.entry).toEqual({});
  });

  it("says the same of a file that leaves them out for an atom", () => {
    const none = entry("made", "A", (l) => (/ CA /.test(l) ? l.slice(0, 54) + " ".repeat(12) + l.slice(66) : l));
    expect(pdbSaid([none])).toEqual(["Made's file gives no occupancy or B factor for some atoms, so they are not known: 1.00 and 0.00 are written."]);
  });

  it("says that atoms given in more than one place are written in the one shown, in whichever model, and how many are not shown at all", () => {
    const m = entry("made", "A");
    const none = m.atoms.map(() => "");
    const its = (more: Partial<NonNullable<PdbSpokenOf["biopolymer"]>>): PdbSpokenOf => ({ ...m, biopolymer: { ...m.biopolymer!, ...more } });
    const one = "Atoms the file opened gives in more than one place are written in the one shown.";
    expect(pdbSaid([its({ altLocs: ["A", ...none.slice(1)] })])).toEqual([one]);
    expect(pdbSaid([its({ models: [{}, { altLocs: ["B", ...none.slice(1)] }] })])).toEqual([one]);
    expect(pdbSaid([its({ entry: { elsewhere: 1 } })])).toEqual(["1 atom the file opened gives only in a place that is not shown is not written."]);
    expect(pdbSaid([its({ altLocs: ["A", ...none.slice(1)], entry: { elsewhere: 1200 } })])).toEqual([one, "1,200 atoms the file opened gives only in a place that is not shown are not written."]);
  });

  it("names the residues whose names have four letters, once each", () => {
    const four = (...names: string[]) => {
      const m = entry("made", "A".repeat(names.length));
      return pdbSaid([{ ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r, i) => ({ ...r, name: names[i % names.length], seq: i + 1 })) } }]);
    };
    const rest = "written with all four letters, as simulation programs' files have such names: the format itself has room for three.";
    expect(four("POPC")).toEqual([`POPC is ${rest}`]);
    expect(four("POPC", "TIP3", "POPC", "GLY")).toEqual([`POPC and TIP3 are ${rest}`]);
    expect(four("AAA1", "AAA2", "AAA3", "AAA4", "AAA5")).toEqual([`5 residue names are ${rest}`]);
  });

  it("says that numbers past the columns are written with a letter first", () => {
    const { atoms, biopolymer } = entry("made", "A");
    const at = (seq: number, n = atoms.length): PdbSpokenOf => ({ atoms: Array.from({ length: n }, () => atoms[0]), biopolymer: { ...biopolymer!, names: Array.from({ length: n }, () => ""), residueOf: Array.from({ length: n }, () => 0), residues: [{ ...biopolymer!.residues[0], ends: true as const, seq }] } });
    const rest = "are written with a letter first, as other large files have them:";
    expect(pdbSaid([at(9_999)])).toEqual([]);
    expect(pdbSaid([at(10_000)])).toEqual([`Residue numbers past 9,999 ${rest} A000 is 10,000.`]);
    // (the end of its chain is numbered with its atoms)
    expect(pdbSaid([at(1, 99_998)])).toEqual([]);
    expect(pdbSaid([at(1, 99_999)])).toEqual([`Atom numbers past 99,999 ${rest} A0000 is 100,000.`]);
    expect(pdbSaid([at(10_000, 99_999)])).toEqual([`Residue numbers past 9,999 and atom numbers past 99,999 ${rest} A000 is 10,000.`]);
  });

  it("says that a ligand's added hydrogens have names of Meno's own, and that no B factor is known of any added", () => {
    const m = listedEntry([
      { record: "HETATM", name: "C1", res: "EOH", seq: 1, at: at(0), el: "C" },
      { record: "HETATM", name: "O", res: "EOH", seq: 1, at: at(1.43), el: "O" },
      { record: "HETATM", name: "C1", res: "MOH", seq: 2, at: at(9), el: "C" },
      { name: "CB", res: "ALA", seq: 3, at: at(19), el: "C" },
      { record: "HETATM", name: "O", res: "HOH", seq: 4, at: at(29), el: "O" },
    ]);
    const bp = m.fileResidues!;
    const given = (on: number[], by: "chosen" | "dictionary"): PdbSpokenOf => ({
      atoms: [...m.atoms, ...on.map((i) => ({ el: "H", ...at(m.atoms[i].x), y: 1 }))],
      biopolymer: withAdded(bp, on.map((i) => ({ name: "H", on: i }))),
      hydrogensAdded: [{ by, atoms: on }],
    });
    const names = (which: string) => `The hydrogens added to ${which} have names of Meno's own, not the CCD's.`;
    const factors = "The B factors of the hydrogens added are not known: 0.00 is written for them.";
    expect(pdbSaid([given([0, 0], "chosen")])).toEqual([names("the ligand EOH"), factors]);
    expect(pdbSaid([given([0, 2], "chosen")])).toEqual([names("the ligands EOH and MOH"), factors]);
    // (from the dictionary, a chain's and water's: its names - and no hydrogen given, none)
    expect(pdbSaid([given([0], "dictionary")])).toEqual([factors]);
    expect(pdbSaid([given([3, 4], "chosen")])).toEqual([factors]);
    expect(pdbSaid([{ ...given([0], "chosen"), hydrogensAdded: undefined }])).toEqual([]);
  });
});

describe("what the card says of bond orders", () => {
  const atoms = [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.2, y: 0, z: 0 }];

  it("says that a PDB file holds none, with how many bonds lose theirs", () => {
    expect(pdbSaid([{ atoms, bonds: [{ a1: 0, a2: 1, order: 2 }] }])).toEqual(["A PDB file holds no bond orders: 1 bond's order is not written."]);
    expect(pdbSaid([{ atoms, bonds: [{ a1: 0, a2: 1, order: 3 }, { a1: 0, a2: 1, order: 1 }] }, { atoms, bonds: [{ a1: 0, a2: 1, order: 4 }, { a1: 0, a2: 1, order: 1, quadruple: true }] }])).toEqual(["A PDB file holds no bond orders: 3 bonds' orders are not written."]);
  });

  it("counts a ligand's and none of a chain's own residues, whose orders their names give", () => {
    const m = listedEntry([
      { name: "C", res: "ALA", seq: 1, at: at(0), el: "C" },
      { name: "O", res: "ALA", seq: 1, at: at(1.2), el: "O" },
      { record: "HETATM", name: "C1", res: "FOR", seq: 2, at: at(9), el: "C" },
      { record: "HETATM", name: "O1", res: "LIG", seq: 3, at: at(10.2), el: "O" },
    ]);
    const spoken = (bonds: PdbSpokenOf["bonds"]): PdbSpokenOf => ({ atoms: m.atoms, biopolymer: m.fileResidues!, bonds });
    expect(pdbSaid([spoken([{ a1: 0, a2: 1, order: 2 }])])).toEqual([]);
    expect(pdbSaid([spoken([{ a1: 0, a2: 1, order: 2 }, { a1: 2, a2: 3, order: 2 }])])).toEqual(["A PDB file holds no bond orders: 1 bond's order is not written."]);
  });

  it("says nothing where every bond is single", () => {
    expect(pdbSaid([{ atoms, bonds: [{ a1: 0, a2: 1, order: 1 }] }])).toEqual([]);
  });
});
