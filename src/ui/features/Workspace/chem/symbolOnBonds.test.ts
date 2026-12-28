import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { groupSymbols } from "../../../../lib/chem/symbolOnBonds";
import { countedDrawn, writeMolfile, writeRxnfile } from "../../../../lib/chem/molWriter";
import { chemMolblock } from "../../../../lib/roles/molblock";
import { abbreviationFromSelection } from "./abbreviationFromSelection";
import { cipAnswersOf, cipJobsOf } from "./cipMarks";
import { drawingOf } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { identityOfStructure } from "./identityOf";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";
import { reactionForSmiles } from "./reactionFile";
import { buildEditorModelFromRXN } from "../../../../utils/importers";
import { drawnOf } from "../utils/io";
import { elementsOf, mappedSmiles } from "../conversation/mapped";
import { listed } from "../conversation/tools";
import { checked, readOf } from "../workflow/checkStructures";
import { drawnEntries } from "../workflow/entries";
import { structuresAsTable } from "../workflow/structuresTable";
import { positionsOf } from "../workflow/substituents";

// An atom whose symbol is an element's and a group's name - Ar, argon and an aryl group; Y, yttrium and a variable - is read by its bonds
// and its charge, by one rule (lib/chem/symbolOnBonds), wherever a drawing's atoms are read: on a bond as R or X is; alone, the element.

type A = [string, number, number, Partial<Model["atoms"][number]>?];
type B = [number, number, number?, Partial<Model["bonds"][number]>?];
const drawn = (atoms: A[], bonds: B[]): Model =>
  ({
    atoms: atoms.map(([el, x, y, more], i) => ({ id: i + 1, x, y, r: 0.9, el, ...more })),
    bonds: bonds.map(([a, b, order, more], i) => ({ id: i + 1, a, b, order: order ?? 1, ...more })),
  }) as Model;
const at = [0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i * Math.PI) / 3), Math.sin((i * Math.PI) / 3)] as const);
/** Benzene with `el` on it. */
const phenyl = (el: string, more?: A[3], bond?: B[3]) =>
  drawn([...at.map(([x, y]): A => ["C", x, y]), [el, 2, 0, more]], [...at.map((_, i): B => [i + 1, ((i + 1) % 6) + 1, i % 2 ? 1 : 2]), [1, 7, 1, bond]]);
/** Dimethylamine with `el` on its N. */
const amine = (el: string) => drawn([["C", -0.87, 0.5], ["N", 0, 0], ["C", 0, -1], [el, 0.87, 0.5]], [[1, 2], [2, 3], [2, 4]]);
/** Ethanol's CH(OH) with `el` on it, its OH on a wedge. */
const centre = (el: string) => drawn([["C", 0, 0], ["C", -0.87, -0.5], ["O", 0, 1], [el, 0.87, -0.5]], [[1, 2], [1, 3, 1, { stereo: "up", narrow: 1 }], [1, 4]]);
const alone = (el: string, more?: A[3]) => drawn([[el, 0, 0, more]], []);
const chloride = drawn([["Y", 0, 0], ["Cl", 0, 1], ["Cl", 0.87, -0.5], ["Cl", -0.87, -0.5]], [[1, 2], [1, 3], [1, 4]]);
const smiles = (m: Model) => smilesToCopy(m).smiles;
const formula = (m: Model) => {
  const f = formulaOfDrawn(m);
  return f && formulaWritten(f);
};
const label = (m: Model) => [...groupSymbols(m)];
const cip = (m: Model) => cipJobsOf(m, { atoms: [1], bonds: [] }).flatMap((j) => cipAnswersOf(j));

describe("what a symbol stands for", () => {
  it.each(["Ar", "He", "Ne", "Y"])("%s on one bond is a group; alone, the element", (el) => {
    expect(label(phenyl(el))).toEqual([7]);
    expect(label(alone(el))).toEqual([]);
  });
  it("Y with several bonds is yttrium, and Ar with several no argon", () => {
    expect(label(chloride)).toEqual([]);
    expect(label(drawn([["C", -1, 0], ["Ar", 0, 0], ["C", 1, 0]], [[1, 2], [2, 3]]))).toEqual([2]);
  });
  it("with a charge it is the element's ion: Y3+, HeH+", () => {
    expect(label(phenyl("Y", { charge: 1 }))).toEqual([]);
    expect(label(drawn([["He", 0, 0, { charge: 1 }], ["H", 1, 0]], [[1, 2]]))).toEqual([]);
  });
  it("a hydrogen bond is no bond, and a bond lent to Y is a metal's", () => {
    expect(label(phenyl("Ar", undefined, { hydrogen: true }))).toEqual([]);
    expect(label(phenyl("Y", undefined, { hydrogen: true }))).toEqual([]);
    for (const lent of [{ dative: true }, { coordination: true }, { endpoints: [1, 2, 3, 4, 5, 6] }]) expect(label(phenyl("Y", undefined, lent))).toEqual([]);
  });
  it("a group held under the letters, and a list, are read as those", () => {
    expect(label(phenyl("Ar", { abbrev: { atoms: [], bonds: [], attach: [] } } as never))).toEqual([]);
    expect(label(phenyl("Ar", { list: { symbols: ["C", "N"] } } as never))).toEqual([]);
  });
});

describe.each(["Ar", "Y", "He", "Ne"])("%s on a bond is read as X is", (el) => {
  it("Copy as SMILES", () => {
    expect(smiles(phenyl(el))).toBe("C1(=CC=CC=C1)*");
    expect(smiles(amine(el))).toBe("CN(C)*");
    expect(smiles(centre(el))).toBe("[C@H](C)(O)*");
  });
  it("a reaction's SMILES", () => {
    const laid = buildEditorModelFromRXN(writeRxnfile({ reactants: [phenyl("X")], products: [amine("X")], reagents: [] }));
    const page = drawnOf({ model: laid.model, centroid: laid.centroid, arrow: laid.arrow ?? undefined, pluses: laid.pluses });
    const relabelled = { ...page, atoms: page.atoms.map((a) => (a.el === "X" ? { ...a, el } : a)) };
    expect(relabelled.atoms.filter((a) => a.el === el)).toHaveLength(2);
    expect(reactionForSmiles(relabelled)).toEqual(reactionForSmiles(page));
    expect(reactionForSmiles(relabelled)).toEqual({ smiles: expect.stringMatching(/^[^>]*\*[^>]*>>[^>]*\*[^>]*$/) });
  });
  it("no formula", () => {
    expect(formula(phenyl(el))).toBeNull();
    expect(formula(phenyl("X"))).toBeNull();
  });
  it("R and S: not ranked as the element is", () => {
    expect(cip(centre(el))).toEqual([{ why: "unsure" }]);
    expect(cip(centre(el))).toEqual(cip(centre("X")));
  });
  it("a set's columns", () => {
    const row = (l: string) => structuresAsTable(drawnEntries(phenyl(l), [[1, 2, 3, 4, 5, 6, 7]])).rows;
    expect(JSON.stringify(row(el))).toContain("C1(=CC=CC=C1)*");
    expect(row(el)).toEqual(row("X"));
  });
  it("what a plugin is sent", () => {
    expect(chemMolblock(phenyl(el))).toBe(chemMolblock(phenyl("X")));
    expect(chemMolblock(phenyl(el))).toContain("M  V30 7 * ");
  });
  it("a file keeps the label, on a star", () => {
    const lines = writeMolfile(phenyl(el)).split("\n");
    expect(lines).toContain(el);
    expect(lines.some((l) => / \* /.test(l))).toBe(true);
    expect([...countedDrawn(phenyl(el)).unnamed.values()]).toEqual([el]);
  });
  it("Check structures names it as not told", () => {
    expect(checked(readOf(phenyl(el)), new Set())).toEqual({ as: "drawn", untold: [el] });
  });
  it("a conversation's reading", () => {
    expect(mappedSmiles(phenyl(el))).toBe(mappedSmiles(phenyl("X")));
    // (a label to a rewrite, which leaves it as it is)
    expect([...elementsOf(phenyl(el)).groups]).toEqual([7]);
    const page = { model: phenyl(el) };
    const scope = { structure: [1], structureAtoms: new Map([[1, [1, 2, 3, 4, 5, 6, 7]]]), molecule: [], picture: [], text: [], pdf: [], arrow: [], plus: [], caption: [], set: [], step: [], relation: [], orbitals: [], wire: [], group: [] };
    expect(listed(page as never, scope as never)[0].line).toContain("C1(=CC=CC=C1)*");
  });
  it("a label where atoms are asked for", () => {
    expect(positionsOf(phenyl(el), [7]).problems).toEqual([`Position 1 (${el}7) is a label: expand ${el} to choose in it`]);
    const chain = drawn([["C", -1, 0], ["C", 0, 0], [el, 1, 0]], [[1, 2], [2, 3]]);
    expect(abbreviationFromSelection(chain, new Set([2, 3]))).toEqual({ problem: `${el} is a label, not an element: expand it first.` });
  });
});

describe("the element, where it is one", () => {
  it.each([
    ["Ar alone", alone("Ar"), "[Ar]", "Ar"],
    ["Y alone", alone("Y"), "[Y]", "Y"],
    ["Y3+", alone("Y", { charge: 3 }), "[Y+3]", "Y+3"],
    ["YCl3", chloride, "[Y](Cl)(Cl)Cl", "Cl3Y"],
    ["HeH+", drawn([["He", 0, 0, { charge: 1 }], ["H", 1, 0]], [[1, 2]]), "[He+][H]", "HHe+"],
  ] as const)("%s", (_, m, text, sum) => {
    expect(smiles(m)).toBe(text);
    expect(formula(m)).toBe(sum);
  });
  it("ArH typed as one label is a label, of an arene", () => {
    expect(smiles(alone("ArH"))).toBe("*");
    expect(formula(alone("ArH"))).toBeNull();
  });
  it("a file has argon's and yttrium's atoms", () => {
    for (const m of [alone("Ar"), alone("Y"), chloride]) expect([...countedDrawn(m).unnamed]).toEqual([]);
  });
});

describe("identity", () => {
  const text = (m: Model) => identityOfStructure(m).text;
  it("two drawings of one aryl compound are one, and no other element's or label's", () => {
    const turned = drawn([["Ar", 0, 1], ["N", 0, 0], ["C", 0.87, -0.5], ["C", -0.87, -0.5]], [[2, 1], [2, 3], [2, 4]]);
    expect(text(turned)).toBe(text(amine("Ar")));
    for (const other of ["X", "R", "Y", "Cl"]) expect(text(amine(other))).not.toBe(text(amine("Ar")));
  });
  it("is written with the letters drawn, as the keys saved in files have it", () => {
    expect(text(amine("Ar"))).toMatch(/^Ar\|0\|0\|1\|1\|/);
    expect(text(amine("Ar"))).not.toContain("\u2060");
  });
  it("the readers of elements are given a name, no element", () => {
    expect(drawingOf(amine("Ar")).atoms[3].el).not.toBe("Ar");
    expect(drawingOf(alone("Ar")).atoms[0].el).toBe("Ar");
  });
});
