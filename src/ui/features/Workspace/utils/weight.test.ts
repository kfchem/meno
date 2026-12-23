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
import { linePtOf, weightOf } from "./weight";
import { saidPt, shareTyped } from "../../../../lib/chem/weight";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** The style's line, in points, and a width typed in them as it is kept. */
const line = saidPt(linePtOf(opts));
const typed = (pt: number) => shareTyped(pt, linePtOf(opts))!;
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
  it("a bond: its width in points, the style's until it has its own; an atom with a label: bold or not; a corner's carbon and a bold bond: nothing", () => {
    const m = chloroethanol({ weight: typed(1.2) });
    expect(said(m, [], [101])).toEqual({ bonds: { now: line, regular: line, own: true, most: 8 } });
    expect(said(m, [], [102])).toEqual({ bonds: { now: 1.2, regular: line, own: false, most: 8 } });
    expect(said(m, [3], [])).toEqual({ labels: { bold: false } });
    expect(said({ ...m, atoms: m.atoms.map((a) => (a.id === 3 ? { ...a, weight: "bold" as const } : a)) }, [3], [])).toEqual({ labels: { bold: true } });
    expect(said(m, [2], [])).toBeNull();
    expect(said(chloroethanol({ display: "bold" }), [], [102])).toBeNull();
    // (an atom on its own shows its label: CH4)
    expect(said({ atoms: [atom(1, "C", 0, 0)], bonds: [] }, [1], [])).toEqual({ labels: { bold: false } });
  });

  it("a part: the width all its bonds have, none where one is not alike - a bold bond in it says nothing - and its labels likewise, a corner's carbon apart", () => {
    const { store } = canvas(chloroethanol());
    const now = () => weightOf(store.getState().model, all(store.getState().model), opts)!;
    expect(now()).toMatchObject({ bonds: { now: line, own: true }, labels: { bold: false } });
    store.getState().setWeight(all(store.getState().model), { line: typed(2), label: "bold" });
    expect(now()).toMatchObject({ bonds: { now: 2, own: false }, labels: { bold: true } });
    store.getState().setWeight(only([3], [101]), { line: null, label: null });
    expect(now()).toMatchObject({ bonds: { now: null, own: false }, labels: { bold: null } });
    const bold = chloroethanol({ display: "bold" });
    expect(weightOf({ ...bold, bonds: bold.bonds.map((b) => (b.id === 102 ? b : { ...b, weight: typed(0.2) })) }, all(bold), opts)!.bonds!.now).toBe(0.2);
  });

  it("a hashed bond's strokes stay clear of each other: it says the most it can be, and is no odd one out among bonds typed wider", () => {
    const m = chloroethanol({ stereo: "down", narrow: 2, weight: typed(3) });
    const { most, now } = said(m, [], [102])!.bonds!;
    expect(most).toBeGreaterThan(line);
    expect(most).toBeLessThan(3);
    expect(now).toBeCloseTo(most, 2);
    const wide = { ...m, bonds: m.bonds.map((b) => ({ ...b, weight: typed(3) })) };
    expect(said(wide, [], [101, 102, 103])!.bonds).toEqual({ now: 3, regular: line, own: false, most: 8 });
  });
});

describe("a weight set", () => {
  it("on a part is one step: its bonds' width or its labels, nothing else touched; undone, as it was; done again; regular leaves no mark of it", () => {
    const { doc, store } = canvas(chloroethanol());
    const before = store.getState().model;
    store.getState().setWeight(only([2, 3], [102]), { line: typed(1.2) });
    const now = store.getState().model;
    expect(now.bonds.map((b) => b.weight)).toEqual([undefined, typed(1.2), undefined]);
    expect(now.atoms).toEqual(before.atoms);
    expect(doc.history().undoLabel).toBe("weight");
    expect(doc.history().undoDepth).toBe(1);
    doc.undo();
    expect(store.getState().model).toEqual(before);
    doc.redo();
    expect(store.getState().model).toEqual(now);
    store.getState().setWeight(only([2, 3], [102]), { label: "bold" });
    expect(store.getState().model.bonds).toEqual(now.bonds);
    expect(store.getState().model.atoms.map((a) => a.weight)).toEqual([undefined, "bold", "bold", undefined]);
    // (a width given to them leaves the bold labels bold)
    store.getState().setWeight(only([2, 3], [102]), { line: typed(3) });
    expect(store.getState().model.bonds[1].weight).toBe(typed(3));
    expect(store.getState().model.atoms.map((a) => a.weight)).toEqual([undefined, "bold", "bold", undefined]);
    store.getState().setWeight(only([2, 3], [102]), { line: null, label: null });
    expect(store.getState().model).toEqual(before);
    for (const x of [...store.getState().model.atoms, ...store.getState().model.bonds]) expect(x).not.toHaveProperty("weight");
  });

  it("given what it has already is no step; a width followed as it is typed is one, taken back whole", () => {
    const { doc, store } = canvas(chloroethanol());
    const before = store.getState().model;
    const bonds = only([], [102]);
    store.getState().setWeight(bonds, { line: typed(2) });
    store.getState().setWeight(bonds, { line: typed(2) });
    expect(doc.history().undoDepth).toBe(1);
    for (const pt of [1, 1.2, 1.25]) store.getState().setWeight(bonds, { line: typed(pt) }, "a");
    expect(doc.history().undoDepth).toBe(2);
    store.getState().dropGesture("weight:a");
    expect(store.getState().model.bonds[1].weight).toBe(typed(2));
    expect(doc.history().undoDepth).toBe(1);
    for (const pt of [1, 1.2]) store.getState().setWeight(bonds, { line: typed(pt) }, "b");
    doc.undo();
    doc.undo();
    expect(store.getState().model).toEqual(before);
  });

  it("is kept through a copy, and a save and its opening; a drawing saved without one opens without; what is no width a bond can have is left out", () => {
    const { store } = canvas(chloroethanol());
    store.getState().setWeight(only([3], [102]), { line: typed(1.2), label: "bold" });
    store.getState().setWeight(only([], [103]), { line: typed(0.3) });
    const m = store.getState().model;
    const copied = readRecord(clipItems(m)[0].text!)!;
    const opened = readDrawn(JSON.parse(JSON.stringify(m)))!;
    for (const read of [copied, opened]) {
      expect(read.bonds.map((b) => b.weight)).toEqual([undefined, typed(1.2), typed(0.3)]);
      expect(read.atoms.map((a) => a.weight)).toEqual([undefined, undefined, "bold", undefined]);
      expect(weightOf(read, only([], [read.bonds[1].id]), opts)!.bonds!.now).toBe(1.2);
    }
    const plain = readDrawn(JSON.parse(JSON.stringify(chloroethanol())))!;
    for (const x of [...plain.atoms, ...plain.bonds]) expect(x).not.toHaveProperty("weight");
    for (const weight of [0, -2, 1e9, null, "2", "thick", "bold", true, [2]]) {
      const odd = readDrawn({ atoms: m.atoms.map((a) => ({ ...a, weight: weight === "bold" ? 2 : weight })), bonds: m.bonds.map((b) => ({ ...b, weight })) })!;
      for (const x of [...odd.atoms, ...odd.bonds]) expect(x).not.toHaveProperty("weight");
    }
  });

  it("stays as much wider than the line in another style", () => {
    const m = chloroethanol({ weight: typed(line * 2) });
    const acs = editorLayoutOptions(styleOf({ preset: "acs1996", changes: {} }));
    expect(weightOf(m, only([], [102]), acs)!.bonds).toMatchObject({ now: 1.2, regular: 0.6 });
  });

  it("Clean-up keeps it, and draws the structure where it draws it without: a weight moves no atom", async () => {
    const [plain, heavy] = [canvas(chloroethanol()), canvas(chloroethanol())];
    heavy.store.getState().setWeight(only([3, 4], [102, 103]), { line: typed(1.2), label: "bold" });
    await cleanUp(plain.store);
    await cleanUp(heavy.store);
    const [p, h] = [plain.store.getState().model, heavy.store.getState().model];
    expect(h.atoms.map((a) => [a.x, a.y])).toEqual(p.atoms.map((a) => [a.x, a.y]));
    expect(h.bonds.map((b) => b.weight)).toEqual([undefined, typed(1.2), typed(1.2)]);
    expect(h.atoms.map((a) => a.weight)).toEqual([undefined, undefined, "bold", "bold"]);
  });
});

describe("a weight is no chemistry", () => {
  /** As wide as the style's bold bond. */
  const boldPt = typed(saidPt(opts.boldWidthPx! / opts.pointPx!));
  const mol = (m: Model) => clipItems(m).find((i) => i.flavor === "mol")!.text;

  it("the SMILES and the MOL file of a drawing are the same whatever its weights - at a stereocentre, on a wedge, a hash and a double bond", () => {
    const drawings: Model[] = [
      chloroethanol(),
      chloroethanol({ stereo: "up", narrow: 2 }),
      chloroethanol({ stereo: "down", narrow: 2 }),
      { atoms: [atom(1, "C", -L * 0.866, -L / 2), atom(2, "C", 0, 0), atom(3, "C", L * 0.866, -L / 2), atom(4, "C", 2 * L * 0.866, 0)], bonds: [bond(101, 1, 2), bond(102, 2, 3, { order: 2 }), bond(103, 3, 4)] },
    ];
    for (const m of drawings) {
      for (const weight of [typed(0.2), typed(1.2), boldPt, typed(8)]) {
        const heavy: Model = { atoms: m.atoms.map((a) => ({ ...a, weight: "bold" })), bonds: m.bonds.map((b) => ({ ...b, weight })) };
        expect(drawnSmiles(heavy)).toBe(drawnSmiles(m));
        expect(mol(heavy)).toBe(mol(m));
      }
    }
  });

  it("a plain bond from a stereocentre states no configuration, typed as wide as a bold one or wider; a bold one states it toward the viewer - as a wedge does, and with a weight too", () => {
    const stated = (oh: Partial<Bond>) => drawnSmiles(chloroethanol(oh)).includes("@");
    expect(stated({ weight: boldPt })).toBe(false);
    expect(stated({ weight: typed(8) })).toBe(false);
    expect(stated({ display: "bold" })).toBe(true);
    const up = drawnSmiles(chloroethanol({ stereo: "up", narrow: 2 }));
    expect(drawnSmiles(chloroethanol({ display: "bold" }))).toBe(up);
    expect(drawnSmiles(chloroethanol({ display: "bold", weight: boldPt }))).toBe(up);
    expect(drawnSmiles(chloroethanol({ stereo: "up", narrow: 2, weight: boldPt }))).toBe(up);
    expect(drawnSmiles(chloroethanol({ stereo: "down", narrow: 2, weight: boldPt }))).not.toBe(up);
  });
});
