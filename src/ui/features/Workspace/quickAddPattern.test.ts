import { describe, expect, it } from "vitest";
import { asPattern, patternReadings, patternSaid, withPattern } from "./quickAddPattern";
import { enterDoes, fieldReadings, fieldRows, readingSaid } from "./quickAddSmiles";
import { patternPlaces, type PatternFound, type SolidAsked } from "./chem/patternPlaces";
import { patternTyped } from "./utils/patternTyped";
import { wordsTyped } from "./utils/wordsTyped";
import { drawnFromSmiles } from "./utils/smilesDrawn";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { EditorState } from "./store/types";

const read = (text: string) => fieldReadings(text, true);
const none: PatternFound = { drawn: { places: 0, structures: 0, atoms: [], bonds: [], untold: 0 }, solid: { in: [], untold: 0 } };
const three: PatternFound = { ...none, drawn: { places: 3, structures: 2, atoms: [1, 2], bonds: [1], untold: 0 } };
const said = (text: string, found: PatternFound | null) => {
  const r = withPattern(text, read(text), found);
  return { rows: fieldRows(r.readings, false, r.group).offered.map(readingSaid), refused: r.refused?.why ?? null };
};

describe("a pattern typed in the field", () => {
  it("offers what it matches, in places and structures", () => {
    expect(said("[NX3;H1]C=O", three)).toEqual({ rows: ["Select what matches: 3 places in 2 structures"], refused: null });
    const r = withPattern("[NX3;H1]C=O", read("[NX3;H1]C=O"), three);
    expect(enterDoes(fieldRows(r.readings, false, r.group), 0, false, r.group)).toBe("pattern");
  });

  it("comes after the SMILES a text is too, and only where something matches", () => {
    const { rows } = said("CCO", three);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatch(/^SMILES/);
    expect(rows[1]).toBe("Select what matches: 3 places in 2 structures");
    expect(said("CCO", none)).toEqual({ rows: [], refused: null });
  });

  it("says that nothing matches, and nothing while it is looked for", () => {
    expect(said("[NX3;H1]C=O", none)).toEqual({ rows: [], refused: "nothing on the page matches" });
    expect(said("[NX3;H1]C=O", null)).toEqual({ rows: [], refused: null });
    expect(said("[NX3;H1]C=O", { ...none, solid: { in: [], untold: 1 } }).refused).toBe("nothing found, and 1 structure could not be searched to the end");
  });

  it("says why one is not read, in the reader's words", () => {
    expect(said("[NX3;H1", null).refused).toMatch(/^This SMARTS could not be read: /);
  });

  it("takes no name for a pattern", () => {
    for (const name of ["bicyclo[2.2.1]heptane", "benzo[a]pyrene", "dibenzo[b,d]furan", "[1,2,4]triazolo[1,5-a]pyridine", "thieno[3,2-b]thiophene", "Ac", "Ph", "aspirin", "reflux", ""]) expect([name, asPattern(name, read(name))]).toEqual([name, null]);
  });

  it("is what a template or the dictionary names it, where its letters read as a pattern too", () => {
    // (ceric ammonium nitrate, by the dictionary)
    expect(asPattern("CAN", read("CAN"))).toBeNull();
    expect(asPattern("CAN", { readings: [], group: null, refused: null })).toMatchObject({ look: true, alone: true, plain: false });
    expect(asPattern("CAN", { readings: [{ typed: "CAN", as: "template", id: "1", name: "CAN", formula: "" }], group: null, refused: null })).toBeNull();
  });

  it("offers the drawings' places, then the molecules in 3D: one's atoms, or several whole", () => {
    const at = (id: number) => ({ id, places: 2, atoms: [0, 1] });
    expect(patternReadings("C", { ...three, solid: { in: [at(5)], untold: 0 } }).map(patternSaid)).toEqual(["Select what matches: 3 places in 2 structures", "Select what matches: 2 places in 1 molecule in 3D"]);
    const [several] = patternReadings("C", { ...none, solid: { in: [at(5), at(6)], untold: 1 } });
    expect(patternSaid(several)).toBe("Select what holds it in 3D: at least 2 molecules");
    expect(several.pick).toEqual({ of: "molecules3d", ids: [5, 6] });
  });
});

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

describe("what a pattern matches, selected", () => {
  const asked = { x: 0, y: 0, at: { x: 0, y: 0 }, typed: true } as unknown as NonNullable<EditorState["quickAdd"]>;
  it("is offered before the text as words", () => {
    const store = editor();
    const r = withPattern("[NX3;H1]C=O", fieldReadings("[NX3;H1]C=O", true, undefined, undefined, undefined, wordsTyped(store, asked)), three);
    expect(r.readings[0].as).toBe("pattern");
  });

  it("is the page's selection, in the place of what was, and no step to undo", async () => {
    const store = editor();
    store.setState({ model: drawnFromSmiles("CC(=O)OCC"), quickAdd: asked });
    const before = store.getState();
    const typed = patternTyped(store, asked)!;
    const found = await typed.find(" C(=O)O ", new AbortController().signal);
    typed.draw(patternReadings("C(=O)O", found)[0]);
    const st = store.getState();
    expect(st.quickAdd).toBeNull();
    expect(st.model).toBe(before.model);
    expect([...st.sel.atoms].map((id) => st.model.atoms.find((a) => a.id === id)!.el).sort()).toEqual(["C", "O", "O"]);
    expect(st.sel.bonds.size).toBe(2);
    expect(patternTyped(store, { ...asked, wire: {} } as never)).toBeUndefined();
  });
});

it("looks through a page of 200 drawings", () => {
  const model = { atoms: [], bonds: [] } as EditorState["model"];
  for (let n = 0; n < 200; n++) {
    const one = drawnFromSmiles(["CC(=O)Oc1ccccc1C(=O)O", "CN1C=NC2=C1C(=O)N(C)C(=O)N2C", "CC(C)Cc1ccc(cc1)C(C)C(=O)O", "CC(=O)Nc1ccc(O)cc1"][n % 4]);
    const up = (n + 1) * 1000;
    model.atoms.push(...one.atoms.map((a) => ({ ...a, id: a.id + up })));
    model.bonds.push(...one.bonds.map((b) => ({ ...b, id: b.id + up, a: b.a + up, b: b.b + up })));
  }
  const ask = { smarts: "[NX3;H1]C=O", page: 999, model, molecules: [] as SolidAsked[] };
  const found = patternPlaces(ask);
  // (paracetamol's amide, and nothing else there has an N-H beside a carbonyl)
  expect([found.drawn.places, found.drawn.structures]).toEqual([50, 50]);
});
