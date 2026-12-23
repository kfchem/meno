// A part of a drawing drawn heavier or lighter, for emphasis (docs/EDITOR-2D.md, *Weight*): what the menu says of it, set as one step,
// kept through a copy, a save and its opening and Clean-up - and read as no chemistry, where a bold bond is read as one toward the viewer.
import { describe, expect, it } from "vitest";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { drawnSmiles } from "../chem/drawnSmiles";
import { cleanUp } from "../chem/cleanUp";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { clipItems, readDrawn, readRecord } from "./copyPaste";
import { weightOf } from "./weight";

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
const all = (m: Model) => ({ atoms: new Set(m.atoms.map((a) => a.id)), bonds: new Set(m.bonds.map((b) => b.id)) });
const only = (atoms: number[], bonds: number[]) => ({ atoms: new Set(atoms), bonds: new Set(bonds) });
const said = (m: Model, atoms: number[], bonds: number[]) => weightOf(m, only(atoms, bonds), opts);

describe("what a menu's Weight says", () => {
  it("a bond: thin, regular or thick, as it is; an atom with a label: regular or bold; a corner's carbon and a bold bond: nothing", () => {
    const m = chloroethanol({ weight: "thick" });
    expect(said(m, [], [101])).toEqual({ now: "regular", weights: ["thin", "regular", "thick"], labels: false });
    expect(said(m, [], [102])?.now).toBe("thick");
    expect(said(m, [3], [])).toEqual({ now: "regular", weights: ["regular", "thick"], labels: true });
    expect(said({ ...m, atoms: m.atoms.map((a) => (a.id === 3 ? { ...a, weight: "bold" as const } : a)) }, [3], [])?.now).toBe("thick");
    expect(said(m, [2], [])).toBeNull();
    expect(said(chloroethanol({ display: "bold" }), [], [102])).toBeNull();
    // (an atom on its own shows its label: CH4)
    expect(said({ atoms: [atom(1, "C", 0, 0)], bonds: [] }, [1], [])?.labels).toBe(true);
  });

  it("a part is what all of it is: thick with its labels bold, Mixed where one bond or one label is not alike; a corner's carbon and a bold bond in it say nothing", () => {
    const { store } = canvas(chloroethanol());
    const now = () => weightOf(store.getState().model, all(store.getState().model), opts)?.now;
    expect(now()).toBe("regular");
    store.getState().setWeight(all(store.getState().model), "thick");
    expect(now()).toBe("thick");
    store.getState().setWeight(only([3], []), null);
    expect(now()).toBeNull();
    store.getState().setWeight(all(store.getState().model), "thin");
    expect(now()).toBe("thin");
    store.getState().setWeight(only([], [101]), null);
    expect(now()).toBeNull();
    const bold = chloroethanol({ display: "bold" });
    expect(weightOf({ ...bold, bonds: bold.bonds.map((b) => (b.id === 102 ? b : { ...b, weight: "thin" })) }, all(bold), opts)?.now).toBe("thin");
  });
});

describe("a weight set", () => {
  it("on a part is one step: its bonds thick and its labels bold, nothing else touched; undone, as it was; done again; regular leaves no mark of it", () => {
    const { doc, store } = canvas(chloroethanol());
    const before = store.getState().model;
    store.getState().setWeight(only([2, 3], [102]), "thick");
    const now = store.getState().model;
    expect(now.bonds.map((b) => b.weight)).toEqual([undefined, "thick", undefined]);
    expect(now.atoms.map((a) => a.weight)).toEqual([undefined, "bold", "bold", undefined]);
    expect(doc.history().undoLabel).toBe("weight");
    expect(doc.history().undoDepth).toBe(1);
    doc.undo();
    expect(store.getState().model).toEqual(before);
    doc.redo();
    expect(store.getState().model).toEqual(now);
    store.getState().setWeight(only([2, 3], [102]), null);
    expect(store.getState().model).toEqual(before);
    for (const x of [...store.getState().model.atoms, ...store.getState().model.bonds]) expect(x).not.toHaveProperty("weight");
  });

  it("thin sets no label bold - and takes bold away; given what it has already, no step", () => {
    const { doc, store } = canvas(chloroethanol());
    store.getState().setWeight(all(store.getState().model), "thick");
    store.getState().setWeight(all(store.getState().model), "thin");
    expect(store.getState().model.bonds.every((b) => b.weight === "thin")).toBe(true);
    expect(store.getState().model.atoms.some((a) => a.weight)).toBe(false);
    const depth = doc.history().undoDepth;
    store.getState().setWeight(all(store.getState().model), "thin");
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("is kept through a copy, and a save and its opening; a drawing saved without one opens without; a weight Meno has none of is left out", () => {
    const { store } = canvas(chloroethanol());
    store.getState().setWeight(only([3], [102]), "thick");
    store.getState().setWeight(only([], [103]), "thin");
    const m = store.getState().model;
    const copied = readRecord(clipItems(m)[0].text!)!;
    const opened = readDrawn(JSON.parse(JSON.stringify(m)))!;
    for (const read of [copied, opened]) {
      expect(read.bonds.map((b) => b.weight)).toEqual([undefined, "thick", "thin"]);
      expect(read.atoms.map((a) => a.weight)).toEqual([undefined, undefined, "bold", undefined]);
    }
    const plain = readDrawn(JSON.parse(JSON.stringify(chloroethanol())))!;
    for (const x of [...plain.atoms, ...plain.bonds]) expect(x).not.toHaveProperty("weight");
    const odd = readDrawn({ atoms: m.atoms.map((a) => ({ ...a, weight: "thick" })), bonds: m.bonds.map((b) => ({ ...b, weight: "bold" })) })!;
    for (const x of [...odd.atoms, ...odd.bonds]) expect(x).not.toHaveProperty("weight");
  });

  it("Clean-up keeps it, and draws the structure where it draws it without: a weight moves no atom", async () => {
    const [plain, heavy] = [canvas(chloroethanol()), canvas(chloroethanol())];
    heavy.store.getState().setWeight(only([3, 4], [102, 103]), "thick");
    await cleanUp(plain.store);
    await cleanUp(heavy.store);
    const [p, h] = [plain.store.getState().model, heavy.store.getState().model];
    expect(h.atoms.map((a) => [a.x, a.y])).toEqual(p.atoms.map((a) => [a.x, a.y]));
    expect(h.bonds.map((b) => b.weight)).toEqual([undefined, "thick", "thick"]);
    expect(h.atoms.map((a) => a.weight)).toEqual([undefined, undefined, "bold", "bold"]);
  });
});

describe("a weight is no chemistry", () => {
  const mol = (m: Model) => clipItems(m).find((i) => i.flavor === "mol")!.text;

  it("the SMILES and the MOL file of a drawing are the same whatever its weights - at a stereocentre, on a wedge, a hash and a double bond", () => {
    const drawings: Model[] = [
      chloroethanol(),
      chloroethanol({ stereo: "up", narrow: 2 }),
      chloroethanol({ stereo: "down", narrow: 2 }),
      { atoms: [atom(1, "C", -L * 0.866, -L / 2), atom(2, "C", 0, 0), atom(3, "C", L * 0.866, -L / 2), atom(4, "C", 2 * L * 0.866, 0)], bonds: [bond(101, 1, 2), bond(102, 2, 3, { order: 2 }), bond(103, 3, 4)] },
    ];
    for (const m of drawings) {
      for (const weight of ["thin", "thick"] as const) {
        const heavy: Model = { atoms: m.atoms.map((a) => ({ ...a, weight: "bold" })), bonds: m.bonds.map((b) => ({ ...b, weight })) };
        expect(drawnSmiles(heavy)).toBe(drawnSmiles(m));
        expect(mol(heavy)).toBe(mol(m));
      }
    }
  });

  it("a thick bond from a stereocentre states no configuration; a bold one states it toward the viewer - as a wedge does, and with a weight too", () => {
    const stated = (oh: Partial<Bond>) => drawnSmiles(chloroethanol(oh)).includes("@");
    expect(stated({ weight: "thick" })).toBe(false);
    expect(stated({ display: "bold" })).toBe(true);
    const up = drawnSmiles(chloroethanol({ stereo: "up", narrow: 2 }));
    expect(drawnSmiles(chloroethanol({ display: "bold" }))).toBe(up);
    expect(drawnSmiles(chloroethanol({ display: "bold", weight: "thick" }))).toBe(up);
    expect(drawnSmiles(chloroethanol({ stereo: "up", narrow: 2, weight: "thick" }))).toBe(up);
    expect(drawnSmiles(chloroethanol({ stereo: "down", narrow: 2, weight: "thick" }))).not.toBe(up);
  });
});
