// Labels regular or bold (docs/EDITOR-2D.md, *Label weight*): what the menu says of them, set as one step, kept through a copy, a save and
// its opening, a turn, a move and Clean-up - and read as no chemistry.
import { describe, expect, it } from "vitest";
import { BOLD_GROWS } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { drawnSmiles } from "../chem/drawnSmiles";
import { cleanUp } from "../chem/cleanUp";
import { BOLD } from "../components/textBatch";
import { contractToAbbreviation, createWorkspaceDocument, setLabelWeight, writtenAsLabels } from "../document";
import { drawingSvg } from "../fileActions";
import { editorLayoutOptions, layoutAtomOf } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { clipItems, readDrawn, readRecord } from "./copyPaste";
import { registerGlyphs, registerWeights } from "../../../../lib/chem/labelFonts";
import { labelWeightOf } from "./labelWeight";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const L = 1.5;
const atom = (id: number, el: string, x: number, y: number, more: Partial<Model["atoms"][number]> = {}) => ({ id, el, x, y, r: 0.9, ...more }) as Model["atoms"][number];
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}) => ({ id, a, b, order: 1, ...more }) as Bond;

/** 1-Chloroethanol: the stereocentre 2 with its methyl (1), OH (3) and Cl (4) - the bond to the OH (102) as `oh` has it. */
const chloroethanol = (oh: Partial<Bond> = {}): Model => ({
  atoms: [atom(1, "C", -L * 0.866, -L / 2), atom(2, "C", 0, 0), atom(3, "O", 0, L), atom(4, "Cl", L * 0.866, -L / 2)],
  bonds: [bond(101, 1, 2), bond(102, 2, 3, oh), bond(103, 2, 4)],
});

function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}
/** `label` typed over atom `id`, and kept. */
const type = (store: ReturnType<typeof canvas>["store"], id: number, label: string) => {
  store.getState().beginLabelEdit(id, "");
  store.getState().setLabelEditValue(label);
  store.getState().commitLabelEdit(label);
};
const bolds = (m: Pick<Model, "atoms">) => m.atoms.map((a) => a.weight);

/** Which of the two it is, without what they are called. */
const only = (of: ReturnType<typeof labelWeightOf>) => of && { bold: of.bold };

describe("what a menu's Label weight says", () => {
  const said = (m: Model, ids: number[]) => only(labelWeightOf(m, new Set(ids), opts));

  it("of an atom with a label, bold or not; of a corner's carbon, or of no atom, nothing", () => {
    const m = chloroethanol();
    expect(said(m, [3])).toEqual({ bold: false });
    expect(said({ ...m, atoms: m.atoms.map((a) => (a.id === 3 ? { ...a, weight: "bold" as const } : a)) }, [3])).toEqual({ bold: true });
    expect(said(m, [2])).toBeNull();
    expect(said(m, [])).toBeNull();
    // (an atom on its own shows its label: CH4)
    expect(said({ atoms: [atom(1, "C", 0, 0)], bonds: [] }, [1])).toEqual({ bold: false });
  });

  it("of a part: all bold, none, or some of each - the corners without a label counting for nothing", () => {
    const { store } = canvas(chloroethanol());
    const now = () => said(store.getState().model, [1, 2, 3, 4]);
    expect(now()).toEqual({ bold: false });
    store.getState().setLabelWeight([3, 4], "bold");
    expect(now()).toEqual({ bold: true });
    store.getState().setLabelWeight([4], null);
    expect(now()).toEqual({ bold: null });
  });
});

describe("a label set bold", () => {
  it("is one step, nothing else touched; undone, as it was; done again; regular leaves no mark of it; what it is already is no step", () => {
    const { doc, store } = canvas(chloroethanol());
    const before = store.getState().model;
    store.getState().setLabelWeight([3, 4], "bold");
    const now = store.getState().model;
    expect(bolds(now)).toEqual([undefined, undefined, "bold", "bold"]);
    expect(now.bonds).toEqual(before.bonds);
    expect(now.atoms.map(({ weight: _w, ...a }) => a)).toEqual(before.atoms);
    expect(doc.history().undoLabel).toBe("label weight");
    store.getState().setLabelWeight([3], "bold");
    expect(doc.history().undoDepth).toBe(1);
    doc.undo();
    expect(store.getState().model).toEqual(before);
    doc.redo();
    expect(store.getState().model).toEqual(now);
    store.getState().setLabelWeight([3, 4], null);
    expect(store.getState().model).toEqual(before);
    for (const a of store.getState().model.atoms) expect(a).not.toHaveProperty("weight");
  });

  it("is kept through a copy, and a save and its opening; a drawing saved without one opens without; anything else there is left out", () => {
    const { store } = canvas(chloroethanol());
    store.getState().setLabelWeight([3], "bold");
    const m = store.getState().model;
    for (const read of [readRecord(clipItems(m)[0].text!)!, readDrawn(JSON.parse(JSON.stringify(m)))!]) expect(bolds(read)).toEqual([undefined, undefined, "bold", undefined]);
    for (const a of readDrawn(JSON.parse(JSON.stringify(chloroethanol())))!.atoms) expect(a).not.toHaveProperty("weight");
    for (const weight of [0, 700, null, "", "Bold", "thick", true, ["bold"]]) {
      const odd = readDrawn({ atoms: m.atoms.map((a) => ({ ...a, weight })), bonds: m.bonds })!;
      expect(odd.atoms).toHaveLength(4);
      for (const a of odd.atoms) expect(a).not.toHaveProperty("weight");
    }
  });

  it("stays through a move, a turn, a turning over, a charge given and a label typed over it - the letters bold as they are typed", () => {
    const { store } = canvas(chloroethanol());
    const st = store.getState;
    st().setLabelWeight([3], "bold");
    const all = new Set([1, 2, 3, 4]);
    const kept = () => expect(bolds(st().model)).toEqual([undefined, undefined, "bold", undefined]);
    const was = st().model.atoms[2];
    st().moveDrawn(all, { x: 2, y: 1 });
    kept();
    expect(st().model.atoms[2].x).toBeCloseTo(was.x + 2, 9);
    st().turnDrawn(all, 90);
    st().turnOver(all, "vertical");
    st().stepCharge(3, 1);
    expect(st().model.atoms[2].charge).toBe(1);
    kept();
    type(store, 3, "NH2");
    expect(st().model.atoms[2].el).toBe("N");
    kept();
    // (a name typed over it too)
    type(store, 3, "OMe");
    expect(st().model.atoms[2].el).toBe("OMe");
    kept();
    st().setSel({ atoms: all, bonds: new Set([101, 102, 103]) });
    expect(only(labelWeightOf(st().model, st().sel.atoms, opts))).toEqual({ bold: null });
  });

  it("stays where a label is drawn out as its group, and the group is written as a label again", () => {
    const { doc, store } = canvas(chloroethanol());
    const st = store.getState;
    type(store, 3, "OMe");
    st().setLabelWeight([3], "bold");
    const before = new Set(st().model.atoms.map((a) => a.id));
    st().expandAbbreviation(3);
    const drawn = st().model.atoms.filter((a) => a.id === 3 || !before.has(a.id));
    expect(drawn.map((a) => a.el).sort()).toEqual(["C", "O"]);
    expect(drawn.map((a) => a.weight)).toEqual(["bold", "bold"]);
    // (written as one by hand, and as Clean-up writes a group)
    const ids = drawn.map((a) => a.id);
    for (const written of [contractToAbbreviation(doc.getState(), new Set(ids), "OMe"), writtenAsLabels(doc.getState(), [{ atoms: ids, at: 3, label: "OMe" }])]) {
      expect(written.model.atoms.map((a) => [a.el, a.weight])).toEqual([["C", undefined], ["C", undefined], ["OMe", "bold"], ["Cl", undefined]]);
    }
  });

  it("Clean-up keeps it, and draws the structure where it draws it without: a bold label moves no atom", async () => {
    const [plain, bold] = [canvas(chloroethanol()), canvas(chloroethanol())];
    bold.store.getState().setLabelWeight([3, 4], "bold");
    await cleanUp(plain.store);
    await cleanUp(bold.store);
    const [p, b] = [plain.store.getState().model, bold.store.getState().model];
    expect(b.atoms.map((a) => [a.x, a.y])).toEqual(p.atoms.map((a) => [a.x, a.y]));
    expect(bolds(b)).toEqual([undefined, undefined, "bold", "bold"]);
  });

  it("is bold on the page and in a picture made of the drawing, the label beside it regular in both", () => {
    const { store } = canvas(chloroethanol());
    store.getState().setLabelWeight([3], "bold");
    const { model } = store.getState();
    expect(model.atoms.map((a) => layoutAtomOf(a).weight)).toEqual([undefined, undefined, "bold", undefined]);
    const svg = drawingSvg(model, { aromaticEnabled: true, aromaticRings: {} }, styleOf(DEFAULT_STYLE_CHOICE), true);
    const letters = [...svg.matchAll(/<text\b([^>]*)>(.*?)<\/text>/gs)].map((m) => [m[2].replace(/<[^>]*>/g, ""), /font-weight="(bold|700)"/.test(m[0])]);
    expect(letters.filter(([t]) => /O/.test(String(t))).map(([, b]) => b)).toEqual([true]);
    expect(letters.filter(([t]) => /Cl/.test(String(t))).map(([, b]) => b)).toEqual([false]);
  });

  it("is given the room its letters are drawn wider by", () => {
    expect(parseFloat(BOLD) / 100).toBeCloseTo(BOLD_GROWS, 9);
  });
});

describe("a bold label is no chemistry", () => {
  it("the SMILES and the MOL file of a drawing are the same with it and without - at a stereocentre on a wedge and a hash, on a double bond, with a charge and an isotope", () => {
    const mol = (m: Model) => clipItems(m).find((i) => i.flavor === "mol")!.text;
    const drawings: Model[] = [
      chloroethanol(),
      chloroethanol({ stereo: "up", narrow: 2 }),
      chloroethanol({ stereo: "down", narrow: 2 }),
      { atoms: [atom(1, "C", -L * 0.866, -L / 2), atom(2, "C", 0, 0), atom(3, "N", L * 0.866, -L / 2, { charge: 1, isotope: 15 }), atom(4, "C", 2 * L * 0.866, 0)], bonds: [bond(101, 1, 2), bond(102, 2, 3, { order: 2 }), bond(103, 3, 4)] },
    ];
    for (const m of drawings) {
      const bold: Model = { ...m, atoms: m.atoms.map((a) => ({ ...a, weight: "bold" })) };
      expect(drawnSmiles(bold)).toBe(drawnSmiles(m));
      expect(mol(bold)).toBe(mol(m));
    }
    expect(drawnSmiles(drawings[1])).not.toBe(drawnSmiles(drawings[2]));
  });
});

describe("in a style that sets labels bold", () => {
  const doc = () => ({ ...createWorkspaceDocument().getState(), style: { preset: "slides", changes: { labelWeight: 700 } }, model: { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }, { id: 2, x: 1, y: 0, r: 0.9, el: "O" }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] } as Model });
  const said = (d: ReturnType<typeof doc>) => only(labelWeightOf(d.model, new Set([2]), editorLayoutOptions(styleOf(d.style))));

  it("a label reads as bold, is set regular by a weight of its own, and bold again by none", () => {
    const heavy = doc();
    expect(said(heavy)).toEqual({ bold: true });
    expect(setLabelWeight(heavy, [2], "bold")).toBe(heavy);
    const plain = setLabelWeight(heavy, [2], null);
    expect([plain.model.atoms[1].weight, said(plain as typeof heavy)]).toEqual(["regular", { bold: false }]);
    expect("weight" in setLabelWeight(plain, [2], "bold").model.atoms[1]).toBe(false);
  });

  it("a label set regular there is kept so as its file is opened or it is pasted", () => {
    const plain = setLabelWeight(doc(), [2], null);
    expect(readDrawn(JSON.parse(JSON.stringify(plain.model)))?.atoms[1].weight).toBe("regular");
  });
});

describe("what the two weights of a menu are called", () => {
  registerGlyphs("One Weight Alone", { has: () => true, advance: () => 0.5, hull: () => [], capHeight: 0.7 });
  registerWeights("One Weight Alone", [400]);
  const atoms = [{ id: 2, x: 1, y: 0, r: 0.9, el: "O" }] as Model["atoms"];
  const names = (changes: { labelWeight?: number; fontFamily?: string }) => labelWeightOf({ atoms, bonds: [] }, new Set([2]), editorLayoutOptions(styleOf({ preset: "slides", changes })))?.names;

  it("is by the style's own weight and the one that stands out from it, a made-up bold said to be so", () => {
    expect(names({})).toEqual(["Medium", "Bold"]);
    expect(names({ labelWeight: 700 })).toEqual(["Regular", "Bold"]);
    expect(names({ fontFamily: "Arial" })).toEqual(["Regular", "Bold"]);
    expect(names({ fontFamily: "One Weight Alone" })).toEqual(["Regular", "Bold (thickened)"]);
  });
});
