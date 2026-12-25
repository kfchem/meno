import { describe, expect, it } from "vitest";
import { listedEntry, inventedPdb, type InventedResidue } from "../../testing/inventedChain";
import { readStructures, type FileMolecule3D } from "../io/structures";
import { withAdded, type Biopolymer } from "./biopolymer";
import { chainHydrogens, chainsSurvey } from "./chainHydrogens";
import { recordsIn, withEach } from "./entryRecords";
import { readPdb } from "./pdb";
import { pdbLeavesOut, writePdb, type PdbWriteMolecule } from "./pdbWriter";
import sample from "../../samples/cholesterol.pdb?raw";

/** Columns `from` to `to`, as the format numbers them. */
const cols = (line: string, from: number, to: number) => line.substring(from - 1, to);

/** A record with each field put at its column, as its layout in the format says, 80 columns long. */
function record(name: string, ...fields: [number, string][]): string {
  const line = Array(80).fill(" ");
  [[1, name] as [number, string], ...fields].forEach(([from, s]) => [...s].forEach((c, i) => (line[from - 1 + i] = c)));
  return line.join("");
}
/** `line` with some of its columns written over. */
const over = (line: string, ...fields: [number, string][]) => {
  const l = [...line.padEnd(80)];
  fields.forEach(([from, s]) => [...s].forEach((c, i) => (l[from - 1 + i] = c)));
  return l.join("");
};
const conect = (from: number, ...to: number[]) => "CONECT" + [from, ...to].map((n) => String(n).padStart(5)).join("");

describe("molecules of one's own, written as a PDB file", () => {
  const water: PdbWriteMolecule = {
    atoms: [
      { el: "O", x: 0, y: 0, z: 0 },
      { el: "H", x: 0.757, y: 0.586, z: 0 },
      { el: "H", x: -0.757, y: 0.586, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1 },
      { a1: 0, a2: 2 },
    ],
  };

  it("puts each field of an atom's record in its columns, every line 80 columns", () => {
    const lines = writePdb([[water, { atoms: [{ el: "Fe", x: -123.4567, y: 1, z: 2, charge: 3 }], bonds: [] }]]).split("\n");
    expect(lines.slice(0, -1).every((l) => l.length === 80)).toBe(true);
    const [o, h1, , fe] = lines;
    expect(cols(o, 1, 6)).toBe("HETATM");
    expect(cols(o, 7, 11)).toBe("    1");
    expect(cols(o, 13, 16)).toBe(" O1 ");
    expect(cols(h1, 13, 16)).toBe(" H1 ");
    expect(cols(o, 18, 20)).toBe("UNL");
    expect(cols(o, 22, 22)).toBe("A");
    expect(cols(o, 23, 26)).toBe("   1");
    expect(cols(h1, 31, 38)).toBe("   0.757");
    expect(cols(h1, 39, 46)).toBe("   0.586");
    expect(cols(o, 55, 60)).toBe("  1.00");
    expect(cols(o, 61, 66)).toBe("  0.00");
    expect(cols(o, 77, 78)).toBe(" O");
    expect(cols(o, 79, 80)).toBe("  ");
    // (a two-letter element's name from column 13; a molecule a residue of its own; a charge as a digit and its sign)
    expect(cols(fe, 13, 16)).toBe("FE1 ");
    expect(cols(fe, 23, 26)).toBe("   2");
    expect(cols(fe, 31, 38)).toBe("-123.457");
    expect(cols(fe, 77, 80)).toBe("FE3+");
  });

  it("writes a coordinate that rounds to nothing as 0.000, never -0.000", () => {
    const [line] = writePdb([[{ atoms: [{ el: "C", x: -0.0004, y: -1e-12, z: -0.0005 }], bonds: [] }]]).split("\n");
    expect(cols(line, 31, 38)).toBe("   0.000");
    expect(cols(line, 39, 46)).toBe("   0.000");
    // (one that rounds to a thousandth keeps its sign)
    expect(cols(line, 47, 54)).toBe("  -0.001");
  });

  it("gives no two atoms of a molecule one name: past the numbers that fit, letters; and past those, another residue", () => {
    const row = (el: string, n: number) => ({ atoms: Array.from({ length: n }, (_, i) => ({ el, x: i / 10, y: 0, z: 0 })), bonds: [] });
    const lines = writePdb([[row("C", 1001)]]).split("\n");
    expect([98, 99, 998].map((i) => cols(lines[i], 13, 16))).toEqual([" C99", "C100", "C999"]);
    expect(new Set(lines.slice(0, 1001).map((l) => cols(l, 13, 27))).size).toBe(1001);
    const irons = writePdb([[row("Fe", 1400)]]).split("\n").slice(0, 1400);
    const names = irons.map((l) => cols(l, 13, 27));
    expect(new Set(names).size).toBe(1400);
    expect(irons.map((l) => cols(l, 23, 26).trim()).filter((s, i, all) => s !== all[i - 1])).toEqual(["1", "2"]);
  });

  it("gives every bond in CONECT records from both its atoms, in increasing order, four to a record, after the coordinates", () => {
    const hub = {
      atoms: Array.from({ length: 6 }, (_, i) => ({ el: "C", x: i, y: 0, z: 0 })),
      bonds: [5, 1, 3, 2, 4].map((n) => ({ a1: 0, a2: n })),
    };
    const lines = writePdb([[hub]]).split("\n").map((l) => l.trimEnd());
    expect(lines.filter((l) => l.startsWith("CONECT"))).toEqual([
      conect(1, 2, 3, 4, 5),
      conect(1, 6),
      conect(2, 1),
      conect(3, 1),
      conect(4, 1),
      conect(5, 1),
      conect(6, 1),
    ]);
    expect(lines[lines.length - 2]).toBe("END");
  });

  it("writes MODEL and ENDMDL records only where there is more than one model", () => {
    expect(writePdb([[water]])).not.toMatch(/^MODEL/m);
    const two = writePdb([[water], [water]]).split("\n").map((l) => l.trimEnd());
    expect(two.filter((l) => /^(MODEL|ENDMDL)/.test(l))).toEqual(["MODEL        1", "ENDMDL", "MODEL        2", "ENDMDL"]);
    // (each model's atoms numbered from 1, so that one set of CONECT records serves them all)
    expect(two.filter((l) => l.startsWith("CONECT"))).toHaveLength(3);
  });

  it("refuses what the format cannot hold", () => {
    expect(() => writePdb([[{ atoms: [{ el: "Ph", x: 0, y: 0, z: 0 }], bonds: [] }]])).toThrow(/no element/);
    expect(() => writePdb([[{ atoms: [{ el: "C", x: 12345.678, y: 0, z: 0 }], bonds: [] }]])).toThrow("A PDB file has no room for the x coordinate of C1 of UNL 1 in chain A, 12345.678.");
  });

  it("reads back as it was written", () => {
    const entry = readPdb(writePdb([[water, { atoms: [{ el: "Fe", x: 4, y: 5, z: 6, charge: 2 }], bonds: [] }]]));
    expect(entry.models[0].atoms.map((a) => [a.element, a.x, a.y, a.z, a.charge, a.resSeq])).toEqual([
      ["O", 0, 0, 0, undefined, 1],
      ["H", 0.757, 0.586, 0, undefined, 1],
      ["H", -0.757, 0.586, 0, undefined, 1],
      ["Fe", 4, 5, 6, 2, 2],
    ]);
    expect(entry.conect).toEqual([[1, 2], [1, 3]]);
    expect(entry.unreadable).toBe(0);
  });

  it("writes deuterium and tritium as D and T, named by them, and reads them back as hydrogen of their mass", () => {
    const heavy: PdbWriteMolecule = { ...water, atoms: water.atoms.map((a, i) => (i ? { ...a, isotope: 2 } : a)) };
    const lines = writePdb([[heavy, { atoms: [{ el: "H", x: 3, y: 0, z: 0, isotope: 3 }, { el: "H", x: 4, y: 0, z: 0 }], bonds: [] }]]).split("\n");
    expect(lines.slice(0, 5).map((l) => [cols(l, 13, 16), cols(l, 77, 78)])).toEqual([
      [" O1 ", " O"],
      [" D1 ", " D"],
      [" D2 ", " D"],
      [" T1 ", " T"],
      [" H1 ", " H"],
    ]);
    const entry = readPdb(lines.join("\n"));
    expect(entry.models[0].atoms.map((a) => [a.element, a.isotope])).toEqual([["O", undefined], ["H", 2], ["H", 2], ["H", 3], ["H", undefined]]);
    expect(entry.conect).toEqual([[1, 2], [1, 3]]);
    // (a mass number the format has no symbol for goes unwritten: a carbon-13 is a carbon)
    const [c13] = writePdb([[{ atoms: [{ el: "C", x: 0, y: 0, z: 0, isotope: 13 }], bonds: [] }]]).split("\n");
    expect([cols(c13, 13, 16), cols(c13, 77, 78)]).toEqual([" C1 ", " C"]);
  });

  it("is how Meno's sample is written: cholesterol's atoms and bonds", () => {
    const entry = readPdb(sample);
    expect(entry.models[0].atoms).toHaveLength(74);
    expect(entry.conect).toHaveLength(77);
  });
});

/** The lines of a file, its last line's end aside. */
const linesOf = (text: string) => text.split("\n").slice(0, -1);
/** Those of some records. */
const of = (text: string, ...names: string[]) => linesOf(text).filter((l) => names.includes(l.slice(0, 6).trim()));
/** The first molecule of a PDB file, as Meno opens it. */
const opened = (text: string) => readStructures("pdb", "invented.pdb", text).molecules3d![0];
const asRead = (m: FileMolecule3D): PdbWriteMolecule => ({ atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer ?? m.fileResidues });
const written = (m: FileMolecule3D) => writePdb([[asRead(m)]], { inPlace: true });
const named = (bp: Biopolymer) => bp.names.map((n, i) => { const r = bp.residues[bp.residueOf[i]]; return `${r.name} ${r.chain} ${r.seq}${r.iCode} ${n}`; });

const TWO_CHAINS: InventedResidue[] = [
  { name: "SER" },
  { name: "CYS" },
  { name: "GLY" },
  { name: "HIS" },
  { name: "ALA" },
  { name: "CYS" },
  { name: "LYS", chain: "B", seq: 1 },
  { name: "TRP", chain: "B", seq: 2 },
];
/** Its atoms, made once: placing them is most of a test's time. */
let chainsMade: string | undefined;
/**
 * An invented entry laid out as the format says, record for record: two
 * chains, a disulfide, a zinc on a serine and two waters; the third residue
 * 2A by an insertion code, the alanine at one of two places of it, each atom
 * with a temperature factor, and a zinc of two charges.
 */
function entry(change: (lines: string[]) => string[] = (l) => l): string {
  const atoms = (chainsMade ??= inventedPdb(TWO_CHAINS, { links: [[1, "SG", 5, "SG"]], metals: [{ el: "Zn", to: [[0, "OG"]] }], waters: [[7, "NE1", 2.9]], water: true }))
    .split("\n")
    .filter((l) => /^(ATOM|HETATM)/.test(l))
    .map((l, i) => over(l, [61, (5 + i / 4).toFixed(2).padStart(6)]))
    .map((l) => (cols(l, 18, 26) === "GLY A   3" ? over(l, [23, "   2A"]) : l))
    .map((l) => (cols(l, 18, 26) === "ALA A   5" ? over(l, [17, "B"], [55, "  0.35"]) : l))
    .map((l) => (cols(l, 18, 20) === " ZN" ? over(l, [23, " 900"], [79, "2+"]) : l));
  const out: string[] = [];
  let serial = 0;
  const at = new Map<string, number>();
  const xyz = new Map<string, number[]>();
  atoms.forEach((l, i) => {
    out.push(over(l, [7, String(++serial).padStart(5)]));
    const key = `${cols(l, 22, 26).trim()} ${cols(l, 13, 16).trim()}`;
    at.set(key, serial);
    xyz.set(key, [31, 39, 47].map((c) => Number(cols(l, c, c + 7))));
    const next = atoms[i + 1];
    if (l.startsWith("ATOM") && (!next?.startsWith("ATOM") || cols(next, 22, 22) !== cols(l, 22, 22))) out.push(record("TER", [7, String(++serial).padStart(5)], [18, cols(l, 18, 27)]));
  });
  const apart = (a: string, b: string) => Math.hypot(...xyz.get(a)!.map((v, k) => v - xyz.get(b)![k])).toFixed(2).padStart(5);
  const pair = (a: string, b: string): [number, number][] => [[at.get(a)!, at.get(b)!], [at.get(b)!, at.get(a)!]];
  const [sg, zn] = [["A   2 SG", "A   6 SG"], ["A   1 OG", "A 900 ZN"]] as const;
  return [
    record("TITLE", [11, "AN INVENTED ENTRY OF TWO CHAINS, A DISULFIDE AND A ZINC, ITS TITLE"]),
    record("TITLE", [9, " 2"], [12, "LONGER THAN A LINE"]),
    // (a residue before the first that was not located)
    record("SEQRES", [8, "  1"], [12, "A"], [14, "   7"], [20, "MET SER CYS GLY HIS ALA CYS"]),
    record("SEQRES", [8, "  1"], [12, "B"], [14, "   2"], [20, "LYS TRP"]),
    record("HELIX", [8, "  1"], [12, " H1"], [16, "CYS"], [20, "A"], [22, "   2"], [28, "HIS"], [32, "A"], [34, "   4"], [39, " 5"], [41, "short"], [72, "    3"]),
    record("SHEET", [8, "  1"], [12, "  S"], [15, " 2"], [18, "ALA A   5"], [29, "CYS A   6"], [39, " 0"]),
    record("SHEET", [8, "  2"], [12, "  S"], [15, " 2"], [18, "LYS B   1"], [29, "TRP B   2"], [39, "-1"], [42, " N"], [46, "LYS B   1"], [57, " O"], [61, "CYS A   6"]),
    record("SSBOND", [8, "  1"], [12, "CYS A    2"], [26, "CYS A    6"], [60, "  1555"], [67, "  1555"], [74, apart(...sg)]),
    record("LINK", [13, " OG  SER A   1"], [43, "ZN    ZN A 900"], [60, "  1555"], [67, "  1555"], [74, apart(...zn)]),
    // (one to the next cell's)
    record("LINK", [13, "ZN    ZN A 900"], [43, " NE2 HIS A   4"], [60, "  1555"], [67, "  2655"], [74, " 2.11"]),
    record("CRYST1", [7, "   52.000"], [16, "   58.600"], [25, "   61.900"], [34, "  90.00"], [41, "  90.00"], [48, "  90.00"], [56, "P 21 21 21"], [67, "   8"]),
    ...change(out),
    ...[...pair(...sg), ...pair(...zn)].sort(([p], [q]) => p - q).map(([p, q]) => record("CONECT", [7, String(p).padStart(5)], [12, String(q).padStart(5)])),
    record("END"),
    "",
  ].join("\n");
}

describe("an entry opened, written as a PDB file", () => {
  it("is the file it was: each atom's record, name, place, residue, chain, occupancy and factor, the chains' ends, and what the entry says of them", () => {
    const text = entry();
    const m = opened(text);
    expect(written(m)).toBe(text);
    // (all of it there to be written: two chains drawn, a residue by its insertion code)
    expect(m.biopolymer!.residues.map((r) => `${r.name} ${r.chain} ${r.seq}${r.iCode}`)).toEqual(["SER A 1", "CYS A 2", "GLY A 2A", "HIS A 4", "ALA A 5", "CYS A 6", "LYS B 1", "TRP B 2", "ZN A 900", "HOH A 950", "HOH A 990"]);
  });

  /** `m` with its chains' hydrogens, the histidine's as `his` says. */
  const withHydrogens = (m: FileMolecule3D, his: string) => {
    const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! };
    const { hydrogens } = chainHydrogens(of, chainsSurvey(of).sites.map((s) => (s.kind === "his" ? his : (s.start ?? "delta"))))!;
    return {
      hydrogens,
      m: {
        atoms: [...m.atoms, ...hydrogens.map(({ x, y, z }) => ({ el: "H", x, y, z }))],
        bonds: [...m.bonds, ...hydrogens.map((h, k) => ({ a1: h.on, a2: m.atoms.length + k }))],
        biopolymer: withAdded(m.biopolymer!, hydrogens),
      },
    };
  };

  it("has the hydrogens given to it in their residues, by the dictionary's names, before its chain's end - a histidine still HIS, its form told by them", () => {
    const m = opened(entry());
    for (const [form, on] of [["delta", ["HD1"]], ["epsilon", ["HE2"]], ["both", ["HD1", "HE2"]]] as const) {
      const { hydrogens, m: whole } = withHydrogens(m, form);
      const text = writePdb([[whole]], { inPlace: true });
      const lines = of(text, "ATOM", "HETATM", "TER");
      expect(lines.map((l) => Number(cols(l, 7, 11)))).toEqual(lines.map((_, i) => i + 1));
      const his = lines.filter((l) => cols(l, 18, 26) === "HIS A   4").map((l) => cols(l, 13, 16));
      expect(his).toEqual([" N  ", " CA ", " C  ", " O  ", " CB ", " CG ", " ND1", " CD2", " CE1", " NE2", ...his.slice(10)]);
      expect(his.slice(10).map((n) => n.trim()).sort()).toEqual(["H", "HA", "HB2", "HB3", "HD2", "HE1", ...on].sort());
      // (four characters from column 13; a hydrogen where its atom is, as often, and no factor known of it)
      const lys = lines.filter((l) => cols(l, 18, 26) === "LYS B   1").map((l) => cols(l, 13, 16));
      expect(lys).toContain("HD2 ".trim().padStart(4));
      const ala = lines.find((l) => cols(l, 13, 26) === " HA BALA A   5")!;
      expect([cols(ala, 55, 60), cols(ala, 61, 66), cols(ala, 77, 78)]).toEqual(["  0.35", "  0.00", " H"]);
      // (each chain's end after all of it)
      expect(lines.flatMap((l, i) => (l.startsWith("TER") ? [`${cols(lines[i - 1], 18, 27)}|${cols(l, 18, 27)}`] : []))).toEqual(["CYS A   6 |CYS A   6 ", "TRP B   2 |TRP B   2 "]);
      const back = opened(text);
      expect(named(back.biopolymer!).sort()).toEqual(named(whole.biopolymer).sort());
      expect(back.bonds).toHaveLength(whole.bonds.length);
      expect(back.atoms.filter((a) => a.el === "H")).toHaveLength(hydrogens.length);
    }
  });

  it("gives an atom that has no name of its own a free one of its residue, and never one name twice", () => {
    const m = opened(entry());
    const bp = m.biopolymer!;
    const n = m.atoms.length;
    const cb = bp.names.findIndex((x, i) => x === "CB" && bp.residueOf[i] === 0);
    const more = { ...m, atoms: [...m.atoms, { el: "C", x: 0, y: 0, z: 40 }, { el: "H", x: 0, y: 0, z: 41 }, { el: "H", x: 0, y: 0, z: 42 }, { el: "Cl", x: 0, y: 0, z: 43 }], bonds: [...m.bonds, { a1: cb, a2: n, order: 1 }] };
    const text = writePdb([[{ ...asRead(more), biopolymer: withAdded(bp, [{ name: "CB", on: cb }, { name: "H", on: cb }, { name: "H", on: cb }, { name: "", on: cb }]) }]]);
    const ser = of(text, "ATOM").filter((l) => cols(l, 18, 26) === "SER A   1").map((l) => cols(l, 13, 16));
    expect(ser).toEqual([" N  ", " CA ", " C  ", " O  ", " CB ", " OG ", " C1 ", " H  ", " H1 ", "CL1 "]);
    // (a bond no residue's name says is given, from both its atoms
    const at = (name: string) => Number(cols(of(text, "ATOM").find((l) => cols(l, 13, 26) === `${name} SER A   1`)!, 7, 11));
    // - and with it its others: two atoms were named CB, and a residue with one name twice has no bond by its names)
    expect(of(text, "CONECT").map((l) => l.trimEnd())).toContain(conect(at(" CB "), at(" CA "), at(" OG "), at(" C1 ")));
    expect(of(text, "CONECT").map((l) => l.trimEnd())).toContain(conect(at(" C1 "), at(" CB ")));
  });

  it("is written as an entry whose file ends no chain is read: each chain ended after the last residue that is its own", () => {
    const text = entry((lines) => lines.filter((l) => !l.startsWith("TER")));
    expect(of(text, "TER")).toEqual([]);
    const back = written(opened(text));
    expect(of(back, "TER").map((l) => cols(l, 18, 27))).toEqual(["CYS A   6 ", "TRP B   2 "]);
    // (and a chain whose last residue, its end after it, is not there any more)
    const m = asRead(opened(entry()));
    const bp = m.biopolymer!;
    const cut = { ...m, biopolymer: { ...bp, residues: bp.residues.map(({ ends, ...r }) => (ends && r.chain === "A" ? r : { ...r, ...(ends ? { ends } : {}) })) } };
    expect(of(writePdb([[cut]]), "TER").map((l) => cols(l, 18, 27))).toEqual(["CYS A   6 ", "TRP B   2 "]);
  });

  it("is known not to have a value where its file leaves a column blank for an atom, and to have all where none is", () => {
    const lines = inventedPdb([{ name: "GLY" }]).split("\n");
    const leaving = (at?: number) => opened(lines.map((l) => (at && l.startsWith("ATOM") && cols(l, 13, 16) === " CA " ? over(l, [at, "      "]) : l)).join("\n")).biopolymer!.entry!.blank;
    expect([leaving(), leaving(55), leaving(61)]).toEqual([undefined, true, true]);
  });

  it("is known to have an atom that is not shown: one its file gives at a second place alone, on an atom shown at the first", () => {
    const text = inventedPdb([{ name: "GLY" }]).split("\n").flatMap((l) => {
      const name = l.startsWith("ATOM") ? cols(l, 13, 16).trim() : "";
      // (its C at both places; its O at B alone; a hydrogen of its CA at A alone)
      if (name === "C") return [over(l, [17, "A"]), over(l, [17, "B"])];
      if (name === "O") return [over(l, [17, "B"])];
      return name === "CA" ? [l, over(l, [13, " HA2A"], [47, (Number(cols(l, 47, 54)) + 1.09).toFixed(3).padStart(8)], [77, " H"])] : [l];
    });
    const m = opened(text.join("\n"));
    expect([m.biopolymer!.names.includes("O"), m.biopolymer!.entry!.elsewhere]).toEqual([false, 1]);
    expect(opened(inventedPdb([{ name: "GLY" }])).biopolymer!.entry!.elsewhere).toBeUndefined();
  });

  it("ends a chain where its file does, though that is not its last residue: two chains of one letter, as a dynamics program may give them", () => {
    const text = entry((lines) => {
      const after = lines.map((l) => cols(l, 18, 26)).lastIndexOf("HIS A   4") + 1;
      return [...lines.slice(0, after), record("TER", [7, "    0"], [18, "HIS A   4"]), ...lines.slice(after)];
    });
    const ends = (t: string) => of(t, "TER").map((l) => cols(l, 18, 27));
    expect(ends(text)).toEqual(["HIS A   4 ", "CYS A   6 ", "TRP B   2 "]);
    expect(ends(written(opened(text)))).toEqual(ends(text));
  });

  it("gives a nucleic acid's names their columns, the longest from the first of them", () => {
    const m = opened(inventedPdb([{ name: "DA" }, { name: "DC" }]));
    const { m: whole } = withHydrogens(m, "delta");
    const text = writePdb([[whole]]);
    const names = of(text, "ATOM").map((l) => cols(l, 13, 20));
    expect(names).toContain(" O5'  DA");
    expect(names).toContain("H5''  DC");
    expect(names).toContain(" H8   DA");
    expect(named(opened(text).biopolymer!).sort()).toEqual(named(whole.biopolymer).sort());
  });

  it("writes each model's places, and its own occupancies, B factors and alternate locations of the same atoms", () => {
    const a = opened(entry());
    const moved = { ...asRead(a), atoms: a.atoms.map((x) => ({ ...x, x: x.x + 1 })) };
    const text = writePdb([[asRead(a)], [moved]], { inPlace: true });
    expect(of(text, "MODEL", "ENDMDL").map((l) => l.trimEnd())).toEqual(["MODEL        1", "ENDMDL", "MODEL        2", "ENDMDL"]);
    expect(of(text, "TER").map((l) => cols(l, 7, 11))).toEqual([...of(entry(), "TER"), ...of(entry(), "TER")].map((l) => cols(l, 7, 11)));
    const back = opened(text);
    expect(back.frames).toHaveLength(1);
    expect(named(back.biopolymer!)).toEqual(named(a.biopolymer!));
    expect(() => writePdb([[asRead(a)], [{ ...moved, atoms: moved.atoms.slice(1), biopolymer: undefined }]])).toThrow(/same atoms/);

    // (a file of three models, the second's atoms a tenth nearer, as often there as not, and each with a B factor of its own)
    const lines = entry().split("\n").filter(Boolean);
    const isAtom = (l: string) => /^(ATOM|HETATM)/.test(l);
    const first = lines.findIndex(isAtom);
    const its = lines.slice(first).filter((l) => isAtom(l) || l.startsWith("TER"));
    const second = its.map((l, i) => (isAtom(l) ? over(l, [17, "B"], [31, (Number(cols(l, 31, 38)) - 0.1).toFixed(3).padStart(8)], [55, "  0.50"], [61, (i + 0.25).toFixed(2).padStart(6)]) : l));
    const models = [its, second, its].flatMap((m, k) => [record("MODEL", [11, String(k + 1).padStart(4)]), ...m, record("ENDMDL")]);
    const text3 = [...lines.slice(0, first), ...models, ...lines.slice(first).filter((l) => !its.includes(l))].join("\n") + "\n";
    const three = opened(text3);
    expect(three.frames).toHaveLength(2);
    const bp = three.biopolymer!;
    const inFrame = (f: number): PdbWriteMolecule[] => [{ ...asRead(three), atoms: three.atoms.map((x, i) => (f ? { ...x, x: three.frames![f - 1][3 * i], y: three.frames![f - 1][3 * i + 1], z: three.frames![f - 1][3 * i + 2] } : x)), biopolymer: withEach(bp, [recordsIn(bp, f)]) }];
    expect(writePdb([0, 1, 2].map(inFrame), { inPlace: true })).toBe(text3);
  });

  it("writes a B factor too large for two decimals with one or none, as its file may have it, and names the atom of one there is no room for", () => {
    const m = asRead(opened(entry()));
    const bp = m.biopolymer!;
    const field = (v: number) => cols(of(writePdb([[{ ...m, biopolymer: { ...bp, tempFactors: bp.tempFactors!.map((b, i) => (i ? b : v)) } }]]), "ATOM")[0], 61, 66);
    expect([12.345, 999.99, 1234.5, -99.99, -100.5, 12345.6, -1234.5, 123456, -0.001].map(field)).toEqual([" 12.35", "999.99", "1234.5", "-99.99", "-100.5", " 12346", "-1235", "123456", "  0.00"].map((s) => s.padStart(6)));
    expect(() => field(1234567)).toThrow("A PDB file has no room for the B factor of N of SER 1 in chain A, 1234567.");
    // (read back as it is written)
    const text = entry((lines) => [over(lines[0], [61, "1234.5"]), over(lines[1], [61, "-100.5"]), ...lines.slice(2)]);
    expect(written(opened(text))).toBe(text);
  });

  it("gives a hetero group's bonds in CONECT records, though its name says them, and not water's own", () => {
    const text = inventedPdb([{ name: "ALA" }, { name: "MSE" }, { name: "GLY" }]);
    // (its middle residue by HETATM records, as entries give it: its own bonds, and the two that hold it in its chain)
    const hetero = opened(text);
    const plain = opened(text.replace(/^HETATM(?=.{11}MSE)/gm, "ATOM  "));
    expect([hetero, plain].map((m) => m.biopolymer!.residues.map((r) => r.standard))).toEqual([[true, false, true], [true, true, true]]);
    expect(hetero.bonds).toHaveLength(plain.bonds.length);
    expect(of(written(plain), "CONECT")).toEqual([]);
    const its = hetero.bonds.filter((b) => [b.a1, b.a2].some((i) => hetero.biopolymer!.residueOf[i] === 1));
    const pairs = of(written(hetero), "CONECT").flatMap((l) => l.slice(11).trim().split(/\s+/).map((to) => [Number(cols(l, 7, 11)), Number(to)]));
    expect(its).toHaveLength(9);
    expect(pairs.filter(([p, q]) => p < q)).toHaveLength(its.length);
    expect(pairs).toHaveLength(2 * its.length);
  });

  it("keeps a water that its file gives by ATOM records, as a dynamics program does, by them, its hydrogens' bonds not given", () => {
    const at = (x: number, y = 0) => ({ x, y, z: 0 });
    const m = listedEntry([
      { name: "O", res: "WAT", seq: 7, at: at(0), el: "O" },
      { name: "H1", res: "WAT", seq: 7, at: at(0.757, 0.586), el: "H" },
      { name: "H2", res: "WAT", seq: 7, at: at(-0.757, 0.586), el: "H" },
      { record: "HETATM", name: "O", res: "HOH", seq: 8, at: at(9), el: "O" },
    ]);
    expect(m.bonds).toHaveLength(2);
    expect(linesOf(written(m)).map((l) => cols(l, 1, 26).trimEnd())).toEqual(["ATOM      1  O   WAT A   7", "ATOM      2  H1  WAT A   7", "ATOM      3  H2  WAT A   7", "HETATM    4  O   HOH A   8", "END"]);
  });

  it("gives a bond the names say too, where both its atoms are in other CONECT records", () => {
    const m = opened(entry());
    const bp = m.biopolymer!;
    const n = m.atoms.length;
    const [ca, cb] = ["CA", "CB"].map((name) => bp.names.findIndex((x, i) => x === name && bp.residues[bp.residueOf[i]].name === "LYS"));
    const more = (on: number[]) => writePdb([[{ atoms: [...m.atoms, ...on.map((i) => ({ ...m.atoms[i], el: "C", z: m.atoms[i].z + 30 }))], bonds: [...m.bonds, ...on.map((i, k) => ({ a1: i, a2: n + k }))], biopolymer: withAdded(bp, on.map((i) => ({ name: "", on: i }))) }]]);
    const its = (text: string, name: string) => {
      const at = (x: string) => Number(cols(of(text, "ATOM").find((l) => cols(l, 13, 26) === `${x} LYS B   1`)!, 7, 11));
      const to = of(text, "CONECT").filter((l) => Number(cols(l, 7, 11)) === at(name)).flatMap((l) => l.slice(11).trim().split(/\s+/).map(Number));
      return [" N  ", " CA ", " C  ", " CB ", " CG ", " C1 ", " C2 "].filter((x) => to.includes(of(text, "ATOM").some((l) => cols(l, 13, 26) === `${x} LYS B   1`) ? at(x) : -1)).map((x) => x.trim());
    };
    const both = more([ca, cb]);
    expect([its(both, " CA "), its(both, " CB ")]).toEqual([["CB", "C1"], ["CA", "C2"]]);
    // (one of them alone: only its new bond)
    expect(its(more([ca]), " CA ")).toEqual(["C1"]);
  });

  it("keeps the names of a file that has no chain: a ligand by itself", () => {
    const at = (x: number) => ({ x, y: 0, z: 0 });
    const m = listedEntry([
      { record: "HETATM", name: "C1", res: "EOH", seq: 301, at: at(0), el: "C" },
      { record: "HETATM", name: "C2", res: "EOH", seq: 301, at: at(1.52), el: "C" },
      { record: "HETATM", name: "O", res: "EOH", seq: 301, at: at(2.94), el: "O" },
    ]);
    expect(m.biopolymer).toBeUndefined();
    const text = written(m);
    expect(linesOf(text).map((l) => l.trimEnd())).toEqual([
      "HETATM    1  C1  EOH A 301       0.000   0.000   0.000  1.00 10.00           C",
      "HETATM    2  C2  EOH A 301       1.520   0.000   0.000  1.00 10.00           C",
      "HETATM    3  O   EOH A 301       2.940   0.000   0.000  1.00 10.00           O",
      "CONECT    1    2",
      "CONECT    2    1    3",
      "CONECT    3    2",
      "END",
    ]);
  });
});

describe("what an entry says of its atoms, written where it is still true", () => {
  /** An entry's molecule without the atoms of some of its residues. */
  const without = (m: FileMolecule3D, gone: (r: Biopolymer["residues"][number], name: string) => boolean): PdbWriteMolecule => {
    const bp = m.biopolymer!;
    const keep = m.atoms.flatMap((_, i) => (gone(bp.residues[bp.residueOf[i]], bp.names[i]) ? [] : [i]));
    const residues = bp.residues.map((_, k) => k).filter((k) => keep.some((i) => bp.residueOf[i] === k));
    const pick = <T,>(of?: readonly T[]) => of && keep.map((i) => of[i]);
    const [altLocs, occupancies, tempFactors] = [pick(bp.altLocs), pick(bp.occupancies), pick(bp.tempFactors)];
    return {
      atoms: keep.map((i) => m.atoms[i]),
      bonds: m.bonds.flatMap((b) => (keep.includes(b.a1) && keep.includes(b.a2) ? [{ a1: keep.indexOf(b.a1), a2: keep.indexOf(b.a2) }] : [])),
      biopolymer: { ...bp, names: pick(bp.names)!, residueOf: keep.map((i) => residues.indexOf(bp.residueOf[i])), residues: residues.map((k) => bp.residues[k]), structure: residues.map((k) => bp.structure[k]), altLocs, occupancies, tempFactors },
    };
  };
  const HEAD = ["TITLE", "SEQRES", "HELIX", "SHEET", "SSBOND", "LINK", "CRYST1"];
  const head = (m: PdbWriteMolecule) => HEAD.map((r) => of(writePdb([[m]], { inPlace: true }), r).length);

  it("leaves out a helix, a sheet's strand, a disulfide or a link whose residues are not there, and the sequence of a chain that is not", () => {
    const m = opened(entry());
    expect(head(asRead(m))).toEqual([2, 2, 1, 2, 1, 2, 1]);
    // (chain B alone: the strand that is left is a sheet of one, to none before it)
    const b = without(m, (r) => r.chain !== "B");
    expect(head(b)).toEqual([2, 1, 0, 1, 0, 0, 1]);
    const text = writePdb([[b]], { inPlace: true });
    expect(of(text, "SEQRES")[0].trimEnd()).toBe("SEQRES   1 B    2  LYS TRP");
    expect(of(text, "SHEET")[0].trimEnd()).toBe("SHEET    1   1 1 LYS B   1  TRP B   2  0");
    // (the zinc gone; a cysteine's sulfur gone)
    expect(head(without(m, (r) => r.name === "ZN"))).toEqual([2, 2, 1, 2, 1, 0, 1]);
    expect(head(without(m, (r, n) => r.seq === 6 && n === "SG"))).toEqual([2, 2, 1, 2, 0, 2, 1]);
    // (the disulfide no bond any more)
    const cut = asRead(m);
    const sulfur = (i: number) => m.atoms[i].el === "S";
    expect(head({ ...cut, bonds: cut.bonds.filter((x) => !(sulfur(x.a1) && sulfur(x.a2))) })).toEqual([2, 2, 1, 2, 0, 2, 1]);
  });

  it("splits a sheet that has lost a strand between others", () => {
    const strand = (k: number, chain: string, seq: number, last: number) => record("SHEET", [8, String(k).padStart(3)], [12, " AA"], [15, " 3"], [18, `ALA ${chain}${String(seq).padStart(4)}`], [29, `ALA ${chain}${String(last).padStart(4)}`], [39, k > 1 ? " 1" : " 0"]);
    const m = opened([strand(1, "A", 1, 2), strand(2, "B", 1, 2), strand(3, "C", 1, 2), inventedPdb(["A", "A", "B", "B", "C", "C"].map((chain, i) => ({ name: "ALA", chain, seq: 1 + (i % 2) })))].join("\n"));
    expect(of(written(m), "SHEET")).toHaveLength(3);
    const left = of(writePdb([[without(m, (r) => r.chain === "B")]]), "SHEET").map((l) => l.trimEnd());
    expect(left).toEqual(["SHEET    1   1 1 ALA A   1  ALA A   2  0", "SHEET    1   2 1 ALA C   1  ALA C   2  0"]);
  });

  it("says a crystal's cell, and bonds to another cell's atoms, of a molecule that stands where its file has it", () => {
    const m = asRead(opened(entry()));
    const moved = writePdb([[m]]);
    expect([of(moved, "CRYST1"), of(moved, "LINK").length, of(moved, "TITLE").length]).toEqual([[], 1, 2]);
  });

  it("measures a bond's length as it stands", () => {
    const m = asRead(opened(entry()));
    const zn = m.atoms.findIndex((a) => a.el === "Zn");
    const og = m.biopolymer!.names.indexOf("OG");
    const [p, q] = [m.atoms[og], m.atoms[zn]];
    const far = { ...m, atoms: m.atoms.map((a, i) => (i === zn ? { ...a, x: p.x + 2.5, y: p.y, z: p.z } : a)) };
    expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).not.toBeCloseTo(2.5, 1);
    expect(cols(of(writePdb([[far]]), "LINK")[0], 74, 78)).toBe(" 2.50");
    // (its file's own, where that is as long as the places say, to what their decimals hold)
    const says = (length: number, now: number) => {
      const entry = { ...m.biopolymer!.entry!, links: m.biopolymer!.entry!.links!.map((l, i) => (i ? l : { ...l, length })) };
      return cols(of(writePdb([[{ ...far, atoms: far.atoms.map((a, i) => (i === zn ? { ...a, x: p.x + now } : a)), biopolymer: { ...m.biopolymer!, entry } }]]), "LINK")[0], 74, 78);
    };
    expect([says(2.51, 2.504), says(2.52, 2.504)]).toEqual([" 2.51", " 2.50"]);
  });
});

describe("more than one molecule in a PDB file", () => {
  const own: PdbWriteMolecule = { atoms: [{ el: "O", x: 50, y: 0, z: 0 }], bonds: [] };

  it("tells two entries' chains apart by a letter no chain has, in every record that names them", () => {
    const m = asRead(opened(entry()));
    const text = writePdb([[m, m]]);
    expect([...new Set(of(text, "ATOM", "HETATM", "TER").map((l) => cols(l, 22, 22)))]).toEqual(["A", "B", "C", "D"]);
    expect(of(text, "SEQRES").map((l) => cols(l, 12, 12))).toEqual(["A", "B", "C", "D"]);
    expect(of(text, "HELIX").map((l) => [cols(l, 8, 10), cols(l, 12, 14), cols(l, 20, 20), cols(l, 32, 32)])).toEqual([["  1", " H1", "A", "A"], ["  2", "  1", "C", "C"]]);
    expect(of(text, "SHEET").map((l) => [cols(l, 12, 14), cols(l, 22, 22), cols(l, 50, 50), cols(l, 65, 65)])).toEqual([["  S", "A", " ", " "], ["  S", "B", "B", "A"], ["  1", "C", " ", " "], ["  1", "D", "D", "C"]]);
    expect(of(text, "SSBOND").map((l) => [cols(l, 8, 10), cols(l, 16, 16), cols(l, 30, 30)])).toEqual([["  1", "A", "A"], ["  2", "C", "C"]]);
    expect(of(text, "LINK").map((l) => [cols(l, 22, 22), cols(l, 52, 52)])).toEqual([["A", "A"], ["C", "C"]]);
    // (no title of the two, and no one crystal)
    expect(of(text, "TITLE", "CRYST1")).toEqual([]);
    const back = opened(text).biopolymer!;
    expect(named(back)).toHaveLength(2 * m.atoms.length);
    expect(new Set(named(back)).size).toBe(2 * m.atoms.length);
  });

  it("tells them apart where no residue of the two has one number either: two entries' chains are never one", () => {
    const [low, high] = [1, 151].map((seq) => asRead(opened(inventedPdb([{ name: "GLY", seq }, { name: "SER", seq: seq + 1 }]))));
    const lines = of(writePdb([[low, high]]), "ATOM", "HETATM", "TER");
    expect([...new Set(lines.map((l) => cols(l, 22, 26)))]).toEqual(["A   1", "A   2", "B 151", "B 152"]);
  });

  it("puts a molecule of one's own beside an entry in a chain no residue of the entry's is in", () => {
    const m = asRead(opened(entry()));
    const lines = of(writePdb([[m, own, own]]), "HETATM");
    expect(lines.slice(-2).map((l) => cols(l, 13, 27))).toEqual([" O1  UNL C   1 ", " O1  UNL C   2 "]);
    // (by themselves: chain A, as ever)
    expect(cols(writePdb([[own]]), 13, 27)).toBe(" O1  UNL A   1 ");
  });
});

describe("what a PDB file's columns cannot hold of an entry, refused", () => {
  const m = asRead(opened(entry()));
  const bp = m.biopolymer!;
  const first = (change: Partial<Biopolymer["residues"][number]>) => () => writePdb([[{ ...m, biopolymer: { ...bp, residues: bp.residues.map((r, i) => (i ? r : { ...r, ...change })) } }]]);

  it("refuses a residue's name of five letters, a chain's of three, an insertion code of two and a number past the columns, each by what it is", () => {
    const room = "A PDB file has no room for the";
    const one = "it holds one letter or digit at most.";
    expect(first({ name: "SERXY" })).toThrow(`${room} name of residue SERXY 1 in chain A: it holds four letters or digits at most.`);
    expect(first({ chain: "AAA" })).toThrow(`${room} chain of residue SER 1 in chain AAA: it holds two letters or digits at most.`);
    expect(first({ iCode: "AB" })).toThrow(`${room} insertion code of residue SER 1AB in chain A: ${one}`);
    expect(first({ seq: -1000 })).toThrow(`${room} number of SER -1000 in chain A, -1000.`);
    expect(first({ seq: 2_436_112 })).toThrow(`${room} number of SER 2436112 in chain A, 2436112.`);
    for (const change of [{ name: "SERX" }, { seq: 9_999 }, { seq: 10_000 }, { seq: -999 }]) expect(first(change)).not.toThrow();
  });

  it("writes a residue's name of four letters over the blank column after three, in every record that names it, and reads it back", () => {
    const text = inventedPdb([{ name: "SER" }, { name: "GLY" }, { name: "SER" }, { name: "GLY" }], { head: ["SEQRES   1 A    4  SER GLY SERPGLY", "HELIX    1   1 SER A    1  SERPA    3  1                                   3"].map((l) => l.padEnd(80)) })
      .split("\n")
      .map((l) => (/^(ATOM|TER)/.test(l) && cols(l, 23, 26) === "   3" ? over(l, [18, "SERP"]) : l).padEnd(80));
    const m = opened(text.join("\n"));
    expect(m.biopolymer!.residues.map((r) => r.name)).toEqual(["SER", "GLY", "SERP", "GLY"]);
    const again = written(m).split("\n");
    for (const name of ["SEQRES", "HELIX", "ATOM"]) expect(of(again.join("\n"), name)).toEqual(of(text.join("\n"), name));
    expect(cols(of(again.join("\n"), "ATOM").find((l) => cols(l, 23, 26) === "   3")!, 18, 22)).toBe("SERPA");
  });

  describe("a chain of two letters", () => {
    const LETTER_AT: Record<string, number[]> = { ATOM: [21], HETATM: [21], TER: [21], SEQRES: [11], HELIX: [19, 31], SHEET: [21, 32, 49, 64], SSBOND: [15, 29], LINK: [21, 51] };
    /** A file's text with `letter` before every chain's own, where a record has one; `but` a record it is left as it is in. */
    const before = (text: string, letter: string, but?: string) =>
      text
        .split("\n")
        .map((l) => (LETTER_AT[l.slice(0, 6).trim()] ?? []).filter((at) => !(but && l.startsWith(but)) && cols(l, at + 1, at + 1).trim()).reduce((s, at) => over(s, [at, letter]), l))
        .join("\n");
    /** The chains a text has by its atoms' lines, in the column of one letter and the one before it - or where names of four letters have that, in the one. */
    const inText = (text: string, from = 21) => [...new Set(of(text, "ATOM", "HETATM").map((l) => cols(l, from, 22).trim()))];
    const named = (m: PdbWriteMolecule) => [...new Set(m.biopolymer!.residues.map((r) => r.chain))];

    it("is written over the blank column before its own, in every record that names it, and reads back", () => {
      const own = opened(entry());
      const text = before(entry(), "B");
      const m = opened(text);
      expect(named(m)).toEqual(named(own).map((c) => `B${c}`));
      // (but for the letter it is the entry it was: residues, bonds and all)
      expect(m.bonds).toEqual(own.bonds);
      expect(m.biopolymer!.residues.map((r) => ({ ...r, chain: r.chain.slice(1) }))).toEqual(own.biopolymer!.residues);
      expect(m.biopolymer!.structure).toEqual(own.biopolymer!.structure);
      const out = writePdb([[asRead(m)]], { inPlace: true });
      expect(out).toBe(before(writePdb([[asRead(own)]], { inPlace: true }), "B"));
      expect(opened(out).biopolymer).toEqual(m.biopolymer);
    });

    it("has the hydrogens a chain of one letter has", () => {
      const [one, two] = [entry(), before(entry(), "B")].map((text) => asRead(opened(text)));
      const given = (m: PdbWriteMolecule) => chainHydrogens({ ...m, biopolymer: m.biopolymer! } as never, chainsSurvey({ ...m, biopolymer: m.biopolymer! } as never) as never);
      expect(JSON.stringify(given(two)).split('"BA"').join('"A"').split('"BB"').join('"B"')).toEqual(JSON.stringify(given(one)));
    });

    it("is written with one where a residue's name needs the column: its last, or one that no chain has", () => {
      const m = asRead(opened(before(inventedPdb([{ name: "SER" }, { name: "GLY" }, { name: "SER", chain: "C" }]), "B")));
      expect(inText(writePdb([[m]]))).toEqual(["BA", "BC"]);
      const long = (m: PdbWriteMolecule) => ({ ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r, k) => (k ? r : { ...r, name: "SERP" })) } });
      expect(inText(writePdb([[long(m)]]), 22)).toEqual(["A", "C"]);
      // (chain A is there too, and another that ends with A)
      const more = asRead(opened([before(inventedPdb([{ name: "SER" }, { name: "GLY" }]), "B"), before(inventedPdb([{ name: "SER" }, { name: "GLY" }]), "C"), inventedPdb([{ name: "SER" }, { name: "GLY" }])].map((t) => of(t, "ATOM", "TER").join("\n")).join("\n")));
      expect(named(more)).toEqual(["BA", "CA", "A"]);
      expect(inText(writePdb([[more]]))).toEqual(["BA", "CA", "A"]);
      expect(inText(writePdb([[long(more)]]), 22)).toEqual(["B", "C", "A"]);
      // (two that end alike: the second has the next)
      expect(inText(writePdb([[long(m), { ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r) => ({ ...r, chain: `C${r.chain[1]}` })) } }]]), 22)).toEqual(["A", "C", "B", "D"]);
    });

    it("is written with one where the file would not say that the letter is its: a ligand's alone, or residues' of one name", () => {
      const m = asRead(opened(before(inventedPdb([{ name: "SER" }, { name: "GLY" }]), "B")));
      const as = (name: string, chain: string) => ({ ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r) => ({ ...r, name, chain })) } });
      expect(inText(writePdb([[as("LIG", "BA")]]))).toEqual(["A"]);
      expect(inText(writePdb([[as("LYS", "HA")]]))).toEqual(["A"]);
      expect(inText(writePdb([[as("SER", "HA")]]))).toEqual(["A"]);
      expect(inText(writePdb([[{ ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r) => ({ ...r, chain: "HA" })) } }]]))).toEqual(["HA"]);
      // (and beside a chain that says it, with both)
      expect(inText(writePdb([[m, as("LIG", "CA")]]))).toEqual(["BA", "CA"]);
    });

    it("is written with both beside another whose residues' numbers go on from its own, the end of each being written", () => {
      const m = asRead(opened(before(inventedPdb([{ name: "SER" }, { name: "GLY" }, { name: "SER", chain: "C" }]), "B")));
      const on = { ...m, biopolymer: { ...m.biopolymer!, residues: m.biopolymer!.residues.map((r, k) => ({ ...r, seq: k + 1, chain: k > 1 ? "CA" : "BA" })) } };
      expect(inText(writePdb([[on]]))).toEqual(["BA", "CA"]);
    });

    it("that a molecule before it has is written with a letter that no chain has", () => {
      const m = asRead(opened(before(inventedPdb([{ name: "SER" }, { name: "GLY" }]), "B")));
      expect(inText(writePdb([[m, m]]))).toEqual(["BA", "A"]);
    });
  });

  it("numbers residues past 9,999 and atoms past 99,999 on with a letter first, in every record that has the number", () => {
    const text = inventedPdb([{ name: "CYS" }, { name: "GLY" }, { name: "SER" }, { name: "GLY" }])
      .split("\n")
      .map((l) => (/^(ATOM|TER)/.test(l) ? over(l, [23, ["9998", "9999", "A000", "A001"][Number(cols(l, 23, 26)) - 1]]).padEnd(80) : l))
      .join("\n");
    const m = opened(text);
    expect(m.biopolymer!.residues.map((r) => r.seq)).toEqual([9_998, 9_999, 10_000, 10_001]);
    expect(of(written(m), "ATOM")).toEqual(of(text, "ATOM"));
    expect(of(written(m), "TER").map((l) => cols(l, 18, 27))).toEqual(["GLY AA001 "]);
    // (100,002 atoms, six to a residue, and the end of the chain the first residue is: it is 7, the last atom 100,003. That one's residue is the 16,667th: 6,667 past 10,000, 5 x 36 x 36 + 5 x 36 + 7)
    const n = 100_002;
    const residues = Array.from({ length: n / 6 }, (_, k) => ({ ...bp.residues[0], standard: false, name: "LIG", chain: k ? "B" : "A", seq: k + 1, ...(k ? {} : { ends: true as const }) }));
    const many: PdbWriteMolecule = {
      atoms: Array.from({ length: n }, () => ({ el: "O", x: 0, y: 0, z: 0 })),
      bonds: [{ a1: n - 2, a2: n - 1 }],
      biopolymer: { names: Array.from({ length: n }, () => ""), residueOf: Array.from({ length: n }, (_, i) => Math.floor(i / 6)), residues, structure: residues.map(() => null) },
    };
    const lines = of(writePdb([[many]]), "HETATM", "TER", "CONECT");
    expect(lines.slice(6, 8).map((l) => cols(l, 1, 11))).toEqual(["TER       7", "HETATM    8"]);
    expect(lines.slice(100_000 - 1, 100_000 + 5).map((l) => cols(l, 7, 31).trimEnd())).toEqual(["A0000  O3  LIG BA557", "A0001  O4  LIG BA557", "A0002  O5  LIG BA557", "A0003  O6  LIG BA557", "A0002A0003", "A0003A0002"]);
  });

  it("refuses more chains than there are letters", () => {
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"];
    const all = { ...m, biopolymer: { ...bp, residues: bp.residues.map((r, i) => ({ ...r, chain: letters[i] })) } };
    const rest = letters.slice(bp.residues.length).map((chain) => ({ ...m, biopolymer: { ...bp, residues: bp.residues.map((r) => ({ ...r, chain })) } }));
    expect(() => writePdb([[all, ...rest]])).not.toThrow();
    expect(() => writePdb([[all, ...rest, m]])).toThrow(/more chains here than those/);
  });
});

describe("what a PDB file cannot hold, said (pdbLeavesOut)", () => {
  it("says a mass number other than hydrogen's D and T, and a charge past 9, and how many atoms lose each", () => {
    const atoms = [
      { el: "C", isotope: 13 },
      { el: "C", isotope: 13 },
      { el: "O", isotope: 18 },
      { el: "H", isotope: 2 },
      { el: "Fe", charge: 10 },
    ];
    expect(pdbLeavesOut(atoms)).toBe("A PDB file cannot hold 3 atoms' isotopes (13C, 18O) - it holds hydrogen's D and T only; or 1 atom's charge - it holds charges up to 9 either way: left out.");
    // (and the file written leaves them out, as said: the carbon written C, the iron's charge blank)
    const text = writePdb([[{ atoms: atoms.map((a, i) => ({ ...a, x: i, y: 0, z: 0 })), bonds: [] }]]);
    const lines = text.split("\n").filter((l) => l.startsWith("HETATM") || l.startsWith("ATOM"));
    expect(lines.map((l) => l.slice(76, 78).trim())).toEqual(["C", "C", "O", "D", "FE"]);
    expect(lines[4].slice(78, 80)).toBe("  ");
  });

  it("says nothing where it holds it all: D, T and charges up to 9", () => {
    expect(pdbLeavesOut([{ el: "H", isotope: 2 }, { el: "H", isotope: 3 }, { el: "N", charge: 1 }, { el: "U", charge: -9 }, { el: "C" }])).toBeNull();
  });
});
