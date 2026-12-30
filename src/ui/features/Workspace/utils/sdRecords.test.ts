/**
 * The records of an SD file of what is drawn, a set selected with Select all on the page and exported on Export's own path: one for each
 * structure the set holds, whether or not a step has given it a record, a salt one; and how many the card says there will be. The
 * compounds and their counts of atoms are stated by hand.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { readStructures } from "../../../../lib/io/structures";
import { appendModel, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { exportedDrawn } from "../fileActions";
import { structureFileText } from "../exportMade";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, DrawnRecord, Model } from "../store/types";
import { drawnHash, drawnIn, structureMember } from "../workflow/entries";
import { numberedRecord } from "../workflow/entriesMade";
import { addSet } from "../workflow/model";
import { partTaken } from "./partTaken";
import { recordTitles, sdRecordsSaid } from "./sdRecords";
import { drawnFromSmiles } from "./smilesDrawn";

/** TEMPO, benzyl alcohol, choline chloride, sodium acetate and potassium carbonate: how many atoms of each are drawn. */
const FIVE: [string, number][] = [
  ["CC1(C)CCCC(C)(C)N1[O]", 11],
  ["OCc1ccccc1", 8],
  ["C[N+](C)(C)CCO.[Cl-]", 8],
  ["CC(=O)[O-].[Na+]", 5],
  ["[K+].[K+].[O-]C(=O)[O-]", 6],
];
const SIZES = FIVE.map(([, n]) => n);

/** `smiles` put down `down` bonds under the page's middle. */
function put(doc: WorkspaceDocument, smiles: string, down: number): WorkspaceDocument {
  const m = drawnFromSmiles(smiles);
  const middle = (of: number[]) => (Math.min(...of) + Math.max(...of)) / 2;
  const [cx, cy] = [middle(m.atoms.map((a) => a.x)), middle(m.atoms.map((a) => a.y))];
  return appendModel(doc, { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x - cx, y: a.y - cy - down * L })) });
}

/** A page of `sets`, a frame round each, one under another, and `loose` below them in none. */
function page(sets: readonly (readonly string[])[], loose: readonly string[] = []) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  let down = 0;
  for (const of of sets) {
    const top = down;
    for (const s of of) doc.edit("draw", (d) => put(d, s, (down += 6)));
    doc.edit("set", (d) => addSet(d, { x0: -60, x1: 60, y0: -(down + 3) * L, y1: -(top + 3) * L }));
  }
  down += 20;
  for (const s of loose) doc.edit("draw", (d) => put(d, s, (down += 6)));
  const chosen = () => {
    store.getState().selectAll();
    return partTaken(store.getState())!.part;
  };
  const written = (part: Drawn = chosen()) => structureFileText(exportedDrawn(store.getState(), part), "/x/five.sdf");
  const said = (part: Drawn = chosen()) => sdRecordsSaid(part, () => exportedDrawn(store.getState(), part), false);
  return { doc, store, chosen, written, said };
}

/** Each record of an SD file's text as Meno opens it: how many atoms, and what compound it is. */
function opened(text: string): { atoms: number; is: string }[] {
  const { model, records } = readStructures("sdf", "five.sdf", text);
  const drawn = model as Model;
  return (records ?? [{ atoms: drawn.atoms.map((a) => a.id) }]).map((r) => ({ atoms: r.atoms.length, is: drawnHash(drawn, r.atoms)! }));
}
const compound = (smiles: string) => {
  const m = drawnFromSmiles(smiles);
  return drawnHash(m, m.atoms.map((a) => a.id))!;
};
const sizes = (text: string) => opened(text).map((r) => r.atoms);

describe("an SD file of a chemist's set", () => {
  it("has a record for each of its structures, a salt's ions one - opened again, the same five compounds", () => {
    const { written } = page([FIVE.map(([s]) => s)]);
    const text = written();
    expect(sizes(text)).toEqual(SIZES);
    expect(opened(text).map((r) => r.is)).toEqual(FIVE.map(([s]) => compound(s)));
    expect(text.split("$$$$\n").slice(0, -1).map((r) => r.split("\n")[0])).toEqual(["five 1", "five 2", "five 3", "five 4", "five 5"]);
  });

  it("has them, nothing selected and all of the canvas written, and of a set made before sets named their members", () => {
    const { store, doc } = page([FIVE.map(([s]) => s)]);
    expect(sizes(structureFileText(exportedDrawn(store.getState()), "/x/five.sdf"))).toEqual(SIZES);
    const old = { ...store.getState(), sets: doc.getState().sets!.map(({ members: _m, ...b }) => b) };
    expect(sizes(structureFileText(exportedDrawn(old), "/x/five.sdf"))).toEqual(SIZES);
  });

  it("has what a step said of those it gave a record, and nothing beside the others", () => {
    const { store, doc, written } = page([["CCO", "CCN"]]);
    const [first, second] = drawnIn(store.getState().model).map((s) => s.ids);
    doc.edit("record", (d) => ({ ...d, sets: d.sets!.map((b) => ({ ...b, members: [structureMember(first), structureMember(second, numberedRecord(7, "R1 = NH2"))] })) }));
    const records = written().split("$$$$\n").slice(0, -1);
    expect(records.map((r) => r.split("\n")[0])).toEqual(["five 1", "five 7"]);
    expect(records.map((r) => r.split("M  END\n")[1])).toEqual(["", "> <State>\nfinished\n\n> <number>\n7\n\n> <made.how>\nR1 = NH2\n\n"]);
  });

  it("is one record of what lies in no set, beside the sets' own", () => {
    const { written } = page([["CCO", "CC(=O)[O-].[Na+]"], ["c1ccccc1"]], ["CCN", "CCCl"]);
    // (the loose ones together, first; then each set's)
    expect(sizes(written())).toEqual([6, 3, 5, 6]);
    expect(sizes(page([], ["CCO", "CCN", "CCCl"]).written())).toEqual([9]);
  });
});

describe("the names of an SD file's records", () => {
  /** Each record's title line. */
  const titled = (text: string) => text.split("$$$$\n").slice(0, -1).map((r) => r.split("\n")[0]);

  it("are one count, first to last, over what lies in no set, the sets and molecules in 3D - and a file of one record has the file's name alone", () => {
    const { written, chosen } = page([["CCO", "CC(=O)[O-].[Na+]"], ["c1ccccc1"]], ["CCN"]);
    expect(titled(written())).toEqual(["five 1", "five 2", "five 3", "five 4"]);
    const solid = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], at: { x: 0, y: 0 } };
    const more = { ...chosen(), molecules3d: [{ ...solid, title: "water" }, solid] } as unknown as Drawn;
    expect(titled(written(more))).toEqual(["five 1", "five 2", "five 3", "five 4", "water", "five 6"]);
    expect(titled(page([["CCO"]]).written())).toEqual(["five"]);
    expect(titled(page([], ["CCO", "CCN"]).written())).toEqual(["five"]);
  });

  it("are the names a list pasted gave its structures, whatever a step numbered them; one without a name goes by the count, one edited since too - and the stack opened from it reads them", () => {
    const { store, doc, written } = page([["CCO", "CCN", "CCCl", "CCC"]]);
    const drawn = drawnIn(store.getState().model).map((s) => s.ids);
    const named = (ids: number[], name: string) => ({ of: drawnHash(store.getState().model, ids)!, properties: { name: { value: name, unit: "none", status: "computed" } } }) satisfies DrawnRecord;
    const [ethanol, amine, chloride, propane] = drawn;
    const numbered = numberedRecord(7, "R1 = Cl");
    const members = [structureMember(ethanol, named(ethanol, "ethanol")), structureMember(amine), structureMember(chloride, { ...numbered, properties: { ...numbered.properties, ...named(chloride, "ethyl chloride").properties } }), structureMember(propane, named(propane, "propane"))];
    doc.edit("record", (d) => ({ ...d, sets: d.sets!.map((b) => ({ ...b, members })) }));
    expect(titled(written())).toEqual(["ethanol", "five 2", "ethyl chloride", "propane"]);
    const { records } = readStructures("sdf", "five.sdf", written());
    expect(records!.map((r) => r.title)).toEqual(["ethanol", "five 2", "ethyl chloride", "propane"]);
    store.getState().stepCharge(propane[0], -1);
    expect(titled(written())).toEqual(["ethanol", "five 2", "ethyl chloride", "five 4"]);
  });

  it("are a record's own where it has one, and never the same twice: a place that is another's number goes by the file's name, then on from the last", () => {
    expect(recordTitles("a", [undefined, "b", undefined])).toEqual(["a 1", "b", "a 3"]);
    expect(recordTitles("a", [undefined, undefined, "a 1", "a 2"])).toEqual(["a", "a 5", "a 1", "a 2"]);
    expect([recordTitles("a", [undefined]), recordTitles("a", ["b"])]).toEqual([["a"], ["b"]]);
  });
});

describe("how many records the SD file will have, on Export's card", () => {
  it("is said of a set, and of loose structures that are one record together: as many as the file has", () => {
    const five = page([FIVE.map(([s]) => s)]);
    expect(five.said()).toEqual(["5 records in the SD file."]);
    const mixed = page([["CCO", "CC(=O)[O-].[Na+]"]], ["CCN", "[K+].[Cl-]"]);
    expect(mixed.said()).toEqual(["3 records in the SD file, the 2 structures in no set together in one. In a set, each has a record of its own."]);
    expect(sizes(mixed.written())).toHaveLength(3);
    expect(page([], ["CCO", "CCN", "CCCl"]).said()).toEqual(["1 record in the SD file, the 3 structures together in it. In a set, each has a record of its own."]);
  });

  it("is nothing of one structure, a salt too", () => {
    expect([page([["CCO"]]).said(), page([], ["CCO"]).said(), page([], ["CC(=O)[O-].[Na+]"]).said()]).toEqual([[], [], []]);
  });

  it("counts those a set holds off the page, each molecule in 3D, and each of its frames where every one is written", () => {
    const ethanol = drawnFromSmiles("CCO");
    const held = { ...ethanol, flow: { sets: [{ id: 1, x0: 0, y0: 0, x1: 9, y1: 9, carried: [{ structure: ethanol.atoms.map((a) => a.id), record: {} }] }], steps: [], wires: [] }, held: { 1: [drawnFromSmiles("CCN"), drawnFromSmiles("CCCl")] } } as unknown as Drawn;
    expect(sdRecordsSaid(held, () => held, false)).toEqual(["3 records in the SD file, 2 of structures held off the page."]);
    expect(sizes(structureFileText(held, "/x/held.sdf"))).toHaveLength(3);
    // (its second frame has a place for every atom, its third has not)
    const film = { atoms: [], bonds: [], molecules3d: [{ atoms: [{ el: "He", x: 0, y: 0, z: 0 }], bonds: [], frames: [[0, 0, 1], [0]] }] } as unknown as Drawn;
    expect([sdRecordsSaid(film, () => film, false), sdRecordsSaid(film, () => film, true)]).toEqual([[], ["2 records in the SD file."]]);
    expect([structureFileText(film, "/x/f.sdf"), structureFileText(film, "/x/f.sdf", { frames: "all" })].map((t) => t.split("$$$$\n").length - 1)).toEqual([1, 2]);
  });
});
