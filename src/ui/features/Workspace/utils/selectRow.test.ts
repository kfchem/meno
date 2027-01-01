import { describe, expect, it, vi } from "vitest";
import { mixedEntry } from "../../../../test/mixedEntry";
import type { Molecule3D } from "../store/types";
import { placesOf } from "./edit3d";
import { selectRow } from "./selectRow";

const m = mixedEntry();
/** An atom of the entry, by its residue - "HIS 57 A" - and its name. */
const at = (of: string, name: string, e: Molecule3D = m) => {
  const bp = e.biopolymer!;
  return bp.names.findIndex((n, i) => n === name && `${bp.residues[bp.residueOf[i]].name} ${bp.residues[bp.residueOf[i]].seq}${bp.residues[bp.residueOf[i]].iCode} ${bp.residues[bp.residueOf[i]].chain}` === of);
};
const row = (from: number[], selected = from, set: (atoms: number[]) => void = () => {}, e: Molecule3D = m, frame = 0) => selectRow(e, from, selected, placesOf(e, frame), set);
/** Each choice, with how many atoms it selects. */
const counted = (from: number[], e: Molecule3D = m) => {
  const out: Record<string, number> = {};
  for (const o of row(from, from, () => {}, e)!.options) {
    selectRow(e, from, from, placesOf(e, 0), (atoms) => (out[o.name] = atoms.length))!.options.find((x) => x.name === o.name)!.pick();
  }
  return out;
};

describe("the Select row of an entry's atoms", () => {
  it("is their residue, what is near it, and all the file gives its chain", () => {
    // (chain A: five residues of three atoms, its ligand's two, its zinc and its two waters)
    expect(counted([at("HIS 57 A", "CB")])).toEqual({ "HIS 57": 3, "Near HIS 57": 3, "Chain A": 20 });
    expect(counted([at("TYR 100A A", "N")])).toEqual({ "TYR 100A": 3, "Near TYR 100A": 6, "Chain A": 20 });
    expect(counted([at("DA 1 B", "P")])).toEqual({ "DA 1": 2, "Chain B": 4 });
  });

  it("is a ligand, and the residues near it - water and the other ligand of its name left out - and an ion's", () => {
    expect(counted([at("STI 201 A", "C1")])).toEqual({ "STI 201": 2, "Near STI 201": 3, "Chain A": 20 });
    expect(counted([at("ZN 202 A", "ZN")])).toEqual({ "ZN 202": 1, "Near ZN 202": 3, "Chain A": 20 });
  });

  it("is, on water, all the water - no chain", () => {
    expect(counted([at("HOH 301 A", "O")])).toEqual({ "HOH 301": 1, "Near HOH 301": 8, "All water": 3 });
  });

  it("is, of atoms of several, their residues and their chains together", () => {
    expect(counted([at("HIS 57 A", "CB"), at("GLY 58 A", "CA")])).toMatchObject({ "2 residues": 6, "Near these residues": 5, "Chain A": 20 });
    expect(counted([at("HIS 57 A", "CB"), at("LEU 57 H", "CB")])).toMatchObject({ "2 residues": 6, "2 chains": 32 });
  });

  it("has the whole of a ligand of several residues bonded together", () => {
    const joined: Molecule3D = { ...m, bonds: [...m.bonds, { a1: at("STI 201 A", "C2"), a2: at("STI 201 H", "C1"), order: 1 }] };
    expect(counted([at("STI 201 A", "C1")], joined)).toMatchObject({ "STI 201": 2, "Whole ligand": 4 });
    expect(Object.keys(counted([at("STI 201 A", "C1"), at("STI 201 H", "C1")], joined))).not.toContain("Whole ligand");
  });

  it("goes on from the atoms its menu opened on, the choice selected now the one on", () => {
    const set = vi.fn();
    const atom = at("HIS 57 A", "CB");
    row([atom], [atom], set)!.options[0].pick();
    const residue = set.mock.calls[0][0] as number[];
    const now = row([atom], residue)!;
    expect(now.now).toBe("HIS 57");
    expect(now.options.map((o) => [o.name, o.on])).toEqual([["HIS 57", true], ["Near HIS 57", false], ["Chain A", false]]);
    expect(row([atom])!.now).toBe("");
    // (opened again on a chain selected whole: the chain once, on, and what is near it)
    const chain = m.atoms.flatMap((_, i) => (m.biopolymer!.residues[m.biopolymer!.residueOf[i]].chain === "A" ? [i] : []));
    expect(row(chain)!.options.map((o) => [o.name, o.on])).toEqual([["Chain A", true]]);
  });

  it("goes by the frame shown", () => {
    const two = mixedEntry({}, 2);
    expect(two.frames).toHaveLength(1);
    const lift = { ...two, frames: [two.frames![0].map((v, k) => (Math.floor(k / 3) === at("ZN 202 A", "ZN") && k % 3 === 2 ? v + 50 : v))] };
    const zinc = [at("ZN 202 A", "ZN")];
    expect(row(zinc, zinc, () => {}, lift)!.options.map((o) => o.name)).toEqual(["ZN 202", "Near ZN 202", "Chain A"]);
    expect(row(zinc, zinc, () => {}, lift, 1)!.options.map((o) => o.name)).toEqual(["ZN 202", "Chain A"]);
  });

  it("is none for a molecule that is no entry, nor for no atoms; and never offers the whole entry", () => {
    const { biopolymer: _none, ...plain } = m;
    expect(row([0], [0], () => {}, plain as Molecule3D)).toBeNull();
    expect(row([])).toBeNull();
    const letters = m.biopolymer!.residues.map((r) => ({ ...r, chain: "A" }));
    expect(row([0], [0], () => {}, { ...m, biopolymer: { ...m.biopolymer!, residues: letters } })!.options.map((o) => o.name)).toEqual(["HIS 57", "Near HIS 57"]);
  });
});
