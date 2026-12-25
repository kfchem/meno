import { describe, expect, it } from "vitest";
import { inventedPdb } from "../../testing/inventedChain";
import { readStructures } from "../io/structures";
import { entryResidues } from "./biopolymer";
import { chainsSurvey } from "./chainHydrogens";
import { RESIDUES } from "./chainResidues";
import type { PdbAtom } from "./pdb";
import { bondsOfEntry, chainResidues, kindBonds, type NamedAtoms } from "./residueBonds";

type Place = [number, number, number];
type Group = { name: string; seq: number; chain?: string; het?: true; alt?: string; atoms: Record<string, Place> };

const elementOf = (name: string) => ({ ZN: "Zn", MG: "Mg", SE: "Se" })[name] ?? name.charAt(0);
/** Atoms as an entry names them, each at the place it is given. */
function entry(groups: Group[]): NamedAtoms & { names: string[]; near: [number, number][] } {
  const atoms = groups.flatMap((g) =>
    Object.entries(g.atoms).map(
      ([name, [x, y, z]]): PdbAtom => ({ record: g.het ? "HETATM" : "ATOM", serial: 1, name, altLoc: g.alt ?? "", resName: g.name, chainID: g.chain ?? "A", resSeq: g.seq, iCode: "", x, y, z, element: elementOf(name) }),
    ),
  );
  const near = atoms.flatMap((_, p) => atoms.slice(p + 1).map((__, k): [number, number] => [p, p + 1 + k]));
  return {
    atoms: atoms.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z })),
    biopolymer: entryResidues(atoms),
    altLocs: atoms.map((a) => a.altLoc),
    names: atoms.map((a) => `${a.resSeq}${a.altLoc}.${a.name}`),
    // (every pair there is, as if each two atoms stood as near as bonded ones)
    near,
  };
}
const said = (m: { names: string[] }, bonds: readonly (readonly [number, number])[]) => bonds.map(([p, q]) => [m.names[p], m.names[q]].sort().join(" ")).sort();
const pairs = (m: { names: string[] }, ...of: string[]) => of.map((t) => t.split("-").map((n) => m.names.indexOf(n)) as [number, number]);
/** A residue's atoms all within a third of an ångström of a place, no two in one. */
const heap = (name: string, at: Place = [0, 0, 0], more: string[] = [], without: string[] = []) =>
  Object.fromEntries([...RESIDUES.get(name)!.atoms.keys(), ...more].filter((n) => !without.includes(n)).map((n, i): [string, Place] => [n, [at[0] + Math.cos(i) * (0.1 + i * 0.008), at[1] + Math.sin(i) * (0.1 + i * 0.008), at[2] + i * 0.02]]));

describe("a residue's own bonds", () => {
  it("are its kind's, whatever its atoms' distances say: every residue Meno has a table of", () => {
    expect(RESIDUES.size).toBe(36);
    for (const [name, kind] of RESIDUES) {
      const m = entry([{ name, seq: 1, atoms: heap(name) }]);
      const want = kind.bonds.map((b) => [`1.${b.a}`, `1.${b.b}`].sort().join(" ")).sort();
      expect(said(m, bondsOfEntry(m, m.near)), name).toEqual(want);
      expect(said(m, bondsOfEntry(m, [])), name).toEqual(want);
    }
  });
  it("go up to 3 angstroms - further, and none of it is by its kind - and there is none between two atoms in one place", () => {
    const at = (d: number) => entry([{ name: "ALA", seq: 1, atoms: { N: [0, 0, 1.4], CA: [0, 0, 0], C: [0, 1.5, 0], CB: [d, 0, 0] } }]);
    expect([0.05, 0.2, 1.83, 2.51, 2.99, 3.01].map((d) => said(at(d), kindBonds(at(d))).join(", "))).toEqual(["1.C 1.CA, 1.CA 1.N", ...Array(4).fill("1.C 1.CA, 1.CA 1.CB, 1.CA 1.N"), ""]);
    // (a chain's last oxygen as the rest)
    const end = (d: number) => entry([{ name: "ALA", seq: 1, atoms: { CA: [0, 0, 1.5], C: [0, 0, 0], O: [0, 1.2, 0], OXT: [d, 0, 0] } }]);
    expect([1.3, 2.7, 3.01].map((d) => said(end(d), kindBonds(end(d))).includes("1.C 1.OXT"))).toEqual([true, true, false]);
  });
  it("are none between two alternate locations of it, however near", () => {
    const of = (atoms: Record<string, Place>, alt?: string): Group => ({ name: "SER", seq: 1, atoms, ...(alt ? { alt } : {}) });
    const m = entry([of({ N: [0, 0, 0], CA: [1.5, 0, 0], C: [2.3, 1.2, 0] }), of({ CB: [2.2, -1.2, 0] }, "A"), of({ OG: [2.2, -2.6, 0] }, "B")]);
    expect(said(m, bondsOfEntry(m, m.near))).toEqual(["1.C 1.CA", "1.CA 1.N", "1.CA 1A.CB"]);
  });
  it("are its kind's though its middle atom is listed with the other residue at its place", () => {
    const at = { name: "SER", seq: 1 };
    const m = entry([{ ...at, atoms: { N: [0, 0, 0], CA: [1.5, 0, 0], C: [2.3, 1.2, 0] } }, { ...at, alt: "A", atoms: { CB: [2.2, -1.2, 0], OG: [2.2, -2.6, 0] } }, { ...at, name: "THR", alt: "B", atoms: { CB: [1.5, -2.3, 0], OG1: [1.5, -3.7, 0], CG2: [0.1, -2.3, 0] } }]);
    expect(said(m, kindBonds(m))).toEqual(["1.C 1.CA", "1.CA 1.N", "1.CA 1A.CB", "1.CA 1B.CB", "1A.CB 1A.OG", "1B.CB 1B.CG2", "1B.CB 1B.OG1"]);
  });
  it("have a chain's last oxygen, a first phosphate's third, and the names older entries give", () => {
    const ends = entry([{ name: "GLY", seq: 1, atoms: heap("GLY", [0, 0, 0], ["OXT"]) }, { name: "DA", seq: 1, chain: "B", atoms: { P: [0, 0, 0], OP3: [1, 0, 0], "C4'": [0, 4, 0] } }]);
    expect(said(ends, kindBonds(ends))).toEqual(expect.arrayContaining(["1.C 1.OXT", "1.OP3 1.P"]));
    const old = entry([{ name: "DT", seq: 1, atoms: { P: [0, 0, 0], O1P: [1, 0, 0], "O5*": [0, 1, 0], "C5*": [0, 2, 0], "C4*": [0, 3, 0] } }]);
    expect(said(old, kindBonds(old))).toEqual(["1.C4* 1.C5*", "1.C5* 1.O5*", "1.O1P 1.P", "1.O5* 1.P"]);
  });
  it("are by distance where a name of the table's is another molecule's, or an atom's name comes twice", () => {
    // (a program's molecule called A, its atoms numbered; a glycine with two CAs)
    const other = entry([{ name: "A", seq: 1, het: true, atoms: { C1: [0, 0, 0], C2: [1.5, 0, 0], O7: [3, 0, 0] } }]);
    expect(said(other, bondsOfEntry(other, pairs(other, "1.C1-1.C2", "1.C2-1.O7")))).toEqual(["1.C1 1.C2", "1.C2 1.O7"]);
    const atoms = ["N", "CA", "CA", "C"].map((name, i): PdbAtom => ({ record: "ATOM", serial: i, name, altLoc: "", resName: "GLY", chainID: "A", resSeq: 1, iCode: "", x: i * 1.5, y: 0, z: 0, element: name[0] }));
    // (nor where a few of its atoms only happen to be named as the table's: those two bonded to each other, which its kind does not have)
    const few = entry([{ name: "A", seq: 1, het: true, atoms: { C1: [0, 0, 0], C2: [1.5, 0, 0], C4: [3, 0, 0], C9: [4.5, 0, 0], C10: [6, 0, 0] } }]);
    expect(said(few, bondsOfEntry(few, pairs(few, "1.C1-1.C2", "1.C2-1.C4", "1.C4-1.C9", "1.C9-1.C10")))).toEqual(["1.C1 1.C2", "1.C10 1.C9", "1.C2 1.C4", "1.C4 1.C9"]);
    const twice: NamedAtoms = { atoms: atoms.map((a) => ({ el: a.element, x: a.x, y: 0, z: 0 })), biopolymer: entryResidues(atoms) };
    expect(bondsOfEntry(twice, [[0, 1], [1, 2], [2, 3]])).toEqual([[0, 1], [1, 2], [2, 3]]);
  });
});

describe("a small molecule that bears a residue's name", () => {
  /** Atoms of one element or another, each named, as a molecule of an entry (`name`), with what its CONECT records say (`conect`, by the atoms' places); its bonds as Meno opens it. */
  const opened = (name: string, atoms: [string, number, number][], conect: [number, number][] = [], record = "HETATM") => {
    const lines = atoms.map(([n, x, y], i) => `${record.padEnd(6)}${String(i + 1).padStart(5)}  ${n.padEnd(3)} ${name.padStart(3)} A   1    ${x.toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}${"0.000".padStart(8)}  1.00 10.00          ${n[0].padStart(2)}`);
    const bonds = conect.map(([p, q]) => `CONECT${String(p + 1).padStart(5)}${String(q + 1).padStart(5)}`);
    const m = readStructures("pdb", "small.pdb", [...lines, ...bonds, "END", ""].join("\n")).molecules3d![0];
    return m.bonds.map((b) => `${atoms[b.a1][0]}-${atoms[b.a2][0]}`).sort();
  };
  /** A flat ring of bonds 1.38 angstroms long, its atoms in the order they are named. */
  const ring = (...names: string[]) => names.map((n, i): [string, number, number] => [n, ...([Math.cos, Math.sin].map((f) => (0.69 / Math.sin(Math.PI / names.length)) * f((2 * Math.PI * i) / names.length)) as [number, number])]);
  /** A chain of atoms, each 1.5 angstroms from the one before and 2.5 from the one before that. */
  const zigzag = (...names: string[]) => names.map((n, i): [string, number, number] => [n, i * 1.25, i % 2 ? 0.83 : 0]);
  const inOrder = (names: string[], closed: boolean) => names.flatMap((n, i) => (i + 1 < names.length ? [[n, names[i + 1]]] : closed ? [[names[0], n]] : [])).map((p) => p.join("-")).sort();

  it("has the bonds its atoms' places say: an imidazole and a pyrimidine called A, all their atoms named as adenine's", () => {
    for (const record of ["HETATM", "ATOM"]) {
      expect(opened("A", ring("N1", "C2", "N3", "C4", "C5"), [], record)).toEqual(inOrder(["N1", "C2", "N3", "C4", "C5"], true));
      // (its numbers not going round it)
      const names = ["N1", "C4", "C2", "C5", "N3", "C6"];
      expect(opened("A", ring(...names), [], record)).toEqual(inOrder(names, true));
    }
  });
  it("so too with an alanine's names in another order: some of the atoms alanine bonds too far apart, or most of them two bonds apart", () => {
    for (const names of [["N", "O", "C", "CB", "CA"], ["N", "C", "CA", "O", "CB"]]) expect(opened("ALA", zigzag(...names)), names.join()).toEqual(inOrder(names, false));
    // (and an alanine is one, drawn out of shape as old entries have some: half of its bonds as long as bonds are, and no more)
    expect(opened("ALA", [["N", 0, 0], ["CA", 2.3, 0], ["CB", 2.3, 2.6], ["C", 3.8, 0], ["O", 3.8, -1.23]], [], "ATOM")).toEqual(["C-O", "CA-C", "CA-CB", "N-CA"]);
    expect(opened("ALA", [["N", 0, 0], ["CA", 1.25, 0.83], ["CB", 1.25, 2.36], ["C", 2.5, 0], ["O", 2.5, -1.23]])).toEqual(["C-O", "CA-C", "CA-CB", "N-CA"]);
  });
  it("so too with a few of its atoms named as a glycine's, near enough to be one: a small ring of them, and the rest of the molecule", () => {
    const rest: [string, number, number][] = [["C4", 2.3, 0], ["C5", 3, 1.3], ["O6", 4.4, 1.3], ["C7", 3, -1.3]];
    expect(opened("GLY", [...ring("N", "CA", "C"), ...rest])).toEqual([...inOrder(["N", "CA", "C"], true), "C4-C5", "C4-C7", "C5-O6", "N-C4"].sort());
  });
  it("has the bonds its file gives before any others, by kind or by distance", () => {
    // (each atom spoken for: a bond more than its places say, and one fewer; and an order of alanine's names that places alone do not tell from alanine's)
    const names = ["CB", "N", "CA", "O", "C"];
    expect(opened("ALA", zigzag(...names), [[0, 1], [1, 2], [2, 3], [3, 4]])).toEqual(inOrder(names, false));
    expect(opened("ALA", zigzag("N", "CA", "C", "O", "CB"), [[0, 1], [1, 2], [2, 3], [0, 4]])).toEqual(["C-O", "CA-C", "N-CA", "N-CB"]);
  });
});

/** A backbone's atoms: N, CA, C and O along x, its N at `x`. */
const back = (x: number, y = 0): Record<string, Place> => ({ N: [x, y, 0], CA: [x + 1.4, y, 0], C: [x + 2.8, y, 0], O: [x + 2.8, y + 1.2, 0] });

describe("a chain's links", () => {
  it("are each residue's to the next, as far as 2.5 angstroms: none over a gap, to another chain, or to water", () => {
    const m = entry([
      { name: "GLY", seq: 1, atoms: back(0) },
      { name: "GLY", seq: 2, atoms: back(5) },
      { name: "GLY", seq: 7, atoms: back(12) },
      { name: "GLY", seq: 1, chain: "B", atoms: back(15) },
    ]);
    const links = said(m, kindBonds(m)).filter((t) => t.split(" ")[0].split(".")[0] !== t.split(" ")[1].split(".")[0]);
    expect(links).toEqual(["1.C 2.N"]);
    // (its own bonds go further)
    const [glycines, nucleotides] = [
      (d: number) => entry([{ name: "GLY", seq: 1, atoms: back(0) }, { name: "GLY", seq: 2, atoms: back(2.8 + d) }]),
      (d: number) => entry([{ name: "DA", seq: 1, atoms: { "C4'": [0, 1.5, 0], "C3'": [0, 0, 0], "O3'": [1.4, 0, 0] } }, { name: "DC", seq: 2, atoms: { P: [1.4 + d, 0, 0], OP1: [1.4 + d, 1.5, 0], "C4'": [4.4 + d, 0, 0] } }]),
    ];
    for (const of of [glycines, nucleotides]) expect([1.33, 2.49, 2.51, 2.7].map((d) => said(of(d), bondsOfEntry(of(d), [])).filter((t) => t.includes("1.") && t.includes("2.")).length)).toEqual([1, 1, 0, 0]);
  });
  it("are a nucleotide's O3' to the next one's phosphorus, a cap's to the end it closes, and none of a protein's to a nucleotide", () => {
    const dna = entry([{ name: "DA", seq: 1, atoms: { P: [0, 0, 0], "O3'": [3, 0, 0], "C3'": [3, 1, 0], "C4'": [3, 2, 0] } }, { name: "DC", seq: 2, atoms: { P: [5, 0, 0], "O5'": [6, 0, 0], "C4'": [8, 0, 0] } }]);
    expect(said(dna, kindBonds(dna))).toContain("1.O3' 2.P");
    const capped = entry([
      { name: "ACE", seq: 0, het: true, atoms: { CH3: [-3, 0, 0], C: [-1.5, 0, 0], O: [-1.5, 1, 0] } },
      { name: "GLY", seq: 1, atoms: back(0) },
      { name: "GLY", seq: 2, atoms: back(4.2) },
      { name: "NH2", seq: 3, het: true, atoms: { N: [8.5, 0, 0] } },
    ]);
    expect(chainResidues(capped)).toEqual([0, 1, 2, 3]);
    expect(said(capped, kindBonds(capped))).toEqual(expect.arrayContaining(["0.C 0.CH3", "0.C 1.N", "2.C 3.N"]));
    const mixed = entry([{ name: "GLY", seq: 1, atoms: back(0) }, { name: "DA", seq: 2, atoms: { P: [4, 0, 0], "O5'": [5.5, 0, 0], "C4'": [8, 0, 0] } }]);
    expect(said(mixed, kindBonds(mixed)).filter((t) => t.includes("2.P") && t.includes("1."))).toEqual([]);
  });
  it("go from either of two residues at one place to the next, listed one after the other or in turn", () => {
    const [ser, pro]: Record<string, Place>[] = [{ ...back(4.2), CB: [5.6, -1.5, 0] }, { ...back(4.3), CB: [5.7, -1.5, 0.2] }];
    const around = [{ name: "GLY", seq: 1, atoms: back(0) }, { name: "GLY", seq: 3, atoms: back(8.4) }];
    const after = entry([around[0], { name: "SER", seq: 2, alt: "A", atoms: ser }, { name: "PRO", seq: 2, alt: "B", atoms: pro }, around[1]]);
    const inTurn = entry([around[0], ...Object.keys(ser).flatMap((n) => [{ name: "SER", seq: 2, alt: "A", atoms: { [n]: ser[n] } }, { name: "PRO", seq: 2, alt: "B", atoms: { [n]: pro[n] } }]), around[1]]);
    for (const m of [after, inTurn]) {
      const bonds = said(m, bondsOfEntry(m, m.near));
      expect(bonds.filter((t) => t.startsWith("1.") && t.includes("2"))).toEqual(["1.C 2A.N", "1.C 2B.N"]);
      expect(bonds.filter((t) => t.includes("3.") && t.includes("2"))).toEqual(["2A.C 3.N", "2B.C 3.N"]);
      expect(bonds.filter((t) => t.includes("2A.") && t.includes("2B."))).toEqual([]);
      expect(bonds.filter((t) => t.startsWith("2A.") && t.includes(" 2A."))).toHaveLength(4);
    }
  });
});

describe("bonds between residues that distances give", () => {
  const two = (a: Partial<Group>, b: Partial<Group>) => entry([{ name: "ALA", seq: 1, atoms: {}, ...a }, { name: "ALA", seq: 9, chain: "B", atoms: {}, ...b }]);
  const between = (m: ReturnType<typeof entry>, linked: [number, number][] = []) => said(m, bondsOfEntry(m, m.near, linked)).filter((t) => t.includes("1.") && t.includes("9."));
  const whole = (name: string, more: string[] = [], without: string[] = []) => ({ name, atoms: heap(name, [0, 0, 0], more, without) });

  it("are none where two residues are only too near each other", () => {
    expect(between(two(whole("LYS", ["OXT"]), whole("ASP", ["OXT"])))).toEqual([]);
    expect(between(two(whole("PHE", ["OXT"]), whole("LEU", ["OXT"])))).toEqual([]);
  });
  it("are a disulfide's, and an end's nitrogen to an end's carbonyl, or its O3' to its phosphate: a ring of residues closed", () => {
    expect(between(two(whole("CYS", ["OXT"]), whole("CYS", ["OXT"])))).toEqual(["1.SG 9.SG"]);
    expect(between(two(whole("GLY", ["OXT"]), whole("GLY")))).toEqual(["1.N 9.C"]);
    expect(between(two(whole("DA", ["OP3"]), whole("DC")))).toEqual(["1.O3' 9.P"]);
    expect(between(two(whole("DA", ["OP3"]), whole("DC", ["OP3"])))).toEqual([]);
  });
  it("are none on an atom that has its link in its chain", () => {
    // (the second glycine's nitrogen has the first's carbonyl; the other chain's end stands on it)
    const m = entry([{ name: "GLY", seq: 1, atoms: back(0) }, { name: "GLY", seq: 2, atoms: { ...back(4.2), OXT: [7, -1.2, 0] } }, { name: "GLY", seq: 9, chain: "B", atoms: { ...back(4.2, 1.4), C: [4.2, 1.3, 0], O: [4.2, 2.5, 0] } }]);
    expect(said(m, bondsOfEntry(m, pairs(m, "2.N-9.C")))).not.toContain("2.N 9.C");
    expect(said(m, bondsOfEntry(m, pairs(m, "1.N-9.C")))).toContain("1.N 9.C");
  });
  it("are a side chain's amide, ester or thioester, on a carbonyl without the atom it lost", () => {
    // (a carboxyl's or an amide's carbon with all of its own is only near)
    expect(between(two(whole("LYS", ["OXT"]), whole("GLY"))).filter((t) => t.includes("NZ"))).toEqual(["1.NZ 9.C"]);
    for (const [name, lost, c] of [["ASP", "OD2", "CG"], ["ASN", "ND2", "CG"], ["GLU", "OE2", "CD"], ["GLN", "NE2", "CD"]])
      for (const [on, n] of [["LYS", "NZ"], ["SER", "OG"], ["THR", "OG1"], ["TYR", "OH"], ["CYS", "SG"]]) {
        const its = between(two(whole(on, ["OXT"]), whole(name, ["OXT"], [lost])));
        expect(its, `${on} ${name}`).toContain(`1.${n} 9.${c}`);
        // (and the first nitrogen of either, as near)
        expect(its.filter((t) => t !== `1.N 9.${c}`), `${on} ${name}`).toHaveLength(1);
        expect(between(two(whole(on, ["OXT"]), whole(name, ["OXT"]))), `${on} ${name}`).toEqual([]);
      }
  });
  it("are those the entry's own records link, whatever they are", () => {
    const m = two(whole("TYR", ["OXT"]), whole("MET", ["OXT"]));
    expect(between(m)).toEqual([]);
    expect(between(m, pairs(m, "9.SD-1.CE1"))).toEqual(["1.CE1 9.SD"]);
  });
  it("are as their distances give where the table does not know one of the two: a sugar, a metal, a modified residue, a ligand", () => {
    for (const [name, atom] of [["NAG", "C1"], ["ZN", "ZN"], ["SEP", "OG"], ["LIG", "C7"]]) {
      const m = two(whole("ASN", ["OXT"]), { name, het: true, atoms: { [atom]: [0.5, 0, 0] } });
      expect(said(m, bondsOfEntry(m, pairs(m, `1.ND2-9.${atom}`))).filter((t) => t.includes("9.")), name).toEqual([`1.ND2 9.${atom}`]);
    }
  });
  it("are none of water's, but to a metal and its own hydrogens, whatever a record says", () => {
    const m = entry([{ name: "ASP", seq: 1, atoms: heap("ASP") }, { name: "HOH", seq: 2, het: true, atoms: { O: [0, 1, 0], H1: [0, 2, 0] } }, { name: "MG", seq: 3, het: true, atoms: { MG: [0, 3, 0] } }]);
    expect(said(m, bondsOfEntry(m, m.near, pairs(m, "1.OD2-2.O"))).filter((t) => t.includes("2."))).toEqual(["2.H1 2.O", "2.H1 3.MG", "2.O 3.MG"]);
    const before = entry([{ name: "HOH", seq: 2, het: true, atoms: { O: [0, 1, 0] } }, { name: "ASP", seq: 3, atoms: heap("ASP") }]);
    expect(said(before, bondsOfEntry(before, before.near, pairs(before, "2.O-3.OD2"))).filter((t) => t.includes("2."))).toEqual([]);
  });
  it("are none between atoms of different alternate locations, unless a record links them", () => {
    const m = two({ ...whole("CYS", ["OXT"]), alt: "A" }, { ...whole("CYS", ["OXT"]), alt: "B" });
    const its = (linked: [number, number][] = []) => said(m, bondsOfEntry(m, m.near, linked)).filter((t) => t.includes("1A.") && t.includes("9B."));
    expect(its()).toEqual([]);
    expect(its(pairs(m, "1A.SG-9B.SG"))).toEqual(["1A.SG 9B.SG"]);
    const same = two({ ...whole("CYS", ["OXT"]), alt: "A" }, whole("CYS", ["OXT"]));
    expect(said(same, bondsOfEntry(same, same.near)).filter((t) => t.includes("1A.") && t.includes("9."))).toEqual(["1A.SG 9.SG"]);
  });
});

describe("a residue's hydrogens", () => {
  it("are each on the nearest atom of their residue, and on no other", () => {
    const m = entry([
      { name: "ALA", seq: 1, atoms: { ...back(0), CB: [1.4, -1.5, 0], HA: [1.4, 0.2, 1], HB1: [1.4, -1.4, 1] } },
      { name: "LEU", seq: 9, chain: "B", atoms: { CA: [9, 0, 0], CD1: [1.4, 0.3, 1.5], HD11: [1.4, 0.3, 1.2] } },
    ]);
    expect(said(m, bondsOfEntry(m, m.near)).filter((t) => t.includes(".H"))).toEqual(["1.CA 1.HA", "1.CB 1.HB1", "9.CD1 9.HD11"]);
  });
  it("are each on the atom their names say, where that is near, though the ring is so badly placed that another is nearer", () => {
    const atoms = { ...back(0), CB: [2, -1.4, 0], CG: [1, -1.4, 0.9], CD: [0, -1.2, 0.3], HG3: [0.45, -0.5, 0.75], HG9: [0.45, -0.45, 0.75] } as Record<string, Place>;
    const m = entry([{ name: "PRO", seq: 1, atoms }]);
    // (HG3 is the CG's, its nitrogen nearer; one of no name the kind has, the nearest's)
    const near = pairs(m, "1.N-1.HG3", "1.CG-1.HG3", "1.N-1.HG9", "1.CG-1.HG9");
    for (const listed of [near, [...near].reverse()]) expect(said(m, bondsOfEntry(m, listed)).filter((t) => t.includes(".H"))).toEqual(["1.CG 1.HG3", "1.HG9 1.N"]);
  });
  it("listed after all other atoms, in their residues' names or in one of their own, are each on the nearest atom there is", () => {
    const heavy: Group[] = [{ name: "ALA", seq: 1, atoms: { ...back(0), CB: [1.4, -1.5, 0] } }, { name: "GLY", seq: 2, atoms: back(4.2) }, { name: "HOH", seq: 5, het: true, atoms: { O: [1.4, 0, 2.2] } }];
    const h: Record<string, Place>[] = [{ HA: [1.4, 0, 1.1], HB1: [1.4, -1.5, 1.1] }, { H: [4.2, 1, 0], HA2: [5.6, 0, 1.1] }, { H1: [1.4, 1, 2.2], H2: [1.4, -0.5, 3] }];
    const named = heavy.map((g, k): Group => ({ ...g, atoms: h[k] }));
    for (const last of [named, [named[1], named[2], named[0]], [{ name: "UNL", seq: 1, chain: " ", het: true, atoms: { ...h[0], ...h[1], ...h[2] } } as Group]]) {
      const m = entry([...heavy, ...last]);
      // (no two of these hydrogens are as near each other as a bond is)
      const near = m.near.filter((b) => !b.every((i) => m.atoms[i].el === "H"));
      const its = bondsOfEntry(m, near).filter((b) => b.some((i) => m.atoms[i].el === "H"));
      expect(its.map(([p, q]) => `${m.names[p].slice(0, 2)}${[p, q].map((i) => m.names[i].slice(2)).join(" ")}`).sort()).toEqual(["1.CA HA", "1.CB HB1", "2.CA HA2", "2.N H", "5.O H1", "5.O H2"]);
    }
  });
  it("of a molecule of hydrogen are on each other; of two alternate locations on neither's other", () => {
    const m = entry([{ name: "GLY", seq: 1, atoms: back(0) }, { name: "H2", seq: 2, het: true, atoms: { H1: [20, 0, 0], H2: [20.7, 0, 0] } }]);
    expect(said(m, bondsOfEntry(m, pairs(m, "2.H1-2.H2")))).toContain("2.H1 2.H2");
    const alt = entry([{ name: "SER", seq: 1, alt: "A", atoms: { ...back(0), CB: [1.4, -1.5, 0] } }, { name: "GLY", seq: 2, atoms: back(4.2) }, { name: "SER", seq: 1, alt: "B", atoms: { HA: [1.4, 0, 1] } }]);
    expect(said(alt, bondsOfEntry(alt, pairs(alt, "1A.CA-1B.HA")))).not.toContain("1A.CA 1B.HA");
  });
});

describe("a PDB entry opened", () => {
  const CHAIN = [{ name: "GLY" }, { name: "TRP" }, { name: "GLY", end: true as const }];
  const opened = (text: string) => {
    const m = readStructures("pdb", "x.pdb", text).molecules3d![0];
    const bp = m.biopolymer!;
    const name = (i: number) => `${bp.residues[bp.residueOf[i]].seq}.${bp.names[i]}`;
    return m.bonds.map((b) => [name(b.a1), name(b.a2)].sort().join(" ")).sort();
  };
  /** The entry with a residue's atoms moved along x. */
  const moved = (text: string, of: (line: string) => boolean, by: number) =>
    text.split("\n").map((l) => (l.startsWith("ATOM") && of(l) ? `${l.slice(0, 30)}${(Number(l.slice(30, 38)) + by).toFixed(3).padStart(8)}${l.slice(38)}` : l)).join("\n");
  const serial = (text: string, seq: number, name: string) => Number(text.split("\n").find((l) => /^(ATOM|HETATM)/.test(l) && Number(l.slice(22, 26)) === seq && l.slice(12, 16).trim() === name)!.slice(6, 11));
  const conect = (p: number, q: number) => `CONECT${String(p).padStart(5)}${String(q).padStart(5)}`;

  it("has a side chain on its backbone though it stands too far for their distance: a tryptophan's", () => {
    const text = inventedPdb(CHAIN);
    const at = (seq: number, name: string) => ((l) => [30, 38, 46].map((k) => Number(l.slice(k, k + 8))))(text.split("\n").find((l) => Number(l.slice(22, 26)) === seq && l.slice(12, 16).trim() === name)!);
    const side = (l: string) => l.slice(17, 20) === "TRP" && !["N", "CA", "C", "O"].includes(l.slice(12, 16).trim());
    const by = Math.sign(at(2, "CB")[0] - at(2, "CA")[0]) * 0.5;
    const far = moved(text, side, by);
    const apart = Math.hypot(at(2, "CB")[0] + by - at(2, "CA")[0], at(2, "CB")[1] - at(2, "CA")[1], at(2, "CB")[2] - at(2, "CA")[2]);
    expect(apart).toBeGreaterThan(1.75);
    expect(apart).toBeLessThan(2.5);
    expect(opened(text)).toContain("2.CA 2.CB");
    expect(opened(far)).toEqual(opened(text));
  });
  it("has every bond of a side chain drawn out to near 3 angstroms, and is given its hydrogens; no bond to a residue as near", () => {
    const residues = [{ name: "GLY" }, { name: "LYS" }, { name: "GLU" }, { name: "ARG" }, { name: "GLY", end: true as const }];
    const text = inventedPdb(residues);
    const at = (seq: number, name: string) => ((l) => [30, 38, 46].map((k) => Number(l.slice(k, k + 8))))(text.split("\n").find((l) => l.startsWith("ATOM") && Number(l.slice(22, 26)) === seq && l.slice(12, 16).trim() === name)!);
    /** The atoms of a residue beyond a bond of it, moved along the bond until it is so long. */
    const drawnOut = (t: string, seq: number, from: string, to: string, beyond: string[], long: number) => {
      const [p, q] = [at(seq, from), at(seq, to)];
      const d = Math.hypot(...q.map((v, k) => v - p[k]));
      return t.split("\n").map((l) => {
        if (!l.startsWith("ATOM") || Number(l.slice(22, 26)) !== seq || !beyond.includes(l.slice(12, 16).trim())) return l;
        const xyz = [30, 38, 46].map((k, i) => (Number(l.slice(k, k + 8)) + ((q[i] - p[i]) / d) * (long - d)).toFixed(3).padStart(8));
        return `${l.slice(0, 30)}${xyz.join("")}${l.slice(54)}`;
      }).join("\n");
    };
    let far = drawnOut(text, 2, "CE", "NZ", ["NZ"], 2.7);
    far = drawnOut(far, 3, "CD", "OE2", ["OE2"], 2.85);
    far = drawnOut(far, 4, "NE", "CZ", ["CZ", "NH1", "NH2"], 2.95);
    expect(opened(far)).toEqual(opened(text));
    const m = readStructures("pdb", "x.pdb", far).molecules3d![0];
    const survey = chainsSurvey({ atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! });
    expect([survey.left, survey.given.length]).toEqual([[], 5]);
    expect(opened(drawnOut(text, 2, "CE", "NZ", ["NZ"], 3.05))).not.toContain("2.CE 2.NZ");
    // (another chain's atom 2.7 angstroms from the end of the lysine)
    const nz = at(2, "NZ");
    const near = text.replace("END\n", `${"ATOM   9001  CB  ALA B   1    "}${[nz[0], nz[1], nz[2] + 2.7].map((v) => v.toFixed(3).padStart(8)).join("")}  1.00  0.00           C  \nEND\n`);
    expect(near).not.toBe(text);
    expect(opened(near)).toEqual(opened(text));
  });
  it("has the bonds its CONECT records give, and none beside them between two atoms they speak for", () => {
    const text = inventedPdb(CHAIN);
    const [cb, cg, n] = [serial(text, 2, "CB"), serial(text, 2, "CG"), serial(text, 1, "N")];
    const spoken = opened(text.replace("END\n", `${conect(cb, n)}\n${conect(cg, n)}\nEND\n`));
    expect(spoken).toEqual([...opened(text).filter((t) => t !== "2.CB 2.CG"), "1.N 2.CB", "1.N 2.CG"].sort());
  });
  it("has the bonds its LINK records give between two residues where they are near enough, and none without", () => {
    const linked = inventedPdb([...CHAIN, { name: "ALA", chain: "B", end: true }], { links: [[1, "CH2", 3, "CB"]] });
    expect(opened(linked)).toContain("2.CH2 4.CB");
    expect(opened(linked.replace(/^LINK.*\n/m, ""))).not.toContain("2.CH2 4.CB");
    // (to a symmetry copy: not these two atoms')
    expect(opened(linked.replace(/^(LINK.*)1555$/m, "$12555"))).not.toContain("2.CH2 4.CB");
  });
});
