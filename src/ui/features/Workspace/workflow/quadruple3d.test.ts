/**
 * A quadruple bond in a molecule in 3D (lib/chem/perception/graph `isQuadruple`): from the drawing it was made of to its MOL file, a step's
 * entry, an atom map and a saved workspace, and back to a drawing. What makes the 3D structure and what reads it as a formula knows of no
 * such bond and answers a triple one: Meno says which bond it was, as it does of a coordination bond.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { menoFileBytes, readMenoFile } from "../../../../lib/doc/menoFile";
import { writeMolfile, writeMolfile3d } from "../../../../lib/chem/molWriter";
import { isQuadruple } from "../../../../lib/chem/perception/graph";
import { BOND_FIELD } from "../../../../lib/chem/quadrupleSgroup";
import { moleculesAsTable } from "../../../../lib/table";
import { constitutionGroupKey } from "../../../../lib/nodes/constitution";
import type { Conformers } from "../../../../lib/roles/client";
import { keptMap, mappedPairSdf } from "../chem/atomMap";
import { drawnSmiles } from "../chem/drawnSmiles";
import { identityOfDrawn } from "../chem/identityOf";
import { formulaOf, moleculeOf } from "../chem/make3d";
import { blockOf } from "../chem/blocks3d";
import { addMolecule3d, createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model, Molecule3D } from "../store/types";
import { withPartOrders } from "../utils/completeness";
import { processFileContent } from "../utils/io";
import { bondsAt } from "../utils/molecule3d";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { entryOfSet, setEntries, setEntryOfEntry } from "./entries";
import { pluginEntry } from "./programs";

// (Meno's own reading refused, where a test says so: the formula is then the plugin's answer, laid out)
const own = vi.hoisted(() => ({ refused: false }));
vi.mock("../chem/fromSmiles", async (actual) => {
  const all = await actual<typeof import("../chem/fromSmiles")>();
  return { ...all, unplacedLaidOut: (...given: Parameters<typeof all.unplacedLaidOut>) => (own.refused ? Promise.reject(new Error("refused")) : all.unplacedLaidOut(...given)) };
});
afterEach(() => void (own.refused = false));

/** A drawing's molecule in 3D as Meno makes it of the plugin's answer: its atoms in a row, 2.2 A apart, no hydrogen, each bond of the order the answer gives - a triple bond where the drawing has a quadruple one. */
function made(drawing: Model): Molecule3D {
  const block = blockOf(drawing);
  const at = new Map(drawing.atoms.map((a, i) => [a.id, i]));
  const answer = {
    atoms: drawing.atoms.map((a) => ({ el: a.isotope === 2 ? "D" : a.el, charge: a.charge ?? 0 })),
    bonds: drawing.bonds.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order as 1 | 2 | 3 })),
    frames: [drawing.atoms.flatMap((_, i) => [2.2 * i, 0.3 * (i % 2), 0.2 * i])],
    energies: [0],
    field: "UFF",
    cip: { atoms: {}, bonds: {} },
    chosen: { atoms: {}, bonds: {} },
    smiles: "",
  } as unknown as Conformers;
  return { ...moleculeOf(answer, block), id: 1, at: { x: 0, y: 0 } } as Molecule3D;
}
/** `m` with the hydrides its drawing's atoms have as atoms of its own, 1.7 A from their metals, all its atoms there. */
function hydrided(m: Molecule3D, drawing: Model): Molecule3D {
  const at = (i: number) => m.frames?.[0]?.slice(3 * i, 3 * i + 3) ?? [m.atoms[i].x, m.atoms[i].y, m.atoms[i].z];
  const on = drawing.atoms.flatMap((a, i) => (a.valence != null ? [i] : []));
  const places = on.map((i) => [at(i)[0], at(i)[1] + 1.7, at(i)[2]]);
  return {
    ...m,
    wholeWithoutH: true,
    atoms: [...m.atoms, ...places.map(([x, y, z]) => ({ el: "H", x, y, z }))],
    ...(m.frames ? { frames: m.frames.map((f) => [...f, ...places.flat()]) } : {}),
    bonds: [...m.bonds, ...on.map((i, k) => ({ a1: i, a2: m.atoms.length + k, order: 1 }))],
  } as Molecule3D;
}
const FOUR = drawnFromSmiles("Cl[Mo]$[Mo]Cl");
const THREE = drawnFromSmiles("Cl[Mo]#[Mo]Cl");
const fours = (bonds: readonly { order: number; quadruple?: true }[]) => bonds.filter(isQuadruple).length;
/** What reads a molecule in 3D as a formula, asked: its heavy atoms, the hydrogens of H2 and their bonds, a triple bond where it was given a quadruple one, and no word of it. */
const reads = (answer: Model) => {
  const molblock = writeMolfile(answer, { version: "V3000" }).replace(/M {2}V30 BEGIN SGROUP[^]*END SGROUP\n/, "").replace(/(COUNTS \d+ \d+) \d+/, "$1 0");
  return { request: async () => ({ molblock, perceived: false }) } as never;
};

describe("a quadruple bond in a molecule in 3D", () => {
  it("is said of the bond made of it, of order 3; nothing is said of a triple one", () => {
    expect(made(FOUR).bonds).toEqual([{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3, quadruple: true }, { a1: 2, a2: 3, order: 1 }]);
    expect(made(THREE).bonds).toEqual([{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3 }, { a1: 2, a2: 3, order: 1 }]);
  });

  it("is there in the molecule drawn as a formula again: the structure it was made of", async () => {
    // (a hydride too: the valence the answer states of its metal counts the bond three)
    for (const smiles of ["Cl[Mo]$[Mo]Cl", "Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl", "[MoH]$[MoH]", "Cl[Mo]#[Mo]Cl"]) {
      const drawing = drawnFromSmiles(smiles);
      for (const refused of [false, true]) {
        own.refused = refused;
        // (Meno's own reading counts the hydrides that are there in 3D; the plugin's answer states the valence)
        const { model } = await formulaOf(async () => reads(drawing), refused ? made(drawing) : hydrided(made(drawing), drawing), 0);
        expect(fours(model.bonds), smiles).toBe(fours(drawing.bonds));
        // (a hydride that is an atom in 3D is one in Meno's drawing)
        if (refused || !smiles.includes("H")) expect(drawnSmiles(model)).toBe(drawnSmiles(drawing));
        expect(identityOfDrawn(model).text).toBe(identityOfDrawn(drawing).text);
      }
    }
  });

  it.each([
    ["H2 before it, beside a cyanide", "[H][H].N#C[Mo]$[Mo]Cl", ["Mo Mo"]],
    ["H2 after it", "N#C[Mo]$[Mo]Cl.[H][H]", ["Mo Mo"]],
    ["D2 before it", "[2H][2H].N#C[Mo]$[Mo]Cl", ["Mo Mo"]],
    ["two of them, H2 before and between", "[H][H].N#C[Mo]$[Mo]Cl.[H][H].N#C[W]$[W]Cl", ["Mo Mo", "W W"]],
  ])("is on its own two metals in the formula where the answer keeps hydrogens as atoms: %s", async (_, smiles, wanted) => {
    const drawing = drawnFromSmiles(smiles);
    expect(drawing.atoms.some((a) => a.el === "H")).toBe(true);
    for (const refused of [false, true]) {
      own.refused = refused;
      const { model } = await formulaOf(async () => reads(drawing), made(drawing), 0);
      const el = new Map(model.atoms.map((a) => [a.id, a.el]));
      expect(model.bonds.filter(isQuadruple).map((b) => `${el.get(b.a)} ${el.get(b.b)}`)).toEqual(wanted);
      expect(identityOfDrawn(model).text).toBe(identityOfDrawn(drawing).text);
    }
  });

  it("is said of no bond in the formula but one between two metals", async () => {
    const drawing = drawnFromSmiles("CC#CC");
    const m = made(drawing);
    const said = { ...m, bonds: m.bonds.map((x) => (x.order === 3 ? { ...x, quadruple: true as const } : x)), wholeWithoutH: true as const };
    for (const refused of [false, true]) {
      own.refused = refused;
      const { model } = await formulaOf(async () => reads(drawing), said, 0);
      expect(model.bonds.filter((b) => b.order === 3)).toHaveLength(1);
      expect(fours(model.bonds)).toBe(0);
    }
  });

  it("is guessed on no bond of an answer whose atoms are others than the molecule's", async () => {
    own.refused = true;
    for (const other of ["Cl[W]#[Mo]Cl", "Cl[Mo]#[Mo](Cl)Cl"]) {
      const { model } = await formulaOf(async () => reads(drawnFromSmiles(other)), made(FOUR), 0);
      expect(fours(model.bonds)).toBe(0);
    }
  });

  it.each(["V2000", "V3000"] as const)("is written in its MOL file in 3D and read back, in %s; a triple bond's file has no word of it", async (version) => {
    const m = made(FOUR);
    const text = writeMolfile3d(m.atoms, m.bonds, { version });
    expect(text).toContain(version);
    expect(text).toContain(BOND_FIELD);
    if (version === "V3000") expect(text).toContain(`COUNTS ${m.atoms.length} ${m.bonds.length} 1 0`);
    const back = (await processFileContent("a.mol", text)).molecules3d!;
    expect(back).toHaveLength(1);
    expect(back[0].bonds).toEqual(m.bonds);
    expect(writeMolfile3d(made(THREE).atoms, made(THREE).bonds, { version })).not.toMatch(/MENO_BOND|SGROUP|STY/);
  });

  it("is kept by a step's entry and tells its compound from the triple bond's; a program is given a triple bond", () => {
    const [e] = setEntries([made(FOUR)], "molecules");
    const [t] = setEntries([made(THREE)], "molecules");
    const record = entryOfSet(e, "0");
    expect(record.structure.bonds[1]).toEqual({ a1: 1, a2: 2, order: 3, quadruple: true });
    expect(setEntryOfEntry(record, { compound: e.compound, number: e.number }, e)).toEqual(e);
    // (one of another bond is another entry: nothing the entry before carried is of it)
    const carrying = { ...e, energy: -1 };
    expect(setEntryOfEntry(record, { compound: e.compound, number: e.number }, carrying)).toHaveProperty("energy");
    expect(setEntryOfEntry(entryOfSet(t, "0"), { compound: e.compound, number: e.number }, carrying)).not.toHaveProperty("energy");
    expect(constitutionGroupKey(record)).not.toBe(constitutionGroupKey(entryOfSet(t, "0")));
    const { rows } = moleculesAsTable([record, entryOfSet(t, "1")]);
    expect(rows[0][1]).not.toBe(rows[1][1]);
    expect(pluginEntry(e).bonds[1]).toEqual({ a1: 1, a2: 2, order: 3 });
  });

  it("is kept through a workspace saved and opened again, and in the frames whose bonds are found from where the atoms are", () => {
    const doc = addMolecule3d(emptyWorkspaceDocument(), { ...made(FOUR), at: { x: 0, y: 0 } });
    const editor = () => {
      const held = createWorkspaceDocument();
      const store = createEditorStore(held);
      connectStoreToDocument(store, held);
      return { held, store };
    };
    const saving = editor();
    saving.held.edit("as it was", () => doc);
    const file = readMenoFile(menoFileBytes(workspaceText(saving.store.getState()), []));
    const opened = editor();
    opened.store.getState().openWorkspace(readWorkspace(file.workspace)!, true);
    expect(fours(opened.store.getState().molecules3d[0].bonds)).toBe(1);
    const near = made(FOUR);
    const moving = { ...near, bondsFrom: "distance", frames: [near.atoms.flatMap((a) => [a.x, a.y, a.z + 0.01])] } as Molecule3D;
    for (const frame of [0, 1]) expect(fours(bondsAt(moving, frame))).toBe(1);
  });

  it("goes with its order: given another by an estimate, and then a triple one, it is triple", () => {
    const m = made(FOUR);
    const all = m.atoms.map((_, i) => i);
    const charges = all.map(() => 0);
    expect(withPartOrders(m, all, [1, 3, 1], charges).bonds).toEqual(m.bonds);
    const double = withPartOrders(m, all, [1, 2, 1], charges);
    expect(fours(withPartOrders(double, all, [1, 3, 1], charges).bonds)).toBe(0);
  });

  it("is kept in an atom map, and in the pair of records written of it", () => {
    const m = made(FOUR);
    const side = { molecule: { atoms: m.atoms, bonds: m.bonds }, drawnFrom: [...m.drawnFrom!] };
    const one = m.atoms.map((_, i) => i);
    const kept = keptMap(FOUR, { reactant: side.molecule, product: side.molecule, maps: [one], complete: [true] } as never, [side], [side]);
    expect([fours(kept.reactant.bonds), fours(kept.product.bonds)]).toEqual([1, 1]);
    expect(mappedPairSdf(kept, "pair").match(/MENO_BOND/g)).toHaveLength(2);
  });
});
