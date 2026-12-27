import { describe, expect, it } from "vitest";
import type { Molecule3D } from "../store/types";
import { withoutAtoms } from "./withoutAtoms";

// Seven atoms in a line, each its own element to know it by, bonded each to the next; the third and the sixth go.
const EL = ["C", "N", "O", "F", "P", "S", "Cl"];
const GONE = new Set([2, 5]);
const residue = (name: string, seq: number) => ({ name, chain: "A", seq, iCode: "", standard: false });
const full = {
  id: 3,
  at: { x: 1, y: 2 },
  name: "seven",
  atoms: EL.map((el, i) => ({ el, x: i, y: 0, z: 0 })),
  bonds: [0, 1, 2, 3, 4, 5].map((i) => ({ a1: i, a2: i + 1, order: 1 })),
  biopolymer: {
    names: EL.map((el, i) => `${el}${i}`),
    residueOf: [0, 0, 1, 2, 2, 2, 3],
    residues: [residue("AAA", 1), residue("HOH", 2), residue("BBB", 3), residue("CCC", 4)],
    structure: ["helix", null, "strand", null],
    linksRead: true,
  },
  chainsDrawn: { primary: { ribbon: false, residues: { shown: [0, 2], hidden: [1, 3] } }, secondary: { residues: { shown: [1] } } },
  frames: [EL.flatMap((_, i) => [10 * i, 10 * i + 1, 10 * i + 2])],
  hydrogensAdded: [{ by: "chosen", atoms: [1, 2, 3] }, { by: "dictionary", atoms: [2, 5] }],
  ligandOrders: { 1: "estimated", 2: "assigned", 3: "dictionary" },
  unknownOrders: [2, 3, 6],
  measures: [{ id: 1, atoms: [0, 3] }, { id: 2, atoms: [1, 2] }, { id: 3, atoms: [6, 4, 3] }],
  drawnFrom: [null, 11, 12, 13, 14, 15, 16],
  centres: [{ metal: 6, atoms: [3, 4] }, { metal: 6, atoms: [4, 5] }, { metal: 2, atoms: [0, 1] }],
  stereo: { atoms: { 1: "R", 2: "S", 6: "S" }, bonds: { 0: "E", 1: "Z", 3: "Z" }, chosen: { atoms: [2, 6], bonds: [1, 3] }, shown: { atoms: [0, 5], bonds: [0] }, said: { atoms: { 3: "exchange", 5: "flat" }, bonds: { 3: "flat", 4: "flat" } } },
  atomNumbers: { kind: "own", atoms: [2, 4] },
  mapFrames: [null, [1, 2, 3, 4, 5, 6, 7]],
  locants: [[1, "1"], [2, "2"], [4, "3"]],
  mirrors: [[1, 0, 5, 3, 4, 2, 6], [2, 1, 0, 3, 4, 5, 6], null],
  energies: [-1.5],
  converged: ["yes"],
  imaginary: [[-300]],
  zero: { energy: -1.5, by: "" },
  calc: { readers: [] },
} as unknown as Molecule3D;

describe("a molecule in 3D with some of its atoms taken out", () => {
  const m = withoutAtoms(full, GONE);
  const by = (atoms: readonly number[]) => atoms.map((i) => m.atoms[i].el);

  it("says of the ones left what it said, at their new places", () => {
    expect(m.atoms.map((a) => a.el)).toEqual(["C", "N", "F", "P", "Cl"]);
    expect(m.bonds.map((b) => by([b.a1, b.a2]))).toEqual([["C", "N"], ["F", "P"]]);
    expect(m.biopolymer).toEqual({ names: ["C0", "N1", "F3", "P4", "Cl6"], residueOf: [0, 0, 1, 1, 2], residues: [residue("AAA", 1), residue("BBB", 3), residue("CCC", 4)], structure: ["helix", "strand", null], linksRead: true });
    expect(m.frames).toEqual([[0, 1, 2, 10, 11, 12, 30, 31, 32, 40, 41, 42, 60, 61, 62]]);
    expect(m.ligandOrders).toEqual({ 1: "assigned", 2: "dictionary" });
    // (chosen to be seen: the residues they were, and nothing said where the one it was said of is gone)
    expect(m.chainsDrawn).toEqual({ primary: { ribbon: false, residues: { shown: [0, 1], hidden: [2] } } });
    expect(m.hydrogensAdded!.map((h) => [h.by, by(h.atoms)])).toEqual([["chosen", ["N", "F"]]]);
    expect(by(m.unknownOrders!)).toEqual(["F", "Cl"]);
    expect(m.drawnFrom).toEqual([null, 11, 13, 14, 16]);
    expect(m.centres!.map((c) => [m.atoms[c.metal].el, by(c.atoms)])).toEqual([["Cl", ["F", "P"]]]);
    expect(m.stereo).toEqual({ atoms: { 1: "R", 4: "S" }, bonds: { 0: "E", 1: "Z" }, chosen: { atoms: [4], bonds: [1] }, shown: { atoms: [0], bonds: [0] }, said: { atoms: { 2: "exchange" }, bonds: { 1: "flat" } } });
    expect(m.atomNumbers).toEqual({ kind: "own", atoms: [3] });
    expect(m.mapFrames).toEqual([null, [1, 2, 4, 5, 7]]);
    expect(m.locants).toEqual([[1, "1"], [3, "3"]]);
    // (its first frame's two gone each other's images; the second's have one left the image of one gone)
    expect(m.mirrors).toEqual([[1, 0, 2, 3, 4], null, null]);
    expect([m.id, m.at, m.name]).toEqual([3, { x: 1, y: 2 }, "seven"]);
  });

  it("has what the file says of the ones left, their names and residues too where it has no chain", () => {
    const entry = { title: "AN INVENTED ENTRY" };
    const said = { ...full.biopolymer!, altLocs: ["", "", "", "A", "A", "B", ""], occupancies: [1, 1, 1, 0.5, 0.5, 0.25, 1], tempFactors: [1, 2, 3, 4, 5, 6, 7], entry };
    const left = { altLocs: ["", "", "A", "A", ""], occupancies: [1, 1, 0.5, 0.5, 1], tempFactors: [1, 2, 4, 5, 7], entry };
    expect(withoutAtoms({ ...full, biopolymer: said }, GONE).biopolymer).toEqual({ ...m.biopolymer, ...left });
    const { biopolymer: _, ...plain } = full;
    const alone = withoutAtoms({ ...plain, fileResidues: said }, GONE);
    expect([alone.fileResidues, alone.biopolymer]).toEqual([{ ...m.biopolymer, ...left }, undefined]);
  });

  it("without a measure of one that is gone, or what a calculation said of them all", () => {
    expect(m.measures!.map((x) => [x.id, by(x.atoms)])).toEqual([[1, ["C", "F"]], [3, ["Cl", "P", "F"]]]);
    expect([m.calc, m.energies, m.zero, m.converged, m.imaginary]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it("with nothing left said of nothing; and as it was, none taken", () => {
    const { atomNumbers, measures, centres, hydrogensAdded } = withoutAtoms({ ...full, atomNumbers: { ...full.atomNumbers!, atoms: [2, 5] }, measures: [full.measures![1]], centres: [full.centres![1]], hydrogensAdded: [full.hydrogensAdded![1]] }, GONE);
    expect([atomNumbers, measures, centres, hydrogensAdded]).toEqual([undefined, undefined, undefined, undefined]);
    expect(withoutAtoms(full, new Set())).toBe(full);
  });

  it("counts anew how many stand in one place with another", () => {
    const at = (x: number) => ({ el: "O", x, y: 0, z: 0 });
    const two = { ...full, atoms: [at(0), at(0), at(5), at(5), at(9), at(12), at(15)], together: 2 };
    expect(withoutAtoms(two, new Set([5])).together).toBe(2);
    expect(withoutAtoms(two, new Set([0])).together).toBe(1);
    expect(withoutAtoms(two, new Set([0, 3]))).not.toHaveProperty("together");
  });
});
