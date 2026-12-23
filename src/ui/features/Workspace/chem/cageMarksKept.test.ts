/**
 * A cage's stereocentre drawn with a wedge on its bond out of the cage, since it stands on a ring that looks flat (docs/EDITOR-2D.md, *Drawn in
 * perspective*), through what a chemist does with the drawing: the compound is kept, each configuration read from the drawing itself.
 */
import { describe, expect, it } from "vitest";
import molecules from "../../../../../scripts/layout/molecules.json";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { measured } from "../../../../testing/timeouts";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { readingOf } from "../configuration/changes";
import { keptFrom, withKept } from "../configuration/kept";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { structureFileText } from "../fileActions";
import type { Drawn, Model } from "../store/types";
import { readRecord, recordText } from "../utils/copyPaste";
import { editorModelOf } from "../utils/io";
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
  "tetrodotoxin": { smiles: molecules.molecules.find((m) => m.name === "Tetrodotoxin")!.smiles, marks: ["13 up"] },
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

const TTX = molecules.molecules.find((m) => m.name === "Tetrodotoxin")!.smiles;
/** Tetrodotoxin with those of its centres `ks`, as the SMILES names them, the other way round. */
const epimer = (...ks: number[]) => {
  let n = -1;
  return TTX.replace(/@@?/g, (m) => (ks.includes(++n) ? (m === "@" ? "@@" : "@") : m));
};
const [C4, C9] = [4, 13];

describe.each([
  ["tetrodotoxin", TTX, "up"],
  ["4-epitetrodotoxin", epimer(3), "up"],
  ["9-epitetrodotoxin", epimer(8), "down"],
  ["4,9-diepitetrodotoxin", epimer(3, 8), "down"],
] as const)("%s's C4, at the front of a slanted ring fused on the cage", (_name, smiles, c9) => {
  const m = drawnFromSmiles(smiles);
  const want = identityOfDrawn(m).text;
  const other = c9 === "up" ? "down" : "up";
  /** C4 on plain bonds with no H drawn there, shown by the drawing; the one mark at C9, as given; and every configuration the compound's, read from the drawing itself. */
  const asRuled = (now: Model, mark: "up" | "down", what: string) => {
    const at = now.atoms[C4].id;
    const bonds = now.bonds.filter((b) => b.a === at || b.b === at);
    const ends = bonds.map((b) => now.atoms.find((a) => a.id === (b.a === at ? b.b : b.a))!.el).sort();
    expect([bonds.filter((b) => b.stereo || b.display).length, ends, now.atoms[C4].stereoCentre], what).toEqual([0, ["C", "N", "O"], true]);
    expect(marksOf(now), what).toEqual([`${C9} ${mark}`]);
    expect(stated(now), what).toBe(want);
  };
  /** The drawing put on a page, each configuration kept with it as the app keeps it. */
  const page = () => editor(withKept(m, new Set(m.atoms.map((a) => a.id)), keptFrom(m, readingOf(m))));

  it("never takes a wedge or hashes: its OH and its H both come toward the viewer, so that a wedge on the OH would say, wrongly, that the H goes back", async () => {
    asRuled(m, c9, "typed");
    const store = page();
    const s = store.getState();
    await cleanUp(store);
    asRuled(store.getState().model, c9, "cleaned up");
    await cleanUp(store);
    asRuled(store.getState().model, c9, "cleaned up twice");
    s.holdRecognisedDepth(s.sel.atoms, "turn");
    s.moveAtoms(turned(store.getState().model.atoms.map(({ id, x, y }) => ({ id, x, y })), { x: 0, y: 0 }, Math.PI / 2), "turn");
    asRuled(store.getState().model, c9, "turned by a quarter");
    await cleanUp(store);
    asRuled(store.getState().model, c9, "turned, and cleaned up");
    for (const axis of ["vertical", "horizontal"] as const) {
      const over = page();
      over.getState().turnSelectionOver(axis);
      asRuled(over.getState().model, other, `turned over, ${axis}`);
    }
  }, measured(4_000));

  it("nor saved and opened, copied and pasted, or in a file saved before cages had marks", () => {
    const store = page();
    asRuled(editor(readRecord(recordText({ ...store.getState().model }))! as unknown as Model).getState().model, c9, "copied and pasted");
    const opened = (text: string) => {
      const to = editor({ atoms: [], bonds: [] });
      to.getState().openWorkspace(readWorkspace(text)!, true);
      return to.getState().model;
    };
    const text = workspaceText(store.getState());
    asRuled(opened(text), c9, "saved and opened");
    // (the form before: no mark, C9 said to be shown by the drawing as every other centre was)
    const saved = JSON.parse(text) as { version: number; atoms: Model["atoms"]; bonds: Model["bonds"] };
    const before = {
      ...saved,
      version: 5,
      atoms: saved.atoms.map((a, i) => (i === C9 ? { ...a, stereoCentre: true } : a)),
      bonds: saved.bonds.map(({ stereo: _s, narrow: _n, ...b }) => b),
    };
    expect(before.atoms.filter((a) => a.stereoCentre)).toHaveLength(9);
    asRuled(opened(JSON.stringify(before)), c9, "a file of the form before");
  }, measured(1_500));

  it("is written to a MOL file with its configuration, by a wedge or hashes: a file holds no depth", () => {
    const text = structureFileText(m as Drawn, "it.mol");
    const read = editorModelOf(moleculesToEditorModel(readMoleculesFromText(text, "mol")).model);
    const at = read.atoms[C4].id;
    expect(read.bonds.filter((b) => (b.a === at || b.b === at) && (b.stereo === "up" || b.stereo === "down")).length).toBeGreaterThan(0);
    expect(read.atoms.some((a) => a.z != null || a.stereoCentre)).toBe(false);
    expect(identityOfDrawn(read).text).toBe(want);
  }, measured(1_500));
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
