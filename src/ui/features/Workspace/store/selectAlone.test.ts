import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { chosenPath } from "../utils/molecule3d";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState } from "./types";

// A right-click on a thing not selected selects it alone - whatever was selected let go, of every kind (docs/EDITOR-2D.md, *Selecting*).

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { store, st: () => store.getState() };
}

/** Each kind's selection, as a list of ids: what is selected of it. */
const selected = (s: EditorState) => ({
  atoms: [...s.sel.atoms],
  bonds: [...s.sel.bonds],
  molecules3d: [...s.sel3d],
  sets: [...s.selFlow.sets],
  steps: [...s.selFlow.steps],
  pictures: [...s.selPictures],
  texts: [...s.selTexts],
  captions: [...s.selCaptions],
  pdfs: [...s.selPdfs],
  slides: [...s.selSlides],
  shapes: [...s.selShapes],
  arrows: [...s.selArrows],
  pluses: [...s.selPluses],
  inks: [...s.selInks],
  cycles: [...s.selCycles],
});

describe("a thing selected alone", () => {
  it("lets go of what was selected of every kind, and selects that one only", () => {
    const { store, st } = editor();
    const a = st().addAtom(0, 0, "C");
    const many = new Set([91, 92]);
    const everything = () =>
      store.setState({
        sel: { atoms: new Set([a]), bonds: new Set([99]) },
        sel3d: new Set(many),
        selFlow: { sets: new Set(many), steps: new Set(many) },
        selPictures: new Set(many),
        selTexts: new Set(many),
        selCaptions: new Set(many),
        selPdfs: new Set(many),
        selSlides: new Set(many),
        selShapes: new Set(many),
        selArrows: new Set(many),
        selPluses: new Set(many),
        selInks: new Set(many),
        selCycles: new Set(many),
        chosen3d: { id: 7, atoms: [0, 1], bonds: [] },
      } as Partial<EditorState>);
    const kinds = [
      ["molecule3d", "molecules3d"],
      ["arrow", "arrows"],
      ["plus", "pluses"],
      ["caption", "captions"],
      ["text", "texts"],
      ["ink", "inks"],
      ["cycle", "cycles"],
      ["shape", "shapes"],
      ["picture", "pictures"],
      ["pdf", "pdfs"],
      ["slide", "slides"],
      ["set", "sets"],
      ["step", "steps"],
    ] as const;
    for (const [kind, field] of kinds) {
      everything();
      st().selectAlone(kind, 5);
      const left = selected(st());
      for (const [k, ids] of Object.entries(left)) expect(ids, `${kind}: ${k}`).toEqual(k === field ? [5] : []);
      // (the atoms chosen in molecule 7 let go: 5 is another molecule, or no molecule at all)
      expect(st().chosen3d, kind).toBeNull();
    }
    // (an atom: it alone, as the anchor a Shift-click's path starts from)
    everything();
    st().selectAlone("atom", a);
    const left = selected(st());
    for (const [k, ids] of Object.entries(left)) expect(ids, `atom: ${k}`).toEqual(k === "atoms" ? [a] : []);
    expect(st().selAnchor).toBe(a);
    expect(st().chosen3d).toBeNull();
  });

  it("a molecule in 3D keeps the atoms chosen in it, in their order, for its menu to measure them", () => {
    const { store, st } = editor();
    store.setState({ sel3d: new Set([91]), selArrows: new Set([92]), chosen3d: { id: 5, atoms: [0, 1, 2, 3], bonds: [] } } as Partial<EditorState>);
    st().selectAlone("molecule3d", 5);
    expect(st().chosen3d).toEqual({ id: 5, atoms: [0, 1, 2, 3], bonds: [] });
    const left = selected(st());
    for (const [k, ids] of Object.entries(left)) expect(ids, k).toEqual(k === "molecules3d" ? [5] : []);
    // (bonds chosen stay alike)
    store.setState({ chosen3d: { id: 5, atoms: [], bonds: [1, 2] } } as Partial<EditorState>);
    st().selectAlone("molecule3d", 5);
    expect(st().chosen3d).toEqual({ id: 5, atoms: [], bonds: [1, 2] });
  });

  it("a molecule in 3D lets go of the atoms chosen in another", () => {
    const { store, st } = editor();
    store.setState({ chosen3d: { id: 7, atoms: [0, 1, 2], bonds: [] } } as Partial<EditorState>);
    st().selectAlone("molecule3d", 5);
    expect(st().chosen3d).toBeNull();
    expect([...st().sel3d]).toEqual([5]);
  });

  it("butane in 3D, four atoms clicked in turn, then right-clicked: four still chosen, its torsion angle to measure", () => {
    const doc = createWorkspaceDocument();
    const butane = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "C", x: 1.53, y: 0, z: 0 },
        { el: "C", x: 2.04, y: 1.44, z: 0 },
        { el: "C", x: 3.57, y: 1.44, z: 0.5 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 1 },
        { a1: 2, a2: 3, order: 1 },
      ],
    };
    doc.edit("add", (d) => addMolecule3d(d, { ...butane, at: { x: 0, y: 0 } }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const m = st().molecules3d[0];
    for (const atom of [0, 1, 2, 3]) st().chooseAtom3d(m.id, atom);
    // (choosing does not select it: the right-click selects it alone)
    expect(st().sel3d.has(m.id)).toBe(false);
    st().selectAlone("molecule3d", m.id);
    expect([...st().sel3d]).toEqual([m.id]);
    // (the count the menu goes by: four, a torsion angle)
    const c = st().chosen3d;
    expect(c && c.id === m.id ? chosenPath(m, c)?.length : 0).toBe(4);
    st().measureChosen3d();
    expect(st().molecules3d[0].measures).toEqual([{ id: 1, atoms: [0, 1, 2, 3] }]);
  });
});
