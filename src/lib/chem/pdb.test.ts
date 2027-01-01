import { describe, expect, it } from "vitest";
import { elementOf, inOneCopy, readPdb, recordName } from "./pdb";

/**
 * An ATOM or HETATM line with each field put in its columns, as the
 * format's Coordinate Section lays them out - the fixtures here are made
 * from the layout, not copied from any file.
 */
function atomLine(f: {
  record?: "ATOM" | "HETATM";
  serial: number | string;
  name: string;
  altLoc?: string;
  resName?: string;
  chainID?: string;
  resSeq?: number | string;
  iCode?: string;
  x: number;
  y: number;
  z: number;
  occupancy?: string;
  tempFactor?: string;
  element?: string;
  charge?: string;
}): string {
  const line = Array(80).fill(" ");
  const put = (from: number, s: string) => [...s].forEach((c, i) => (line[from - 1 + i] = c));
  put(1, (f.record ?? "ATOM").padEnd(6));
  put(7, String(f.serial).padStart(5));
  put(13, f.name.padEnd(4));
  put(17, f.altLoc ?? " ");
  put(18, (f.resName ?? "GLY").padStart(3));
  put(22, f.chainID ?? "A");
  put(23, String(f.resSeq ?? 1).padStart(4));
  put(27, f.iCode ?? " ");
  put(31, f.x.toFixed(3).padStart(8));
  put(39, f.y.toFixed(3).padStart(8));
  put(47, f.z.toFixed(3).padStart(8));
  put(55, (f.occupancy ?? "1.00").padStart(6));
  put(61, (f.tempFactor ?? "0.00").padStart(6));
  put(77, (f.element ?? "").padStart(2));
  put(79, (f.charge ?? "").padEnd(2));
  return line.join("").trimEnd();
}

const conect = (from: number | string, ...to: (number | string)[]) => "CONECT" + [from, ...to].map((n) => String(n).padStart(5)).join("");

describe("a PDB file, read", () => {
  it("reads an atom's fields from their columns", () => {
    const entry = readPdb(
      atomLine({ serial: 12, name: " CA", altLoc: "B", resName: "LYS", chainID: "C", resSeq: -3, iCode: "A", x: 1.5, y: -22.25, z: 333.125, occupancy: "0.50", tempFactor: "12.34", element: "C" }) + "\n",
    );
    expect(entry.models).toHaveLength(1);
    expect(entry.models[0].atoms[0]).toEqual({
      record: "ATOM",
      serial: 12,
      name: "CA",
      altLoc: "B",
      resName: "LYS",
      chainID: "C",
      resSeq: -3,
      iCode: "A",
      x: 1.5,
      y: -22.25,
      z: 333.125,
      occupancy: 0.5,
      tempFactor: 12.34,
      element: "C",
    });
  });

  it("takes an atom's element from its element columns - or, where they are blank, from how its name is aligned", () => {
    const line = (name: string, element = "") => atomLine({ record: "HETATM", serial: 1, name, x: 0, y: 0, z: 0, element });
    const el = (name: string, element = "") => elementOf(line(name, element))?.element;
    expect(el(" CA", "C")).toBe("C");
    expect(el("FE", "FE")).toBe("Fe");
    // (a one-letter element's name starts at column 14, a two-letter one's at 13)
    expect(el(" CA")).toBe("C");
    expect(el("CA")).toBe("Ca");
    expect(el("FE1")).toBe("Fe");
    expect(el("1HG")).toBe("H");
    expect(elementOf(line(" XX", "QQ"))).toBeUndefined();
  });

  it("takes D and T, deuterium and tritium, for hydrogen of mass 2 and 3 - from the element columns or the name's alignment alike", () => {
    const line = (name: string, element = "") => atomLine({ record: "HETATM", serial: 1, name, x: 0, y: 0, z: 0, element });
    expect(elementOf(line(" D1", "D"))).toEqual({ element: "H", isotope: 2 });
    expect(elementOf(line(" T1", "T"))).toEqual({ element: "H", isotope: 3 });
    expect(elementOf(line(" H1", "H"))).toEqual({ element: "H" });
    // (a one-letter name from column 14, the element columns blank)
    expect(elementOf(line(" D1"))).toEqual({ element: "H", isotope: 2 });
    // (from column 13, two letters: an element's, or none - never a deuterium's name read short)
    expect(elementOf(line("DY"))).toEqual({ element: "Dy" });
    expect(elementOf(line("TB1"))).toEqual({ element: "Tb" });
    expect(elementOf(line("DA1"))).toBeUndefined();
    const atoms = readPdb([line(" O", "O"), line(" D1", "D"), line(" D2", "D")].join("\n")).models[0].atoms;
    expect(atoms.map((a) => [a.element, a.isotope])).toEqual([["O", undefined], ["H", 2], ["H", 2]]);
  });

  it("reads a charge as the format writes it, a digit and its sign", () => {
    const atoms = readPdb(
      [
        atomLine({ record: "HETATM", serial: 1, name: "FE", x: 0, y: 0, z: 0, element: "FE", charge: "2+" }),
        atomLine({ record: "HETATM", serial: 2, name: " CL", x: 3, y: 0, z: 0, element: "CL", charge: "1-" }),
        atomLine({ record: "HETATM", serial: 3, name: " O", x: 6, y: 0, z: 0, element: "O" }),
      ].join("\n"),
    ).models[0].atoms;
    expect(atoms.map((a) => [a.element, a.charge])).toEqual([["Fe", 2], ["Cl", -1], ["O", undefined]]);
  });

  it("reads models between MODEL and ENDMDL, and where chains end by TER", () => {
    const model = (n: number, dx: number) => [
      `MODEL     ${String(n).padStart(4)}`,
      atomLine({ serial: 1, name: " N", x: dx, y: 0, z: 0, element: "N" }),
      atomLine({ serial: 2, name: " CA", x: dx + 1.5, y: 0, z: 0, element: "C" }),
      "TER       3      GLY A   1",
      atomLine({ record: "HETATM", serial: 4, name: " O", resName: "HOH", resSeq: 9, x: dx, y: 5, z: 0, element: "O" }),
      "ENDMDL",
    ];
    const entry = readPdb([...model(1, 0), ...model(2, 0.25)].join("\n"));
    expect(entry.models.map((m) => m.serial)).toEqual([1, 2]);
    expect(entry.models.map((m) => m.atoms.length)).toEqual([3, 3]);
    expect(entry.models[1].atoms[0].x).toBe(0.25);
    expect(entry.models[0].chainEnds).toEqual([2]);
  });

  it("reads each bond CONECT records give once, from both its atoms' records and over continued records", () => {
    const entry = readPdb(
      [
        atomLine({ record: "HETATM", serial: 1, name: " C1", x: 0, y: 0, z: 0, element: "C" }),
        conect(1, 2, 3, 4, 5),
        conect(1, 6),
        conect(2, 1),
        conect(6, 1, 6),
      ].join("\n"),
    );
    expect(entry.conect).toEqual([[1, 2], [1, 3], [1, 4], [1, 5], [1, 6]]);
  });

  it("reads what HEADER and TITLE say, the title's continued lines put together", () => {
    const entry = readPdb(
      [
        "HEADER    TEST STRUCTURE                          06-OCT-26   9ZZZ",
        "TITLE     A SMALL MOLECULE,   WRITTEN",
        "TITLE    2 BY HAND",
        atomLine({ serial: 1, name: " C", x: 0, y: 0, z: 0, element: "C" }),
      ].join("\n"),
    );
    expect(entry).toMatchObject({ idCode: "9ZZZ", classification: "TEST STRUCTURE", title: "A SMALL MOLECULE, WRITTEN BY HAND" });
  });

  it("reads the residues not located, and each chain's sequence, and counts every other remark as unread", () => {
    const entry = readPdb(
      [
        "REMARK   2 RESOLUTION. 1.50 ANGSTROMS.",
        "REMARK 465",
        "REMARK 465 MISSING RESIDUES",
        "REMARK 465 THE FOLLOWING RESIDUES WERE NOT LOCATED IN THE",
        // (words, one of them where the table has a residue's name)
        "REMARK 465 THE GLY A    12 IS IN TWO PLACES",
        "REMARK 465   M RES C SSSEQI",
        "REMARK 465     GLY A    -1",
        "REMARK 465   2 SER B    52A",
        "SEQRES   1 A   14  GLY ALA SER GLY ALA SER GLY ALA SER GLY ALA SER GLY",
        "SEQRES   2 A   14  LYS",
        "SEQRES   1 B    2   DA   U",
        atomLine({ serial: 1, name: " C", x: 0, y: 0, z: 0, element: "C" }),
      ].join("\n"),
    );
    expect(entry.missing).toEqual([
      { resName: "GLY", chainID: "A", seqNum: -1, iCode: "" },
      { resName: "SER", chainID: "B", seqNum: 52, iCode: "A" },
    ]);
    expect([entry.sequences.A.length, entry.sequences.A[12], entry.sequences.A[13], entry.sequences.B]).toEqual([14, "GLY", "LYS", ["DA", "U"]]);
    expect(entry.unread).toEqual({ REMARK: 1 });
  });

  it("reads a LINK record's two atoms, their symmetry operators and its length, and tells one to a symmetry copy", () => {
    const link = (a: string, b: string, s1 = "  1555", s2 = "  1555") => `LINK        ${a}${" ".repeat(15)}${b}  ${s1} ${s2}  1.45`;
    const [nd2, c1] = [" ND2AASN A 120B", " C1  NAG A 501 "];
    const entry = readPdb([link(nd2, c1), link("ZN    ZN A 300 ", " NE2 HIS A  63 ", "  1555", "  4545"), link(nd2, c1, "      ", "      "), "LINK         ND2 ASN A", "END"].join("\n"));
    const ends = [
      { resName: "ASN", chainID: "A", seqNum: 120, iCode: "B", atom: "ND2", altLoc: "A" },
      { resName: "NAG", chainID: "A", seqNum: 501, iCode: "", atom: "C1", altLoc: "" },
    ];
    expect(entry.links).toEqual([
      { ends, symmetry: ["1555", "1555"], length: 1.45 },
      {
        ends: [
          { resName: "ZN", chainID: "A", seqNum: 300, iCode: "", atom: "ZN", altLoc: "" },
          { resName: "HIS", chainID: "A", seqNum: 63, iCode: "", atom: "NE2", altLoc: "" },
        ],
        symmetry: ["1555", "4545"],
        length: 1.45,
      },
      // (a program's file may leave the operators blank)
      { ends, symmetry: ["", ""], length: 1.45 },
    ]);
    expect(entry.links.map(inOneCopy)).toEqual([true, false, true]);
    expect([entry.unread, entry.unreadable]).toEqual([{}, 1]);
  });

  it("reads a disulfide's two cysteines, their symmetry operators and its length from their columns (SSBOND)", () => {
    const bond = fieldsLine("SSBOND", [[8, "  1"], [12, "CYS"], [16, "A"], [18, "   3"], [22, "B"], [26, "CYS"], [30, "C"], [32, "  40"], [60, "  1555"], [67, "  2655"], [74, " 2.04"]]);
    const plain = fieldsLine("SSBOND", [[8, "  2"], [12, "CYS"], [16, "A"], [18, "  16"], [26, "CYS"], [30, "A"], [32, "  26"]]);
    const entry = readPdb([bond, plain, fieldsLine("SSBOND", [[8, "  3"], [12, "CYS"], [18, "  xx"]]), "END"].join("\n"));
    const cys = (chainID: string, seqNum: number, iCode = "") => ({ resName: "CYS", chainID, seqNum, iCode });
    expect(entry.disulfides).toEqual([
      { ends: [cys("A", 3, "B"), cys("C", 40)], symmetry: ["1555", "2655"], length: 2.04 },
      { ends: [cys("A", 16), cys("A", 26)], symmetry: ["", ""] },
    ]);
    expect([entry.unread, entry.unreadable]).toEqual([{}, 1]);
  });

  it("reads the crystal's cell, its space group and how many chains it holds from their columns (CRYST1)", () => {
    const cell = fieldsLine("CRYST1", [[7, "   52.000"], [16, "   58.600"], [25, "   61.900"], [34, "  90.00"], [41, " 104.50"], [48, "  90.00"], [56, "P 21 21 21"], [67, "   8"]]);
    expect(readPdb(cell).cell).toEqual({ edges: [52, 58.6, 61.9], angles: [90, 104.5, 90], group: "P 21 21 21", z: 8 });
    // (Z left out; an edge that does not read)
    expect(readPdb(cell.slice(0, 66)).cell).toEqual({ edges: [52, 58.6, 61.9], angles: [90, 104.5, 90], group: "P 21 21 21" });
    const none = readPdb(cell.replace("58.600", "58.x00"));
    expect([none.cell, none.unreadable]).toEqual([undefined, 1]);
  });

  it("counts the records it does not read yet, and the lines that are none, and stops at END", () => {
    const entry = readPdb(
      [
        "REMARK   2 RESOLUTION. 1.50 ANGSTROMS.",
        "REMARK   3",
        "ORIGX1      1.000000  0.000000  0.000000        0.00000",
        "not a record at all",
        // (an atom whose coordinates do not read)
        "ATOM      1  C   GLY A   1       x.xxx   0.000   0.000  1.00  0.00           C",
        atomLine({ serial: 2, name: " C", x: 0, y: 0, z: 0, element: "C" }),
        "END",
        atomLine({ serial: 3, name: " C", x: 9, y: 9, z: 9, element: "C" }),
      ].join("\r\n"),
    );
    expect(entry.unread).toEqual({ REMARK: 2, ORIGX1: 1 });
    expect(entry.unreadable).toBe(2);
    expect(entry.models[0].atoms.map((a) => a.serial)).toEqual([2]);
    // (the atom among them by its line, for the rest of Meno to say)
    expect(entry.unreadableAtoms).toEqual([{ line: 5, what: "coordinates", resName: "GLY" }]);
  });

  it("keeps each atom's record that does not read by its line, and what of it does not: where it is, or its element", () => {
    const entry = readPdb(
      [
        "REMARK   1",
        atomLine({ record: "HETATM", serial: 1, name: " O", x: 0, y: 0, z: 0, element: "O" }),
        // (a blank z, and a z that is no number)
        "HETATM    2  H1  HOH A   1       0.957   0.000          1.00  0.00           H",
        "HETATM    3  H2  HOH A   1      -0.240   0.927     NaN  1.00  0.00           H",
        // (an element there is none of, given; and none given, nor by the name)
        atomLine({ record: "HETATM", serial: 4, name: " Q1", x: 3, y: 0, z: 0, element: "QQ" }),
        atomLine({ record: "HETATM", serial: 5, name: "XX1", x: 6, y: 0, z: 0 }),
        atomLine({ record: "HETATM", serial: 6, name: " C", x: 9, y: 0, z: 0, element: "C" }),
      ].join("\n"),
    );
    expect(entry.models[0].atoms.map((a) => a.serial)).toEqual([1, 6]);
    expect(entry.unreadableAtoms).toEqual([
      { line: 3, what: "coordinates", resName: "HOH" },
      { line: 4, what: "coordinates", resName: "HOH" },
      { line: 5, what: "element", resName: "GLY" },
      { line: 6, what: "name", resName: "GLY" },
    ]);
    expect(entry.unreadable).toBe(4);
    // (each its model's too)
    expect(entry.models[0].unreadableAtoms).toEqual(entry.unreadableAtoms);
  });

  it("knows a line's record name by its first six columns", () => {
    expect(recordName("HETATM    1")).toBe("HETATM");
    expect(recordName("END")).toBe("END");
    expect(recordName("TER       3")).toBe("TER");
  });
});

/** A line with each field put in its columns, as a record's layout says: [first column, text] pairs. */
function fieldsLine(name: string, fields: [number, string][]): string {
  const line = Array(80).fill(" ");
  [[1, name.padEnd(6)] as [number, string], ...fields].forEach(([from, s]) => [...s].forEach((c, i) => (line[from - 1 + i] = c)));
  return line.join("").trimEnd();
}

describe("what files of large models have in a PDB file's columns, read", () => {
  /** Atoms, a line each: its residue's name and number as they stand in the columns, and its own name. */
  const atoms = (list: readonly { res?: string; seq?: string | number; name?: string; chain?: string; serial?: string | number; alt?: string }[]) =>
    list.map((a, i) => atomLine({ serial: a.serial ?? i + 1, name: a.name ?? " O", altLoc: a.alt, resName: a.res ?? "HOH", resSeq: a.seq ?? 1, chainID: a.chain ?? "W", x: i, y: 0, z: 0, element: "O" }));
  const read = (list: Parameters<typeof atoms>[0]) => readPdb(atoms(list).join("\n")).models[0].atoms;

  it("reads a residue's name of four letters, the last over the column the format leaves blank, in every record that names it", () => {
    expect(read([{ res: "POPC" }, { res: "TIP3" }, { res: "GLY" }, { res: " DA" }, { res: "  U" }, { res: "K  " }]).map((a) => [a.resName, a.chainID])).toEqual([["POPC", "W"], ["TIP3", "W"], ["GLY", "W"], ["DA", "W"], ["U", "W"], ["K", "W"]]);
    const lines = [
      "SEQRES   1 A    3  HISDGLY LYSH",
      "REMARK 465   M RES C SSSEQI",
      "REMARK 465     LYSHA     9",
      "HELIX    1   1 HISDA    1  LYSHA    3  1                                   3",
      "SHEET    1   S 1 HISDA   1  LYSHA   3  0",
      "SSBOND   1 CYS2A    2    CYS2A    8",
      `LINK         C   HISDA   1 ${" ".repeat(15)} N   LYSHA   3     1555   1555  1.33`,
      atomLine({ serial: 1, name: " X", resName: "POPC", x: 0, y: 0, z: 0, element: "Xx" }),
    ];
    const e = readPdb(lines.join("\n"));
    const named = (r: { resName: string; chainID: string; seqNum: number }) => `${r.resName} ${r.chainID} ${r.seqNum}`;
    expect(e.sequences).toEqual({ A: ["HISD", "GLY", "LYSH"] });
    expect(e.missing.map(named)).toEqual(["LYSH A 9"]);
    expect([e.helices[0], e.strands[0]].map((x) => [named(x.init), named(x.end)])).toEqual([["HISD A 1", "LYSH A 3"], ["HISD A 1", "LYSH A 3"]]);
    expect(e.disulfides[0].ends.map(named)).toEqual(["CYS2 A 2", "CYS2 A 8"]);
    expect(e.links[0].ends.map(named)).toEqual(["HISD A 1", "LYSH A 3"]);
    expect(e.unreadableAtoms.map((a) => a.resName)).toEqual(["POPC"]);
  });

  /** Lines of two chains of two letters, BA and CA, a residue's first atom each, with a serine whose element is none. */
  const twoLetters = atoms([{ res: "SERB", chain: "A", seq: 1 }, { res: "GLYB", chain: "A", seq: 2 }, { res: "CYSB", chain: "A", seq: 3 }, { res: "CYSC", chain: "A", seq: 1 }, { res: "HISC", chain: "A", seq: 2 }]);
  const named = (r: { resName: string; chainID: string; seqNum: number }) => `${r.resName} ${r.chainID} ${r.seqNum}`;

  it("reads a chain of two letters, the first over the column the format leaves blank, in every record that names it", () => {
    const e = readPdb(
      [
        "SEQRES   1BA    4  SER GLY CYS LYS",
        "SEQRES   1CA    2  CYS HIS",
        "SEQRES   1 A    1  GLY",
        "REMARK 465   M RES C SSSEQI",
        "REMARK 465     LYSBA     4",
        "HELIX    1   1 SERBA    1  CYSBA    3  1                                   3",
        "SHEET    1   S 1 SERBA   1  CYSBA   3  0",
        fieldsLine("SHEET", [[8, "  2"], [12, "  S"], [15, " 2"], [18, "CYSCA   1"], [29, "HISCA   2"], [39, " 1"], [42, " N"], [46, "CYSCA   1"], [57, " O"], [61, "SERBA   1"]]),
        "SSBOND   1 CYSBA    3    CYSCA    1",
        `LINK         C   SERBA   1 ${" ".repeat(15)} N   HISCA   2     1555   1555  1.33`,
        ...twoLetters,
        "TER",
        atomLine({ serial: 6, name: " X", resName: "SERB", resSeq: 4, x: 0, y: 0, z: 0, element: "Xx" }),
      ].join("\n"),
    );
    expect(e.models[0].atoms.map((a) => `${a.resName} ${a.chainID} ${a.resSeq}`)).toEqual(["SER BA 1", "GLY BA 2", "CYS BA 3", "CYS CA 1", "HIS CA 2"]);
    expect(e.sequences).toEqual({ BA: ["SER", "GLY", "CYS", "LYS"], CA: ["CYS", "HIS"], A: ["GLY"] });
    expect(e.missing.map(named)).toEqual(["LYS BA 4"]);
    expect([e.helices[0], ...e.strands].map((x) => [named(x.init), named(x.end)])).toEqual([["SER BA 1", "CYS BA 3"], ["SER BA 1", "CYS BA 3"], ["CYS CA 1", "HIS CA 2"]]);
    expect(e.strands[1].registration).toMatchObject({ cur: { resName: "CYS", chainID: "CA" }, prev: { resName: "SER", chainID: "BA" } });
    expect(e.disulfides[0].ends.map(named)).toEqual(["CYS BA 3", "CYS CA 1"]);
    expect(e.links[0].ends.map(named)).toEqual(["SER BA 1", "HIS CA 2"]);
    expect(e.unreadableAtoms.map((a) => a.resName)).toEqual(["SER"]);
  });

  it("takes a chain by its last letter, in records left as they were, for the one of two letters that ends with it", () => {
    const records = ["SEQRES   1 A    3  SER GLY CYS", "HELIX    1   1 SER A    1  CYS A    3  1                                   3", "REMARK 465     LYS A     4"];
    const one = readPdb([...records, ...twoLetters.slice(0, 3)].join("\n"));
    expect([Object.keys(one.sequences), named(one.helices[0].init), named(one.helices[0].end), named(one.missing[0])]).toEqual([["BA"], "SER BA 1", "CYS BA 3", "LYS BA 4"]);
    // (two that end with it; a chain of that letter; a file whose sequences have both letters)
    const helixOf = (...lines: string[]) => named(readPdb(lines.join("\n")).helices[0].init);
    expect(helixOf(records[1], ...twoLetters)).toBe("SER A 1");
    expect(helixOf(records[1], ...twoLetters.slice(0, 3), atomLine({ serial: 9, name: " O", resName: "GLY", x: 9, y: 0, z: 0, element: "O" }))).toBe("SER A 1");
    expect(helixOf("SEQRES   1BA    3  SER GLY CYS", records[1], ...twoLetters.slice(0, 3))).toBe("SER A 1");
  });

  it("reads a name of four letters in a record of a file whose atoms have none", () => {
    expect(readPdb(["REMARK 465     HISDA     4", ...atoms([{ res: "GLY", chain: "A", seq: 1 }])].join("\n")).missing.map(named)).toEqual(["HISD A 4"]);
  });

  it("tells whose the letter is over the whole file: past its chains' ends and in each of its models, and not past its END", () => {
    const models = readPdb(["MODEL        1", ...twoLetters.slice(0, 3), "TER", twoLetters[4], "ENDMDL", "MODEL        2", ...twoLetters.slice(0, 3), "TER", twoLetters[4], "ENDMDL"].join("\n")).models;
    expect(models.map((m) => [...new Set(m.atoms.map((a) => a.chainID))])).toEqual([["BA", "CA"], ["BA", "CA"]]);
    // (two residues whose numbers go on, without a chain's end between them and with one)
    const lines = atoms([{ res: "GLY", chain: "A", seq: 1 }, { res: "ALAB", chain: "A", seq: 2 }]);
    expect(readPdb(lines.join("\n")).models[0].atoms.map((a) => `${a.resName} ${a.chainID}`)).toEqual(["GLY A", "ALAB A"]);
    expect(readPdb([lines[0], "TER", lines[1]].join("\n")).models[0].atoms.map((a) => `${a.resName} ${a.chainID}`)).toEqual(["GLY A", "ALA BA"]);
    expect(readPdb([lines[0].replace("GLY A", "GLYBA"), "END", lines[0]].join("\n")).models[0].atoms.map((a) => a.chainID)).toEqual(["BA"]);
  });

  it("counts residues without numbers on by their chains of two letters", () => {
    const water = (res: string, name: string) => ({ res, chain: "A", seq: " ", name });
    expect(read([water("HOHB", " O"), water("HOHB", " H1"), water("HOHC", " O"), water("HOH", " O")]).map((a) => [a.chainID, a.resSeq])).toEqual([["BA", 1], ["BA", 1], ["CA", 2], ["A", 3]]);
  });

  it("reads residues' numbers past 9,999 with a letter first, or in base 16 after 9999", () => {
    expect(read(["9999", "A000", "A001", "A002"].map((seq) => ({ seq }))).map((a) => a.resSeq)).toEqual([9999, 10000, 10001, 10002]);
    expect(read(["9999", "2710", "2711", "271a", "2720"].map((seq) => ({ seq }))).map((a) => a.resSeq)).toEqual([9999, 10000, 10001, 10010, 10016]);
    // (another model begins anew)
    const two = readPdb(["MODEL        1", ...atoms([{ seq: "9999" }, { seq: "2710" }]), "ENDMDL", "MODEL        2", ...atoms([{ seq: "2710" }, { seq: "2711" }]), "ENDMDL"].join("\n"));
    expect(two.models.map((m) => m.atoms.map((a) => a.resSeq))).toEqual([[9999, 10000], [2710, 2711]]);
    // (in the records that name a residue, too)
    const e = readPdb("HELIX    1   1 GLY A A000  GLY A A003  1                                   4");
    expect([e.helices[0].init.seqNum, e.helices[0].end.seqNum]).toEqual([10000, 10003]);
  });

  it("counts residues on where their columns hold no number: each water another, never all of them number 0", () => {
    const water = (seq: string) => ["O", "H1", "H2"].map((name) => ({ seq, name: ` ${name}` }));
    expect(read([{ seq: "9999" }, ...water("****"), ...water("****")]).map((a) => a.resSeq)).toEqual([9999, 10000, 10000, 10000, 10001, 10001, 10001]);
    // (another residue's name, another chain, a number again; an atom in two places is one)
    expect(read([{ seq: "****", res: "SOL" }, { seq: "****", res: "NA" }, { seq: "****", res: "NA", chain: "X" }, { seq: "7" }, { seq: "****" }]).map((a) => a.resSeq)).toEqual([1, 2, 3, 7, 8]);
    expect(read([{ seq: "****", alt: "A" }, { seq: "****", alt: "B" }]).map((a) => a.resSeq)).toEqual([1, 1]);
    // (nothing there: a molecule whose atoms are named by element alone is one residue still)
    expect(read([{ seq: " " }, { seq: " " }, { seq: " ", res: "LIG" }]).map((a) => a.resSeq)).toEqual([1, 1, 2]);
    // (and a residue its file numbers 0 is 0)
    expect(read([{ seq: "0" }]).map((a) => a.resSeq)).toEqual([0]);
  });

  it("reads atoms' numbers past 99,999 in both ways, and the bonds CONECT records give between them", () => {
    const bonds = (serials: (string | number)[], ...records: string[]) => {
      const e = readPdb([...atoms(serials.map((serial, k) => ({ serial, seq: k + 1 }))), ...records].join("\n"));
      return { serials: e.models[0].atoms.map((a) => a.serial), conect: e.conect, unreadable: e.unreadable };
    };
    expect(bonds([99_999, "A0000", "A0001"], conect(99_999, "A0000"), conect("A0000", 99_999, "A0001"))).toEqual({ serials: [99_999, 100_000, 100_001], conect: [[99_999, 100_000], [100_000, 100_001]], unreadable: 0 });
    // (in base 16: 18700 is 100,096 there - and where atom 18,700 is there too, either: no bond of it is taken)
    const past = [99_999, "186a0", "186ff", "18700"];
    expect(bonds(past, conect("186a0", "18700"), conect("18700", "186a0"))).toEqual({ serials: [99_999, 100_000, 100_095, 100_096], conect: [[100_000, 100_096]], unreadable: 0 });
    expect(bonds([18_700, ...past], conect("186a0", "186ff", "18700"), conect("18700", "186a0"))).toEqual({ serials: [18_700, 99_999, 100_000, 100_095, 100_096], conect: [[100_000, 100_095]], unreadable: 2 });
    expect(bonds([18_700, 18_701, "186a0"], conect(18_700, 18_701))).toEqual({ serials: [18_700, 18_701, 100_000], conect: [[18_700, 18_701]], unreadable: 0 });
    // (the file's numbers in figures alone: as they stand)
    expect(bonds([18_700, 18_701], conect(18_700, 18_701)).conect).toEqual([[18_700, 18_701]]);
  });
});

describe("a PDB file's secondary structure, read", () => {
  it("reads a helix's residues, class, comment and length from their columns (HELIX)", () => {
    const helix = fieldsLine("HELIX", [
      [8, "  3"], [12, " H3"], [16, "LEU"], [20, "B"], [22, "  12"], [26, "A"],
      [28, "SER"], [32, "B"], [34, "  25"], [38, " "], [39, " 5"], [41, "a 3-10 one"], [72, "   14"],
    ]);
    // (no class given: right-handed alpha, the default)
    const plain = fieldsLine("HELIX", [[8, "  4"], [12, " H4"], [16, "ALA"], [20, "B"], [22, "  40"], [28, "LYS"], [32, "B"], [34, "  47"]]);
    const entry = readPdb([helix, plain].join("\n"));
    expect(entry.helices).toEqual([
      {
        serNum: 3,
        helixID: "H3",
        init: { resName: "LEU", chainID: "B", seqNum: 12, iCode: "A" },
        end: { resName: "SER", chainID: "B", seqNum: 25, iCode: "" },
        helixClass: 5,
        comment: "a 3-10 one",
        length: 14,
      },
      { serNum: 4, helixID: "H4", init: { resName: "ALA", chainID: "B", seqNum: 40, iCode: "" }, end: { resName: "LYS", chainID: "B", seqNum: 47, iCode: "" }, helixClass: 1 },
    ]);
    expect(entry.unread).toEqual({});
  });

  it("reads which residues are an expression tag's from their columns (SEQADV), and counts what else those records say", () => {
    const said = (conflict: string, number = "  -3") => fieldsLine("SEQADV", [[8, "9ZZZ"], [13, "HIS"], [17, "B"], [19, number], [23, "A"], [25, " UNP"], [30, "P00000"], [50, conflict]]);
    const entry = readPdb([said("EXPRESSION TAG"), said("ENGINEERED MUTATION", "  40")].join("\n"));
    expect(entry.tags).toEqual([{ resName: "HIS", chainID: "B", seqNum: -3, iCode: "A" }]);
    expect(entry.unread).toEqual({ SEQADV: 1 });
  });

  it("reads a strand's residues, sense and registration from their columns (SHEET)", () => {
    const first = fieldsLine("SHEET", [[8, "  1"], [12, "  S"], [15, " 2"], [18, "VAL"], [22, "A"], [23, "   3"], [29, "ILE"], [33, "A"], [34, "   7"], [39, " 0"]]);
    const second = fieldsLine("SHEET", [
      [8, "  2"], [12, "  S"], [15, " 2"], [18, "THR"], [22, "A"], [23, "  20"], [29, "GLU"], [33, "A"], [34, "  24"], [39, "-1"],
      [42, " N  "], [46, "THR"], [50, "A"], [51, "  22"], [57, " O  "], [61, "VAL"], [65, "A"], [66, "   5"],
    ]);
    const entry = readPdb([first, second].join("\n"));
    expect(entry.strands[0]).toEqual({
      strand: 1,
      sheetID: "S",
      numStrands: 2,
      init: { resName: "VAL", chainID: "A", seqNum: 3, iCode: "" },
      end: { resName: "ILE", chainID: "A", seqNum: 7, iCode: "" },
      sense: 0,
    });
    expect(entry.strands[1].sense).toBe(-1);
    expect(entry.strands[1].registration).toEqual({
      cur: { resName: "THR", chainID: "A", seqNum: 22, iCode: "", atom: "N" },
      prev: { resName: "VAL", chainID: "A", seqNum: 5, iCode: "", atom: "O" },
    });
  });

  it("counts a record whose residues do not read as unreadable, and goes on", () => {
    const entry = readPdb(fieldsLine("HELIX", [[8, "  1"], [16, "ALA"], [22, "  xx"]]));
    expect(entry.helices).toEqual([]);
    expect(entry.unreadable).toBe(1);
  });
});
