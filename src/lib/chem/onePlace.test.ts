import { describe, expect, it } from "vitest";
import { inOnePlace } from "./onePlace";
import type { PdbAtom } from "./pdb";

/** An atom of an invented residue: `name place`, the place blank for its one, and where it is. */
const atom = (called: string, x: number, y = 0, z = 0, residue: Partial<PdbAtom> = {}): PdbAtom => {
  const [name, altLoc = ""] = called.split(" ");
  return { record: "ATOM", serial: 1, name, altLoc, resName: "LYS", chainID: "A", resSeq: 1, iCode: "", x, y, z, element: name[0], ...residue };
};
const shown = (atoms: PdbAtom[]) => inOnePlace({ atoms, chainEnds: [] }).atoms.map((a) => (a.altLoc ? `${a.name} ${a.altLoc}` : a.name));
const elsewhere = (atoms: PdbAtom[]) => inOnePlace({ atoms, chainEnds: [] }).elsewhere;

/** A backbone, in one place: a nitrogen, its carbon, and that one's next. */
const CHAIN = [atom("N", 0), atom("CA", 1.46), atom("CB", 2, 1.4)];

describe("which atoms are shown of a file that gives some in more than one place", () => {
  it("are a residue's in the first place it gives that has every atom of it, with those that have one place", () => {
    const both = [...CHAIN, atom("CG A", 3.5, 1.4), atom("CG B", 2, 2.9), atom("HG A", 4, 2.3), atom("HG B", 1.1, 3.4)];
    expect(shown(both)).toEqual(["N", "CA", "CB", "CG A", "HG A"]);
    expect(elsewhere(both)).toBe(0);
    // (its hydrogen given at the second alone: the second, whole - never one place's hydrogen on the other's carbon)
    const second = both.filter((a) => !(a.name === "HG" && a.altLoc === "A"));
    expect(shown(second)).toEqual(["N", "CA", "CB", "CG B", "HG B"]);
    expect(elsewhere(second)).toBe(0);
    // (and of three, the first that has them all)
    const third = [...both.filter((a) => a.name !== "HG"), atom("CG C", 1, 2.4), atom("HG C", 0.2, 3), atom("CG D", 2, 1.4, 1.5), atom("HG D", 2, 2.3, 2)];
    expect(shown(third)).toEqual(["N", "CA", "CB", "CG C", "HG C"]);
  });

  it("are the first place's where none has every atom, and with them what another place alone gives on an atom that has one", () => {
    // (H1 on the nitrogen at B, HB2 at A: neither place has both)
    const amine = [...CHAIN, atom("CG A", 3.5, 1.4), atom("CG B", 2, 2.9), atom("HB2 A", 1.5, 1.9, 0.8), atom("H1 B", -0.4, 0.9), atom("H2 B", -0.4, -0.5, 0.8), atom("H3 B", -0.4, -0.5, -0.8)];
    expect(shown(amine)).toEqual(["N", "CA", "CB", "CG A", "HB2 A", "H1 B", "H2 B", "H3 B"]);
    expect(elsewhere(amine)).toBe(0);
    // (one on an atom shown in another place is not, and is counted; nor is one that is on that)
    const off = [...amine, atom("HG B", 1.1, 3.4), atom("NZ B", 2.5, 4.2), atom("HZ B", 3.4, 4.4)];
    expect(shown(off)).toEqual(shown(amine));
    expect(elsewhere(off)).toBe(3);
    // (but one on another such that is on an atom in one place)
    expect(shown([...amine.slice(0, 6), atom("CD B", 2, 1.4, 1.5), atom("HD B", 2, 2.3, 2)])).toEqual(["N", "CA", "CB", "CG A", "HB2 A", "CD B", "HD B"]);
  });

  it("never have the hydrogens of two forms of one residue: a proton on one nitrogen at one place, on the other at the next", () => {
    // (a histidine's ring, in one place: 1.37 from each to the next, about its middle)
    const ring = ["CG", "ND1", "CE1", "NE2", "CD2"].map((name, k) => atom(name, 1.165 * Math.cos((2 * Math.PI * k) / 5), 1.165 * Math.sin((2 * Math.PI * k) / 5)));
    const out = (called: string, k: number, r: number) => atom(called, r * Math.cos((2 * Math.PI * k) / 5), r * Math.sin((2 * Math.PI * k) / 5));
    const forms = [...ring, out("HD1 A", 1, 2.18), out("HE2 B", 3, 2.18)];
    expect(shown(forms)).toEqual(["CG", "ND1", "CE1", "NE2", "CD2", "HD1 A"]);
    expect(elsewhere(forms)).toBe(1);
    // (a carbon's says nothing of the form)
    expect(shown([...forms, out("HE1 B", 2, 2.25)])).toEqual(["CG", "ND1", "CE1", "NE2", "CD2", "HD1 A", "HE1 B"]);
    // (and where the one place has both nitrogens' it is that place's form, whole)
    expect(shown([...forms, out("HD1 B", 1, 2.2)])).toEqual(["CG", "ND1", "CE1", "NE2", "CD2", "HE2 B", "HD1 B"]);
  });

  it("are all of a file that gives each atom once, whatever places it names, as Meno writes one: read again as it was shown", () => {
    // (a lysine's end at A, with its hydrogens, and those of its first nitrogen at B alone)
    const end = [atom("CE A", 5.5, 1.4), atom("NZ A", 7, 1.4), atom("HZ1 A", 7.4, 2.3), atom("H1 B", -0.4, 0.9)];
    expect(shown([...CHAIN, ...end])).toEqual(["N", "CA", "CB", "CE A", "NZ A", "HZ1 A", "H1 B"]);
    // (the nitrogen in one place too: its hydrogen is not the other's, moved)
    const one = [...CHAIN, atom("CE", 5.5, 1.4), atom("NZ", 7, 1.4), ...end.slice(2)];
    expect(shown(one)).toEqual(["N", "CA", "CB", "CE", "NZ", "HZ1 A", "H1 B"]);
  });

  it("are chosen residue by residue, each a run of atoms, and a chain ends after the last shown before its end", () => {
    const next = { resSeq: 2 };
    const atoms = [atom("CA A", 0), atom("CA B", 0.4), atom("CA A", 3.8, 0, 0, next), atom("CA B", 4.2, 0, 0, next), atom("CB B", 4.5, 1.4, 0, next), atom("CA B", 9, 0, 0, { resSeq: 1 })];
    const { atoms: is, chainEnds } = inOnePlace({ atoms, chainEnds: [0, 2, 5, 6] });
    expect(is.map((a) => a.x)).toEqual([0, 4.2, 4.5, 9]);
    expect(chainEnds).toEqual([0, 1, 3, 4]);
  });
});
