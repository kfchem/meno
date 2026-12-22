/**
 * A cage's stereocentre drawn with a wedge on its bond out of the cage, since it stands on a ring that looks flat (docs/EDITOR-2D.md, *Drawn in
 * perspective*), through what a chemist does with the drawing: the compound is kept, each configuration read from the drawing itself.
 */
import { describe, expect, it } from "vitest";
import molecules from "../../../../../scripts/layout/molecules.json";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { measured } from "../../../../testing/timeouts";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Drawn, Model } from "../store/types";
import { readRecord, recordText } from "../utils/copyPaste";
import { turned } from "../utils/selection";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { cleanUp } from "./cleanUp";
import { identityInputOf, identityOfDrawn } from "./identityOf";

/** What the drawing itself states: read with nothing kept beside it (configuration/kept). */
const stated = (m: Model) =>
  identityOfDrawn({ atoms: m.atoms.map(({ config: _c, ...a }) => a), bonds: m.bonds.map(({ config: _c, ...b }) => b) }).text;
const marksOf = (m: Model) => m.bonds.flatMap((b) => (b.stereo === "up" || b.stereo === "down" ? [`${m.atoms.findIndex((a) => a.id === b.narrow)} ${b.stereo}`] : [])).sort();
const shown = (m: Model) => m.atoms.flatMap((a, i) => (a.stereoCentre ? [i] : []));

function editor(m: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(m as Drawn);
  store.getState().setSel({ atoms: new Set(store.getState().model.atoms.map((a) => a.id)), bonds: new Set() });
  return store;
}

const DRAWN: Record<string, { smiles: string; marks: string[] }> = {
  "tetrodotoxin": { smiles: molecules.molecules.find((m) => m.name === "Tetrodotoxin")!.smiles, marks: ["13 up", "4 up"] },
  "2-methyl-4-adamantanol": { smiles: "C[C@H]1C2CC3C[C@@H]1C[C@@H](C2)[C@H]3O", marks: ["10 up"] },
};

describe.each(Object.entries(DRAWN))("%s, its centre on a ring that looks flat marked", (_name, { smiles, marks }) => {
  const m = drawnFromSmiles(smiles);
  const want = stated(m);

  it("is drawn with its marks, their centres not said to be shown by the drawing; every other centre is", () => {
    expect(marksOf(m)).toEqual(marks);
    const input = fromSmiles(smiles);
    const at = marks.map((k) => Number(k.split(" ")[0]));
    expect(shown(m)).toEqual(input.atoms.flatMap((a, i) => (a.tetra && !at.includes(i) ? [i] : [])));
  }, measured(1_500));

  it("is the same drawing cleaned up, and cleaned up again", async () => {
    const store = editor(m);
    const places = () => store.getState().model.atoms.map((a) => [a.x, a.y].map((v) => Math.round(v * 1e3) / 1e3 + 0));
    await cleanUp(store);
    const [once, at] = [store.getState().model, places()];
    expect([stated(once), marksOf(once)]).toEqual([want, marks]);
    await cleanUp(store);
    const twice = store.getState().model;
    expect([stated(twice), marksOf(twice), shown(twice)]).toEqual([want, marks, shown(once)]);
    expect(places()).toEqual(at);
  }, measured(3_000));

  it("is the same compound turned by any angle, its marks and shown centres as they were", () => {
    for (const deg of [30, 60, 90, 180, 270]) {
      const store = editor(m);
      const s = store.getState();
      s.holdRecognisedDepth(s.sel.atoms, "turn");
      s.moveAtoms(turned(s.model.atoms.map(({ id, x, y }) => ({ id, x, y })), { x: 0, y: 0 }, (deg * Math.PI) / 180), "turn");
      const now = store.getState().model;
      expect([stated(now), marksOf(now), shown(now)], `turned ${deg}`).toEqual([want, marks, shown(m)]);
    }
  });

  it("is the same compound turned over, either way, its marks the other: a group in front of the page behind it", () => {
    for (const axis of ["vertical", "horizontal"] as const) {
      const store = editor(m);
      store.getState().turnSelectionOver(axis);
      const now = store.getState().model;
      expect(stated(now), axis).toBe(want);
      expect(marksOf(now), axis).toEqual(marks.map((k) => k.replace("up", "down")));
    }
  });

  it("is the same drawing copied and pasted, and saved and opened", () => {
    const store = editor(m);
    const copied = editor(readRecord(recordText({ ...store.getState().model }))! as unknown as Model).getState().model;
    expect([stated(copied), marksOf(copied), shown(copied)]).toEqual([want, marks, shown(m)]);
    const opened = editor({ atoms: [], bonds: [] });
    opened.getState().openWorkspace(readWorkspace(workspaceText(store.getState()))!, true);
    const again = opened.getState().model;
    expect([stated(again), marksOf(again), shown(again)]).toEqual([want, marks, shown(m)]);
  });
});

it("a cage drawn bond by bond with its marks and a bold near edge keeps the compound turned and turned over: the depth stored says no marked centre is shown by the drawing", () => {
  // (a diamantane as the engine draws it, its depth taken away and the ring bond nearest the viewer drawn bold: C1 and C14 marked, C7 a
  //  bridgehead - which the hand's drawing states with every other bridgehead, more than the SMILES says)
  const engine = drawnFromSmiles("C[C@H]1C2CC3C4C[C@@H]5CC(C14)C(C2)C3[C@H]5O");
  const depth = new Map(engine.atoms.map((a, i) => [a.id, i > 0 && i < 15 ? a.z! : -Infinity]));
  const near = [...engine.bonds].sort((p, q) => depth.get(q.a)! + depth.get(q.b)! - depth.get(p.a)! - depth.get(p.b)!)[0].id;
  const m: Model = { atoms: engine.atoms.map(({ z: _z, stereoCentre: _s, ...a }) => a), bonds: engine.bonds.map(({ display: _d, ...b }) => (b.id === near ? { ...b, display: "bold" as const } : b)) };
  const want = stated(m);
  expect(marksOf(m)).toHaveLength(2);
  expect([1, 7, 14].map((i) => identityInputOf(m).input.atoms[i].tetra != null)).toEqual([true, true, true]);
  // (said to be read from the ring as drawn: the bridgehead, not a centre read from its own mark)
  expect([1, 7, 14].map((i) => identityInputOf(m).perspective.has(i))).toEqual([false, true, false]);
  const over = editor(m);
  over.getState().turnSelectionOver("vertical");
  const round = editor(m);
  const s = round.getState();
  s.holdRecognisedDepth(s.sel.atoms, "turn");
  s.moveAtoms(turned(s.model.atoms.map(({ id, x, y }) => ({ id, x, y })), { x: 0, y: 0 }, Math.PI / 2), "turn");
  for (const now of [over.getState().model, round.getState().model]) {
    expect(stated(now)).toBe(want);
    expect(now.atoms[1].z).toBeDefined();
    expect([1, 7, 14].map((i) => now.atoms[i].stereoCentre ?? false)).toEqual([false, true, false]);
  }
}, measured(2_500));
