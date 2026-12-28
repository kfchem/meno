import { describe, expect, it } from "vitest";
import { readBiopolymer, withAdded, type Biopolymer } from "./biopolymer";
import { readRecords, recordsIn, recordsLeft, withEach, withFramesLeft, type EntryRecords, type FrameRecords } from "./entryRecords";

const at = (resName: string, seqNum: number, chainID = "A") => ({ resName, chainID, seqNum, iCode: "" });
const ENTRY: EntryRecords = {
  title: "AN INVENTED ENTRY",
  cell: { edges: [52, 58.6, 61.9], angles: [90, 104.5, 90], group: "P 1 21 1", z: 4 },
  sequences: { A: ["GLY", "CYS", "CYS"], "": ["DA"] },
  helices: [{ serNum: 1, helixID: "H1", init: at("GLY", 1), end: at("CYS", 3), helixClass: 5, comment: "short", length: 3 }],
  strands: [
    { strand: 1, sheetID: "S", numStrands: 2, init: at("GLY", 1), end: at("CYS", 2), sense: 0 },
    { strand: 2, sheetID: "S", numStrands: 2, init: at("CYS", 3), end: at("CYS", 3), sense: -1, registration: { cur: { ...at("CYS", 3), atom: "N" }, prev: { ...at("GLY", 1), atom: "O" } } },
  ],
  disulfides: [{ ends: [at("CYS", 2), at("CYS", 3)], symmetry: ["1555", "2655"], length: 2.04 }],
  links: [{ ends: [{ ...at("CYS", 2), atom: "SG", altLoc: "A" }, { ...at("ZN", 9), atom: "ZN", altLoc: "" }], symmetry: ["", ""] }],
  blank: true,
  elsewhere: 3,
};
/** What is said of the two atoms in a second frame and a third: other of the one, nothing of the other. */
const MODELS = [{ altLocs: ["B", ""], tempFactors: [3, 4] }, {}];
const ATOMS = { altLocs: ["", "A"], occupancies: [1, 0.35], tempFactors: [12.5, 0] };
const again = (x: unknown) => JSON.parse(JSON.stringify(x));

describe("what an entry's file says of it, kept with it", () => {
  it("reads back from a copy as it was, and nothing where nothing was kept", () => {
    expect(readRecords(again({ ...ATOMS, entry: ENTRY }), 2)).toEqual({ ...ATOMS, entry: ENTRY });
    expect(readRecords(again({ ...ATOMS, models: MODELS, entry: ENTRY }), 2)).toEqual({ ...ATOMS, models: MODELS, entry: ENTRY });
    expect(readRecords({}, 2)).toEqual({});
  });

  it("does not read where it does not fit its molecule's atoms, or any value it has is none of its kind", () => {
    expect(readRecords({ ...ATOMS }, 3)).toBeUndefined();
    /** Every place in `x` that holds a value, by its path. */
    const paths = (x: unknown): (string | number)[][] => (typeof x === "object" && x !== null ? Object.entries(x).flatMap(([k, v]) => [[k], ...paths(v).map((p) => [k, ...p])]) : []);
    const whole = again({ ...ATOMS, models: MODELS, entry: ENTRY });
    const taken: string[] = [];
    for (const path of paths(whole)) {
      // (a chain's own letter is a name of the file's: any text)
      const changed = again(whole);
      const last = path[path.length - 1];
      const holder = path.slice(0, -1).reduce((o, k) => o[k], changed);
      holder[last] = null;
      if (readRecords(changed, 2) !== undefined) taken.push(path.join("."));
    }
    expect(taken).toEqual([]);
  });

  it("is a hydrogen's as it is the atom's it is on - but its temperature factor, which nothing says", () => {
    const bp: Biopolymer = { names: ["N", "CB"], residueOf: [0, 1], residues: [1, 2].map((seq) => ({ name: "ALA", chain: "A", seq, iCode: "", standard: true })), structure: [null, "helix"], ...ATOMS, entry: ENTRY };
    const more = withAdded(bp, [{ name: "HB1", on: 1 }, { name: "H1", on: 0 }]);
    expect(more).toEqual({ ...bp, names: ["N", "CB", "HB1", "H1"], residueOf: [0, 1, 1, 0], altLocs: ["", "A", "A", ""], occupancies: [1, 0.35, 0.35, 1], tempFactors: [12.5, 0, 0, 0] });
    expect(readBiopolymer(again(more), 4)).toEqual(more);
    // (in every frame alike)
    const frames = withAdded({ ...bp, models: MODELS }, [{ name: "HB1", on: 1 }, { name: "H1", on: 0 }]);
    expect(frames).toEqual({ ...more, models: [{ altLocs: ["B", "", "", "B"], tempFactors: [3, 4, 0, 0] }, {}] });
    // (where the file says no such thing of any atom, none is said of the hydrogens)
    expect(Object.keys(withAdded({ names: bp.names, residueOf: bp.residueOf, residues: bp.residues, structure: bp.structure }, [{ name: "H", on: 0 }])).sort()).toEqual(["names", "residueOf", "residues", "structure"]);
  });

  it("is said frame by frame where an ensemble's models differ in it, and once where they do not", () => {
    const each = [ATOMS, ...MODELS];
    const of = withEach<FrameRecords & { entry: EntryRecords }>({ entry: ENTRY }, each);
    expect(of).toEqual({ entry: ENTRY, ...ATOMS, models: MODELS });
    expect([0, 1, 2].map((f) => recordsIn(of, f))).toEqual(each);
    expect(withEach(of, [ATOMS, again(ATOMS)])).toEqual({ entry: ENTRY, ...ATOMS });
    expect(recordsIn(withEach(of, [ATOMS, ATOMS]), 1)).toEqual(ATOMS);
    // (one value of one atom, and a list one has and the other has not, are differences)
    expect(withEach(of, [ATOMS, { ...ATOMS, tempFactors: [12.5, 0.01] }]).models).toHaveLength(1);
    expect(withEach({}, [{}, { occupancies: [1, 0.5] }])).toEqual({ models: [{ occupancies: [1, 0.5] }] });
    // (of the frames that are left)
    expect(withFramesLeft(of, [true, false, true])).toEqual({ entry: ENTRY, ...ATOMS, models: [{}] });
    expect(withFramesLeft(of, [true, false, false])).toEqual({ entry: ENTRY, ...ATOMS });
    expect(withFramesLeft(of, [true, true])).toBeUndefined();
    expect(recordsLeft(of, (list) => list.slice(1))).toEqual({ altLocs: ["A"], occupancies: [0.35], tempFactors: [0], models: [{ altLocs: [""], tempFactors: [4] }, {}] });
  });
});
