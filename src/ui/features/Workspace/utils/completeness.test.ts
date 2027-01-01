import { parseXYZ } from "../../../../utils/structureParsers";
import { describe, expect, it } from "vitest";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import type { Molecule3D } from "../store/types";
import { withAdded } from "../../../../lib/chem/biopolymer";
import type { Component } from "../../../../lib/chem/ccd";
import { chainHydrogens, chainsSurvey } from "../../../../lib/chem/chainHydrogens";
import { waterHydrogens, watersSurvey } from "../../../../lib/chem/waterHydrogens";
import { inventedChain } from "../../../../testing/inventedChain";
import { bondsByDistance } from "../../../../utils/structureParsers";
import { blockOf, ligandGroups, ligandOf, noHydrogensInFile, ordersUnknown, partOf, withComponents, withHydrogens, withOrders, skeletonsWritten } from "./completeness";

/** Acetic acid's heavy atoms, all bonds single, as a file of coordinates gives them. */
const acetic = (extra: Partial<Molecule3D> = {}): Molecule3D => ({
  id: 1,
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 1.5, y: 0, z: 0 },
    { el: "O", x: 2.2, y: 1.1, z: 0 },
    { el: "O", x: 2.2, y: -1.1, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 1, a2: 3, order: 1 },
  ],
  at: { x: 0, y: 0 },
  bondOrders: "unknown",
  ...extra,
});

/** A chain of three alanines (an alpha carbon each, 3.8 A apart), a two-atom ligand, a water. */
const withLigand = (): Molecule3D => ({
  id: 1,
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 3.8, y: 0, z: 0 },
    { el: "C", x: 7.6, y: 0, z: 0 },
    { el: "C", x: 0, y: 9, z: 0 },
    { el: "O", x: 1.2, y: 9, z: 0 },
    { el: "O", x: 0, y: -9, z: 0 },
  ],
  bonds: [{ a1: 3, a2: 4, order: 1 }],
  at: { x: 0, y: 0 },
  bondOrders: "unknown",
  biopolymer: {
    names: ["CA", "CA", "CA", "C1", "O1", "O"],
    residueOf: [0, 1, 2, 3, 3, 4],
    residues: [
      ...[1, 2, 3].map((seq) => ({ name: "ALA", chain: "A", seq, iCode: "", standard: true })),
      { name: "LIG", chain: "A", seq: 101, iCode: "", standard: false },
      { name: "HOH", chain: "A", seq: 201, iCode: "", standard: false },
    ],
    structure: [null, null, null, null, null],
  },
});

describe("what a molecule's file leaves out", () => {
  it("finds a PDB entry's ligands, apart from its chains and its water - and what an action on it acts on", () => {
    const m = withLigand();
    expect(ligandGroups(m)).toEqual([[3, 4]]);
    expect(partOf(m, 4)).toEqual([3, 4]);
    // (a chain's atom: nothing of Meno's to complete; no atom, the one ligand there is)
    expect(partOf(m, 1)).toBeNull();
    expect(partOf(m, null)).toEqual([3, 4]);
    // (no biopolymer: all of it)
    expect(partOf(acetic(), null)).toEqual([0, 1, 2, 3]);
  });

  it("finds the ligand that holds all of some atoms, and none where one of them is elsewhere", () => {
    const m = withLigand();
    expect(ligandOf(m, [4])).toEqual([3, 4]);
    expect(ligandOf(m, [4, 3])).toEqual([3, 4]);
    // (one in the chain, one of the water, no atom at all: no ligand - though the entry has one only)
    expect(ligandOf(m, [3, 1])).toBeNull();
    expect(ligandOf(m, [3, 5])).toBeNull();
    expect(ligandOf(m, [])).toBeNull();
    // (no PDB entry: none, never the whole molecule)
    expect(ligandOf(acetic(), [0])).toBeNull();
    // (nor a metal's there, alone or with an atom beside it)
    const zinc = { ...acetic(), atoms: [{ el: "Zn", x: 0, y: 0, z: 0 }, ...acetic().atoms.slice(1)] };
    expect([ligandOf(zinc, [0]), ligandOf(zinc, [1, 0])]).toEqual([null, null]);
  });

  describe("a metal's ligand", () => {
    // Two residues' alpha carbons (0, 1); a ligand of N and C with an iron in its residue (2, 3; 4); another of N and C (5, 6); a zinc
    // of a residue of its own (7). Each case says which bonds the metals have.
    const entry = (metals: [number, number][], residueOf = [0, 1, 2, 2, 2, 3, 3, 4]) => ({
      atoms: ["C", "C", "N", "C", "Fe", "N", "C", "Zn"].map((el, i) => ({ el, x: 3.8 * i, y: 0, z: 0 })),
      bonds: ([[2, 3], [5, 6], ...metals] as [number, number][]).map(([a1, a2]) => ({ a1, a2, order: 1 })),
      biopolymer: {
        names: ["CA", "CA", "N1", "C1", "FE", "N1", "C1", "ZN"],
        residueOf,
        residues: [
          { name: "ALA", chain: "A", seq: 1, iCode: "", standard: true },
          { name: "ALA", chain: "A", seq: 2, iCode: "", standard: true },
          { name: "HEM", chain: "A", seq: 101, iCode: "", standard: false },
          { name: "LIG", chain: "A", seq: 102, iCode: "", standard: false },
          { name: "ZN", chain: "A", seq: 103, iCode: "", standard: false },
        ],
        structure: [null, null, null, null, null],
      },
    });

    it("is its residue's, as the ligand's other atoms give it - bonded to it, to a chain and to another ligand too, or to nothing", () => {
      const bonded = entry([[2, 4], [1, 4]]);
      expect(ligandOf(bonded, [4])).toEqual([2, 3, 4]);
      expect(ligandOf(bonded, [2])).toEqual([2, 3, 4]);
      // (no bond to it in the entry: the ligand is without it, from either)
      const apart = entry([]);
      expect(ligandOf(apart, [4])).toEqual([2, 3]);
      expect(ligandOf(apart, [2])).toEqual([2, 3]);
      // (a heme's iron with another small ligand on it: one group, as before)
      const carries = entry([[2, 4], [4, 5]]);
      expect(ligandOf(carries, [4])).toEqual([2, 3, 4, 5, 6]);
      expect(ligandOf(carries, [2])).toEqual([2, 3, 4, 5, 6]);
    });

    it("is the one it is bonded to, where its residue has none", () => {
      const held = entry([[5, 7], [1, 7]]);
      expect(ligandOf(held, [7])).toEqual([5, 6, 7]);
      expect(ligandOf(held, [5])).toEqual([5, 6, 7]);
      // (by two of its atoms: one ligand still)
      expect(ligandOf(entry([[5, 7], [6, 7]]), [7])).toEqual([5, 6, 7]);
    });

    it("is none for a free ion, one a chain alone holds, and one between two ligands", () => {
      expect(ligandOf(entry([]), [7])).toBeNull();
      expect(ligandOf(entry([[1, 7]]), [7])).toBeNull();
      const between = entry([[2, 7], [5, 7]]);
      expect(ligandOf(between, [7])).toBeNull();
      // (what the ligand's own atom gives is as before)
      expect(ligandOf(between, [2])).toEqual([2, 3, 5, 6, 7]);
      // (its residue in two pieces, neither bonded to it: it cannot say which)
      expect(ligandOf(entry([], [0, 1, 2, 2, 2, 2, 2, 4]), [4])).toBeNull();
    });

    it("among several atoms: their ligand where it is the metal's too, else none", () => {
      const m = entry([[5, 7]]);
      expect(ligandOf(m, [4, 2, 3])).toEqual([2, 3]);
      expect(ligandOf(m, [6, 7])).toEqual([5, 6, 7]);
      expect(ligandOf(m, [4, 5])).toBeNull();
      expect(ligandOf(m, [2, 7])).toBeNull();
      expect(ligandOf(m, [4, 1])).toBeNull();
      expect(ligandOf(entry([]), [2, 7])).toBeNull();
    });
  });

  it("says its bond orders are unknown until found or given, and a biopolymer's where its chains are drawn as atoms", () => {
    expect(ordersUnknown(acetic(), false)).toBe(true);
    expect(ordersUnknown(acetic({ bondOrders: "perceived" }), false)).toBe(false);
    expect(ordersUnknown({ ...withLigand(), bondOrders: "assigned" }, false)).toBe(false);
    expect(ordersUnknown({ ...withLigand(), bondOrders: "assigned" }, true)).toBe(true);
    // (a PDB entry: as its ligands' are - none, its chains drawn as ribbons, none unknown)
    expect(ordersUnknown(withLigand(), false)).toBe(true);
    expect(ordersUnknown({ ...withLigand(), unknownOrders: [] }, false)).toBe(false);
    expect(ordersUnknown({ ...withLigand(), bonds: [] }, false)).toBe(false);
  });

  it("says nothing is left out of a file of carbon with no room for hydrogens - C60, carbon dioxide, CCl4, a metal's carbonyls - its orders unknown", () => {
    const of = (atoms: { el: string; x: number; y: number; z: number }[]) => noHydrogensInFile({ atoms, bonds: bondsByDistance(atoms), bondOrders: "unknown" });
    const t = 1.77 / Math.sqrt(3);
    const ring = (el: string, r: number, out: string | null, ro: number) =>
      Array.from({ length: 6 }, (_, k) => {
        const a = (k * Math.PI) / 3;
        return [{ el, x: r * Math.cos(a), y: r * Math.sin(a), z: 0 }, ...(out ? [{ el: out, x: ro * Math.cos(a), y: ro * Math.sin(a), z: 0 }] : [])];
      }).flat();
    // (none wanted: two in a line, four, three in a plane)
    expect(of([{ el: "O", x: -1.16, y: 0, z: 0 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.16, y: 0, z: 0 }])).toBe(false);
    expect(of([{ el: "C", x: 0, y: 0, z: 0 }, ...[[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(([x, y, z]) => ({ el: "Cl", x: x * t, y: y * t, z: z * t }))])).toBe(false);
    expect(of(ring("C", 1.39, "Cl", 1.39 + 1.73))).toBe(false);
    expect(of([{ el: "Fe", x: 0, y: 0, z: 0 }, { el: "C", x: 1.8, y: 0, z: 0 }, { el: "O", x: 2.95, y: 0, z: 0 }, { el: "C", x: -1.8, y: 0, z: 0 }, { el: "O", x: -2.95, y: 0, z: 0 }])).toBe(false);
    // (wanted: an end - carbon monoxide's too, whose heavy atoms are a formyl's: the chemist marks it whole - two bent, three in a pyramid, a C=O's carbon with nothing else, a lone carbon)
    expect(of([{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.13, y: 0, z: 0 }])).toBe(true);
    expect(of([{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 1.54, y: 0, z: 0 }])).toBe(true);
    expect(of(ring("C", 1.39, null, 0))).toBe(true);
    // (chloroform's carbon, its three chlorines in a pyramid about it, wants one; three in a plane, none)
    const tri = (z: number, r: number) => [{ el: "C", x: 0, y: 0, z }, ...[0, 1, 2].map((k) => ({ el: "Cl", x: r * Math.cos((2 * Math.PI * k) / 3), y: r * Math.sin((2 * Math.PI * k) / 3), z: 0 }))];
    expect(of(tri(0.59, 1.669))).toBe(true);
    expect(of(tri(0, 1.73))).toBe(false);
    expect(of([{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.21, y: 0, z: 0 }])).toBe(true);
    expect(of([{ el: "C", x: 0, y: 0, z: 0 }])).toBe(true);
  });

  it("says its file has no hydrogens where it has carbon and none - or, its orders known, an atom takes some", () => {
    expect(noHydrogensInFile(acetic())).toBe(true);
    // carbon dioxide's orders known: no room for any
    const co2 = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "C", x: 1.2, y: 0, z: 0 }, { el: "O", x: 2.4, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 2 }, { a1: 1, a2: 2, order: 2 }] };
    expect(noHydrogensInFile(co2)).toBe(false);
    // acetic acid's orders known, its hydrogens not there
    expect(noHydrogensInFile(acetic({ bondOrders: "assigned", bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 1, a2: 3, order: 1 }] }))).toBe(true);
    expect(noHydrogensInFile({ ...acetic(), atoms: [...acetic().atoms, { el: "H", x: 9, y: 9, z: 9 }] })).toBe(false);
    // (a PDB entry: its chains, drawn as atoms, and each ligand - the ligand's hydrogens added, its chains still have none)
    const entry = withLigand();
    expect(noHydrogensInFile(entry, false)).toBe(true);
    const ligandHs = {
      ...entry,
      atoms: [...entry.atoms, { el: "H", x: -1, y: 9, z: 0 }],
      bonds: [...entry.bonds, { a1: 3, a2: 6, order: 1 }],
      biopolymer: { ...entry.biopolymer!, names: [...entry.biopolymer!.names, "H"], residueOf: [...entry.biopolymer!.residueOf, 3] },
    };
    expect(noHydrogensInFile(ligandHs, true)).toBe(true);
    expect(noHydrogensInFile(ligandHs, false)).toBe(false);
  });

  it("is given the orders and charges the worker answers with, its own bonds otherwise as they were", () => {
    const m = withLigand();
    const block = blockOf(m, [3, 4]);
    expect(block.atoms).toEqual([3, 4]);
    // (the worker's answer: the ligand's two atoms, doubly bonded, the oxygen charged)
    const answer = writeMolfile3d([{ el: "C", x: 0, y: 9, z: 0 }, { el: "O", x: 1.2, y: 9, z: 0, charge: -1 }], [{ a1: 0, a2: 1, order: 2 }]);
    const next = withOrders(m, block.atoms, answer)!;
    expect(next.bonds).toEqual([{ a1: 3, a2: 4, order: 2 }]);
    expect(next.atoms[4].charge).toBe(-1);
    expect(next.atoms[0]).toBe(m.atoms[0]);
    // (an answer of other atoms: none taken)
    expect(withOrders(m, [3, 4, 5], answer)).toBeNull();
  });

  it("gives the worker a part's radicals with its charges", () => {
    const m = withLigand();
    m.atoms[4] = { ...m.atoms[4], radical: "doublet" };
    expect(blockOf(m, [3, 4]).molblock).toContain("M  RAD  1   2   2\n");
  });

  it("takes hydrogens: after its atoms, bonded to theirs, in their residue, of no atom of a drawing", () => {
    const m = { ...withLigand(), drawnFrom: withLigand().atoms.map((_, i) => i) };
    const next = withHydrogens(m, [{ on: 3, x: -1, y: 9, z: 0 }, { on: 3, x: 0, y: 10, z: 0 }]);
    expect(next.atoms.slice(0, 6)).toEqual(m.atoms);
    expect(next.atoms.slice(6)).toEqual([{ el: "H", x: -1, y: 9, z: 0 }, { el: "H", x: 0, y: 10, z: 0 }]);
    expect(next.bonds.slice(m.bonds.length)).toEqual([{ a1: 3, a2: 6, order: 1 }, { a1: 3, a2: 7, order: 1 }]);
    expect(next.biopolymer!.residueOf.slice(6)).toEqual([3, 3]);
    expect(next.biopolymer!.names.slice(6)).toEqual(["H", "H"]);
    expect(next.drawnFrom!.slice(6)).toEqual([null, null]);
    // (of a file with no chain: its residue kept apart, the hydrogens in it too)
    const { biopolymer: fileResidues, ...plain } = m;
    const alone = withHydrogens({ ...plain, fileResidues }, [{ on: 3, x: -1, y: 9, z: 0 }, { on: 3, x: 0, y: 10, z: 0 }]);
    expect([alone.biopolymer, alone.fileResidues!.residueOf, alone.fileResidues!.names.slice(6)]).toEqual([undefined, next.biopolymer!.residueOf, ["H", "H"]]);
  });

  it("is given its residues' orders and charges from the dictionary, where each residue is the component as drawn", () => {
    const m = withLigand();
    const ala: Component = { id: "ALA", atoms: ["N", "CA", "C", "O", "CB"].map((name) => ({ name, element: name[0], charge: 0 })), bonds: [] };
    const lig: Component = { id: "LIG", atoms: [{ name: "C1", element: "C", charge: 0 }, { name: "O1", element: "O", charge: 0 }], bonds: [{ a: "O1", b: "C1", order: 2 }] };
    const all = withComponents(m, new Map([["ALA", ala], ["LIG", lig]]))!;
    expect(all.given).toEqual([0, 1, 2, 3]);
    expect(all.molecule.bonds).toEqual([{ a1: 3, a2: 4, order: 2 }]);
    expect(all.molecule).toMatchObject({ bondOrders: "dictionary", chainOrders: "dictionary" });
    expect(all.molecule.unknownOrders).toBeUndefined();
    // (its chains' orders now known: drawn as atoms, it says nothing of them)
    expect(ordersUnknown(all.molecule, true)).toBe(false);

    // the chains' residues not in the dictionary: its ligand's known, its chains' not
    const ligandOnly = withComponents(m, new Map([["LIG", lig]]))!.molecule;
    expect(ligandOnly.bondOrders).toBe("dictionary");
    expect(ligandOnly.chainOrders).toBeUndefined();
    expect(ordersUnknown(ligandOnly, true)).toBe(true);

    // a component whose atoms are not the residue's: nothing given
    const other = withComponents(m, new Map([["LIG", { ...lig, atoms: [lig.atoms[0], { name: "O1", element: "N", charge: 0 }] }]]))!;
    expect(other.given).toEqual([]);
    expect(other.molecule).toMatchObject({ bondOrders: "unknown", unknownOrders: [3, 4] });
    expect(other.molecule.bonds).toEqual(m.bonds);
    // nor where the residue has a bond the component has not as single, double or triple
    expect(withComponents(m, new Map([["LIG", { ...lig, bonds: [{ a: "C1", b: "O1", order: null }] }]]))!.given).toEqual([]);
    // (no PDB entry: none)
    expect(withComponents(acetic(), new Map())).toBeNull();
  });
});

describe("what is said of skeletons as they are written to a file of coordinates", () => {
  /** An invented entry as Meno opens it, `added` of its waters and its chain given hydrogens. */
  const entry = (chain: boolean, given: number) => {
    const m = { ...inventedChain([{ name: "SER" }, { name: "GLY", end: true }], { waters: [[0, "OG", 2.8], [0, "N", 2.9]], water: true }), id: 1, at: { x: 0, y: 0 } } as Molecule3D;
    const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! };
    const waters = watersSurvey(of).bare.slice(0, given);
    const hydrogens = [...(chain ? chainHydrogens(of, chainsSurvey(of).sites.map((s) => s.start ?? "delta"))!.hydrogens : []), ...waterHydrogens(of, waters)];
    return { ...m, atoms: [...m.atoms, ...hydrogens.map(({ x, y, z }) => ({ el: "H", x, y, z }))], bonds: [...m.bonds, ...hydrogens.map((h, k) => ({ a1: h.on, a2: m.atoms.length + k, order: 1 }))], biopolymer: withAdded(m.biopolymer!, hydrogens) };
  };

  it("says a molecule has none only where it has none; of one that has some, what of it has none", () => {
    expect(skeletonsWritten([entry(false, 0)], false)).toBe("A molecule written has no hydrogens: it is written as it is.");
    expect(skeletonsWritten([entry(true, 0)], false)).toBe("A molecule written has 3 waters without hydrogens: it is written as it is.");
    expect(skeletonsWritten([entry(true, 2)], true)).toBe("A molecule written has 1 water without hydrogens: it is written as a skeleton, so that no reader adds any.");
    expect(skeletonsWritten([entry(false, 2)], false)).toBe("A molecule written has 2 residues and 1 water without hydrogens: it is written as it is.");
    expect(skeletonsWritten([entry(true, 3)], false)).toBeNull();
  });

  it("says how many molecules lack them, of several", () => {
    expect(skeletonsWritten([acetic(), acetic(), entry(true, 3)], false)).toBe("2 molecules written have no hydrogens: they are written as they are.");
    expect(skeletonsWritten([acetic(), entry(true, 0)], true)).toBe("2 molecules written have no hydrogens, or lack some: they are written as skeletons, so that no reader adds any.");
  });

  it("counts a residue that is in no chain once: as a residue where Meno knows its kind, else as a ligand", () => {
    const beside = (name: string) => {
      const m = { ...inventedChain([{ name: "SER" }, { name: "GLY", end: true }, { name: "DA", chain: "B", without: ["P", "OP1", "OP2"] }]), id: 1, at: { x: 0, y: 0 } } as Molecule3D;
      const of = { atoms: m.atoms, bonds: m.bonds, biopolymer: m.biopolymer! };
      const hydrogens = chainHydrogens(of, chainsSurvey(of).sites.map((s) => s.start ?? "delta"))!.hydrogens.filter((h) => of.biopolymer.residues[of.biopolymer.residueOf[h.on]].chain === "A");
      const biopolymer = withAdded({ ...m.biopolymer!, residues: m.biopolymer!.residues.map((r) => (r.chain === "B" ? { ...r, name } : r)) }, hydrogens);
      return { ...m, atoms: [...m.atoms, ...hydrogens.map(({ x, y, z }) => ({ el: "H", x, y, z }))], bonds: [...m.bonds, ...hydrogens.map((h, k) => ({ a1: h.on, a2: m.atoms.length + k, order: 1 }))], biopolymer };
    };
    expect(skeletonsWritten([beside("DA")], false)).toBe("A molecule written has 1 residue without hydrogens: it is written as it is.");
    expect(skeletonsWritten([beside("XAA")], false)).toBe("A molecule written has 1 ligand without hydrogens: it is written as it is.");
  });
});

describe("what a molecule says of its file", () => {
  it("says the distances at a metal that are neither a bond nor none, where its bonds were found from distances", async () => {
    const { notesOf, solidOf } = await import("./molecule3d");
    const { STYLE_3D } = await import("../../../../lib/chem/style3d");
    const said = (atoms: [string, number, number, number][], over: object = {}) => {
      const text = `${atoms.length}\nmade up\n${atoms.map((a) => a.join(" ")).join("\n")}\n`;
      const { atoms: of, bonds } = parseXYZ(text)[0];
      const m = { id: 1, at: { x: 0, y: 0 }, atoms: of, bonds, bondsFrom: "distance" as const, bondOrders: "perceived" as const, wholeWithoutH: true as const, ...over };
      return notesOf(m, solidOf(m, STYLE_3D), "primary");
    };
    const mn = (...axial: number[]): [string, number, number, number][] => [["Mn", 0, 0, 0], ["O", 1.93, 0, 0], ["O", -1.93, 0, 0], ...axial.map((d, k): [string, number, number, number] => ["O", 0, 0, k % 2 ? -d : d])];
    expect(said(mn(2.25, 2.25))).toEqual([]);
    expect(said(mn(2.5, 2.45))).toEqual(["Mn-O at 2.45, 2.50 Å: bonded or not, left open"]);
    // (stated by a drawing or a file, or put right by a SMILES: nothing is open)
    expect(said(mn(2.5, 2.45), { bondOrders: undefined, bondsFrom: undefined })).toEqual([]);
    expect(said(mn(2.5, 2.45), { bondOrders: "assigned" })).toEqual([]);
    const fe: [string, number, number, number][] = [["Fe", 0, 0, 0], ["H", 1.4, 0.625, 0], ["H", 1.4, -0.625, 0]];
    expect(said(fe)).toEqual(["H-H at 1.25 Å: H2 or two hydrides, left open"]);
    // (three said one by one, the rest counted)
    expect(said([["Mn", 0, 0, 0], ...[2.4, 2.5, 2.6, 2.65, 2.7].map((d, k): [string, number, number, number] => ["O", d * Math.cos((2 * Math.PI * k) / 5), d * Math.sin((2 * Math.PI * k) / 5), 0])])).toEqual(["Mn-O at 2.40, 2.50, 2.60 Å and 2 more: bonded or not, left open"]);
  });

  it("says how many frames were left out as it was read, and that atoms stood in one place", async () => {
    const { notesOf, solidOf } = await import("./molecule3d");
    const { STYLE_3D } = await import("../../../../lib/chem/style3d");
    const m = { id: 1, at: { x: 0, y: 0 }, atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], framesLeftOut: 1, together: 1 };
    expect(notesOf(m, solidOf(m, STYLE_3D), "primary")).toEqual(["1 frame left out", "Atoms in one place"]);
    expect(notesOf({ ...m, framesLeftOut: 3, together: undefined }, solidOf(m, STYLE_3D), "primary")).toEqual(["3 frames left out"]);
  });
});
