import { describe, expect, it, vi } from "vitest";
import type { ChainsChange } from "../../../../lib/chem/biopolymer";
import type { Molecule3D } from "../store/types";
import { chainRows, ribbonToColour } from "./chainRows";

/** Residues of an alpha carbon and a side chain's one atom each, 3.8 Å apart, on the chains named; and, where asked for, an ion 3 Å off the first. */
const entry = (chains: string, ion: boolean, more: Partial<Molecule3D> = {}): Molecule3D => {
  const atoms: Molecule3D["atoms"] = [];
  const names: string[] = [];
  const residueOf: number[] = [];
  const residues = [...chains].map((chain, r) => ({ name: r === 1 ? "PHE" : "ALA", chain, seq: 41 + r, iCode: "", standard: true }));
  [...chains].forEach((chain, r) => {
    const y = 40 * (chain.charCodeAt(0) - 65);
    atoms.push({ el: "C", x: 3.8 * r, y, z: 0 }, { el: "C", x: 3.8 * r, y: y + 1.5, z: 0 });
    names.push("CA", "CB");
    residueOf.push(r, r);
  });
  if (ion) {
    atoms.push({ el: "Zn", x: 0, y: 4.5, z: 0 });
    names.push("ZN");
    residueOf.push(residues.length);
    residues.push({ name: "ZN", chain: "A", seq: 101, iCode: "", standard: false });
  }
  return { id: 1, atoms, bonds: [], at: { x: 0, y: 0 }, biopolymer: { names, residueOf, residues, structure: residues.map(() => null) }, ...more };
};
const RIBBONS = (look: string) => look === "primary";
const said = (rows: ReturnType<typeof chainRows>) => rows.map((r) => `${r.name}: ${r.now || "-"} [${r.options.map((o) => (o.on ? `*${o.name}` : o.name)).join(", ")}]`);
const rowsOf = (m: Molecule3D, among?: number[], set: (c: ChainsChange) => void = () => {}) => chainRows(m, RIBBONS, set, among);

describe("the menu's rows of what is seen of an entry's chains", () => {
  it("are, on the molecule, its ribbon and its atoms, as the look it is in has them", () => {
    expect(said(rowsOf(entry("AAABBB", true)))).toEqual(["Ribbon: Shown [*Shown, Hidden]", "Atoms: Near what is bound [*Near what is bound, Shown, Hidden]"]);
    expect(said(rowsOf(entry("AAABBB", true, { look: "secondary" })))).toEqual(["Ribbon: Hidden [Shown, *Hidden]", "Atoms: Shown [Near what is bound, *Shown, Hidden]"]);
    // (nothing bound: nothing to be near)
    expect(said(rowsOf(entry("AAA", false)))).toEqual(["Ribbon: Shown [*Shown, Hidden]", "Atoms: Hidden [Shown, *Hidden]"]);
    // some otherwise than the rest: no choice is on
    expect(said(rowsOf(entry("AAABBB", true, { chainsDrawn: { primary: { chains: [{ chain: "A", ribbon: false }], residues: { shown: [4] } } } })))).toEqual(["Ribbon: - [Shown, Hidden]", "Atoms: - [Near what is bound, Shown, Hidden]"]);
  });

  it("are, on atoms selected, of their residues and - where there are several - their chains, by name", () => {
    const m = entry("AAABBB", true);
    expect(said(rowsOf(m, [3]))).toEqual(["Atoms of PHE 42: Hidden [Shown, *Hidden]", "Atoms of chain A: Near what is bound [*Near what is bound, Shown, Hidden]", "Ribbon of chain A: Shown [*Shown, Hidden]"]);
    expect(rowsOf(m, [3, 2, 7, 8]).map((r) => r.name)).toEqual(["Atoms of 3 residues", "Atoms of 2 chains", "Ribbon of 2 chains"]);
    // (one chain: its own menu has it)
    expect(rowsOf(entry("AAA", false), [0]).map((r) => r.name)).toEqual(["Atoms of ALA 41"]);
  });

  it("are none of a ligand's atoms, nor of a molecule with no chain", () => {
    const m = entry("AAABBB", true);
    expect(rowsOf(m, [12])).toEqual([]);
    expect(rowsOf(m, [])).toEqual([]);
    expect(rowsOf({ ...m, biopolymer: undefined })).toEqual([]);
    // (one residue alone is no chain to draw a ribbon along)
    expect(rowsOf(entry("A", true))).toEqual([]);
  });

  it("have, on atoms selected, the colour of the ribbon of their chains - where one is drawn", () => {
    const m = entry("AAABBB", true);
    const of = (x: Molecule3D, among: number[]) => ribbonToColour(x, RIBBONS, among);
    expect(of(m, [3])).toEqual({ name: "Ribbon colour of chain A…", chains: ["A"] });
    expect(of(m, [3, 7])).toEqual({ name: "Ribbon colour of 2 chains…", chains: ["A", "B"] });
    // (an entry of one chain too: nowhere else is it coloured by itself)
    expect(of(entry("AAA", false), [0])).toEqual({ name: "Ribbon colour of chain A…", chains: ["A"] });
    // none: a ligand's atoms; a look, or a chain, with no ribbon drawn; no chain at all
    expect(of(m, [12])).toBeNull();
    expect(of({ ...m, look: "secondary" }, [3])).toBeNull();
    expect(of({ ...m, chainsDrawn: { primary: { chains: [{ chain: "A", ribbon: false }] } } }, [3])).toBeNull();
    expect(of({ ...m, biopolymer: undefined }, [3])).toBeNull();
  });

  it("each choose what they say", () => {
    const set = vi.fn();
    const m = entry("AAABBB", true);
    for (const row of [...rowsOf(m, undefined, set), ...rowsOf(m, [3], set)]) for (const o of row.options) o.pick();
    expect(set.mock.calls.map(([c]) => c)).toEqual([
      { ribbon: true },
      { ribbon: false },
      { atoms: "near" },
      { atoms: "shown" },
      { atoms: "hidden" },
      { residues: [1], atoms: true },
      { residues: [1], atoms: false },
      { chains: ["A"], atoms: "near" },
      { chains: ["A"], atoms: "shown" },
      { chains: ["A"], atoms: "hidden" },
      { chains: ["A"], ribbon: true },
      { chains: ["A"], ribbon: false },
    ]);
  });
});
