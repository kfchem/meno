/**
 * A double bond into a label in a MOL file (docs/FILE-IO.md): C=N to NBoc says no E or Z, and the file says none, though the group is
 * written out on one side of it, having to lie somewhere; a group drawn, or held under its label as it was drawn, keeps its side. Read back
 * by Meno, and by a reader of the format of its own here, which knows nothing of Meno. Known answers: the side a hand puts each group on,
 * trans across the bond and cis on one side of it.
 */
import { describe, expect, it, vi } from "vitest";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { contractToAbbreviation, emptyWorkspaceDocument } from "../document";
import type { Atom, Bond, Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { drawnSmiles } from "./drawnSmiles";
import { forFlatReaders } from "./drawing";
import { identityOfDrawn } from "./identityOf";
import { blockOf } from "./blocks3d";

// (each asking for open double bonds noted by how many atoms it is about)
const asked = vi.hoisted((): number[] => []);
vi.mock("../../../../lib/layout/drawn", async (original) => {
  const real = await original<typeof import("../../../../lib/layout/drawn")>();
  return { ...real, openDoubleBonds: (input: Parameters<typeof real.openDoubleBonds>[0]) => (asked.push(input.atoms.length), real.openDoubleBonds(input)) };
});

const atom = (id: number, x: number, y: number, el = "C", more: Partial<Atom> = {}): Atom => ({ id, x, y, r: 0.9, el, ...more });
const bond = (id: number, a: number, b: number, order: Bond["order"] = 1, stereo: Bond["stereo"] = "none"): Bond => ({ id, a, b, order, stereo });
const VERSIONS = ["V2000", "V3000"] as const;
const written = (m: Model, version: (typeof VERSIONS)[number]) => writeMolfile(forFlatReaders(m), { version });
const readBack = (file: string) => drawnSmiles(moleculesToEditorModel(readMoleculesFromText(file, "mol")).model as Model)!;

type Side = "cis" | "trans" | "open";
type Line = { order: number; a: number; b: number; either: boolean };
/** Whether two bonded atoms are joined another way too: their bond in a ring. */
function ringed(all: readonly Line[], a: number, b: number): boolean {
  const seen = new Set([a]);
  for (const at of seen) for (const x of all) if (!(at === a && (x.a === b || x.b === b)) && (x.a === at || x.b === at)) seen.add(x.a === at ? x.b : x.a);
  return seen.has(b);
}
/**
 * The double bonds of a MOL block that a reader of the format could give a side, each as the format's description says ("CTfile Formats",
 * the bond block): the bond's stereo 3 (CFG=2 in V3000), cis or trans either; 0, by the places of the atoms on its two ends - here of the
 * first other atom listed on each. None for a ring's, nor for one with an end that carries no other atom.
 */
function sidesIn(file: string): Side[] {
  const lines = file.split("\n");
  const v3 = lines.some((l) => l.includes("V3000"));
  const rows = (name: string) => lines.slice(lines.findIndex((l) => l.includes(`BEGIN ${name}`)) + 1, lines.findIndex((l) => l.includes(`END ${name}`))).map((l) => l.slice(7).trim().split(/\s+/));
  const [atoms, bonds] = [Number(lines[3].slice(0, 3)), Number(lines[3].slice(3, 6))];
  const at = v3 ? rows("ATOM").map((r) => [Number(r[2]), Number(r[3])]) : lines.slice(4, 4 + atoms).map((l) => [Number(l.slice(0, 10)), Number(l.slice(10, 20))]);
  const all: Line[] = v3
    ? rows("BOND").map((r) => ({ order: Number(r[1]), a: Number(r[2]) - 1, b: Number(r[3]) - 1, either: r.includes("CFG=2") }))
    : lines.slice(4 + atoms, 4 + atoms + bonds).map((l) => ({ order: Number(l.slice(6, 9)), a: Number(l.slice(0, 3)) - 1, b: Number(l.slice(3, 6)) - 1, either: Number(l.slice(9, 12)) === 3 }));
  return all.flatMap((d): Side[] => {
    if (d.order !== 2 || ringed(all, d.a, d.b)) return [];
    if (d.either) return ["open"];
    const other = (end: number, far: number) => all.flatMap((b) => (b.a === end && b.b !== far ? [b.b] : b.b === end && b.a !== far ? [b.a] : []))[0];
    const [p, q] = [other(d.a, d.b), other(d.b, d.a)];
    if (p == null || q == null) return [];
    const [ux, uy] = [at[d.b][0] - at[d.a][0], at[d.b][1] - at[d.a][1]];
    const over = (i: number, from: number) => ux * (at[i][1] - at[from][1]) - uy * (at[i][0] - at[from][0]);
    return [over(p, d.a) * over(q, d.b) > 0 ? "cis" : "trans"];
  });
}

/** Each label, and its group's text on the N of ethanal's imine. */
const GROUPS: [string, string][] = [
  ["NBoc", "C(=O)OC(C)(C)C"],
  ["NTs", "S(=O)(=O)c1ccc(C)cc1"],
  ["NNHTs", "NS(=O)(=O)c1ccc(C)cc1"],
  ["NOMe", "OC"],
  ["NOBn", "OCc1ccccc1"],
];
/** Ethanal's imine with `label` for its N, drawn with its corner up or down. */
const imine = (label: string, up = true): Model => ({ atoms: [atom(1, 0, 0), atom(2, 1.2, up ? 0.7 : -0.7), atom(3, 2.4, 0, label)], bonds: [bond(11, 1, 2), bond(12, 2, 3, 2)] });

describe("a double bond into a label, in a MOL file", () => {
  it.each(GROUPS)("C=%s says no side, whichever way it is drawn, and the file says none", (label, group) => {
    const open = identityOfDrawn(drawnFromSmiles(`CC=N${group}`, "flat", true));
    for (const version of VERSIONS)
      for (const up of [false, true]) {
        const file = written(imine(label, up), version);
        expect(sidesIn(file), `${version} ${up}`).toEqual(["open"]);
        expect(readBack(file), `${version} ${up}`).not.toMatch(/[/\\]/);
        expect(identityOfDrawn(drawnFromSmiles(readBack(file), "flat", true)), `${version} ${up}`).toEqual(open);
      }
  });

  it.each(GROUPS)("C=N with the group of %s drawn, trans or cis, keeps its side, and so held under the label as it was drawn", (label, group) => {
    for (const version of VERSIONS)
      for (const [way, mark] of [["trans", "/"], ["cis", "\\"]] as const) {
        const m = drawnFromSmiles(`C/C=N${mark}${group}`, "flat", true);
        const own = drawnSmiles(m)!;
        expect([sidesIn(written(m, version)), readBack(written(m, version))], `${version} ${way}`).toEqual([[way], own]);
        const held = contractToAbbreviation({ ...emptyWorkspaceDocument(), model: m, nextId: 1000 }, new Set(m.atoms.slice(2).map((a) => a.id)), label).model;
        expect(held.atoms.map((a) => a.el), way).toEqual(["C", "C", label]);
        expect(sidesIn(written(held, version)), `${version} ${way}, held`).toEqual([way]);
        expect(readBack(written(held, version)), `${version} ${way}, held`).toMatch(way === "trans" ? /^C\/C=N\// : /^C\/C=N\\/);
      }
  });

  it("two unlike groups on the carbon the same; a label at each end; and one marked open already stays", () => {
    const one = imine("NBoc");
    const ketimine: Model = { atoms: [...one.atoms, atom(4, 1.2, 2.1), atom(5, 2.4, 2.8)], bonds: [...one.bonds, bond(13, 2, 4), bond(14, 4, 5)] };
    const azo: Model = { atoms: [atom(1, 0, 0, "NBoc"), atom(2, 1.4, 0, "NBoc")], bonds: [bond(11, 1, 2, 2)] };
    const marked: Model = { ...one, bonds: [bond(11, 1, 2), bond(12, 2, 3, 2, "either")] };
    for (const version of VERSIONS) for (const m of [ketimine, azo, marked]) expect(sidesIn(written(m, version)), version).toEqual(["open"]);
  });

  it("another double bond of the label's structure keeps the side it is drawn with", () => {
    // (crotonaldehyde's imine, its C=C trans)
    const enal: Model = {
      atoms: [atom(1, 0, 0), atom(2, 1.2, 0.7), atom(3, 2.4, 0), atom(4, 3.6, 0.7), atom(5, 4.8, 0, "NBoc")],
      bonds: [bond(11, 1, 2), bond(12, 2, 3, 2), bond(13, 3, 4), bond(14, 4, 5, 2)],
    };
    for (const version of VERSIONS) expect(sidesIn(written(enal, version)), version).toEqual(["trans", "open"]);
  });

  it("no mark where the bond has no E and no Z: two groups alike on the carbon, none on it, a sulfur's S=N", () => {
    const one = imine("NBoc");
    const acetone: Model = { atoms: [...one.atoms, atom(4, 1.2, 2.1)], bonds: [...one.bonds, bond(13, 2, 4)] };
    const methanal: Model = { atoms: [atom(2, 1.2, 0.7), atom(3, 2.4, 0, "NBoc")], bonds: [bond(12, 2, 3, 2)] };
    const sulfilimine: Model = { ...acetone, atoms: acetone.atoms.map((a) => (a.id === 2 ? { ...a, el: "S" } : a)) };
    for (const version of VERSIONS) for (const m of [acetone, methanal, sulfilimine]) expect(sidesIn(written(m, version)), version).not.toContain("open");
  });

  it("a label with another bond drawn beside the double one: that bond's place says the side", () => {
    const iminium = (up: boolean): Model => ({
      atoms: [atom(1, 0, 0), atom(2, 1.2, 0.7), atom(3, 2.4, 0, "NMe", { charge: 1 }), up ? atom(4, 3.6, 0.7) : atom(4, 2.4, -1.4), atom(5, up ? 4.8 : 1.2, up ? 0 : -2.1)],
      bonds: [bond(11, 1, 2), bond(12, 2, 3, 2), bond(13, 3, 4), bond(14, 4, 5)],
    });
    // (the ethyl on the N, the first other atom on it in the file: trans to the methyl, then cis)
    for (const version of VERSIONS) expect([iminium(true), iminium(false)].map((m) => sidesIn(written(m, version))), version).toEqual([["trans"], ["cis"]]);
  });

  it("the block 3D is made from says none either", () => {
    expect(sidesIn(blockOf(imine("NBoc")).molblock)).toEqual(["open"]);
  });

  it("one label on a page of forty other structures: its own structure alone is asked, and the file says of each what it says of it alone", () => {
    // (a ketone's acylhydrazone: the two groups on its C have to be compared, which over a whole page of them took seconds)
    const one = drawnFromSmiles("C/C(=N\\NC(=O)c1ccccc1)c1ccccc1", "flat", true);
    const beside = (n: number): Model => {
      const rest = Array.from({ length: n }, (_, k) => ({
        atoms: one.atoms.map((a) => ({ ...a, id: a.id + 1000 * (k + 1), y: a.y + 20 * (k + 1) })),
        bonds: one.bonds.map((b) => ({ ...b, id: b.id + 1000 * (k + 1), a: b.a + 1000 * (k + 1), b: b.b + 1000 * (k + 1) })),
      }));
      const mine = imine("NBoc");
      // (the label's structure among the others, neither first nor last)
      const parts = [...rest.slice(0, n / 2), mine, ...rest.slice(n / 2)];
      return { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) };
    };
    const alone = sidesIn(written(one, "V3000"));
    for (const version of VERSIONS) {
      asked.length = 0;
      const page = written(beside(40), version);
      // (ethanal's two carbons, the N and Boc's seven atoms: as many as for the label by itself)
      expect(asked, version).toEqual([10]);
      const said = sidesIn(page);
      expect(said.filter((s) => s === "open"), version).toHaveLength(1);
      expect(said.filter((s) => s !== "open"), version).toEqual(Array.from({ length: 40 }, () => alone).flat());
    }
  });
});
