/**
 * A structure's chip of properties through what a chemist does to the structure (docs/WORKSPACE.md, *Properties under a structure*):
 * it is there after each of these, once, until it is hidden.
 */
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Drawn, Molecule3D } from "./store/types";
import { styleOf } from "../../../lib/chem/style";
import { CLEAN_UP_DEFAULTS } from "../../../lib/chem/cleanUpOptions";
import { cleanUp } from "./chem/cleanUp";
import { structureFromSmiles } from "./chem/fromSmiles";
import { withoutStereoOpen } from "./chem/openSaid";
import { structuresApart } from "./chem/pieces";
import { centredAt, partToCopy, readDrawn } from "./utils/copyPaste";
import { propertiesReader } from "./utils/propertiesSaid";
import { saveTemplate, templateDrawing, templateNamed, templateTaken } from "./utils/templates";
import { readWorkspace, workspaceText } from "./utils/workspace";

vi.mock("../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

/** trans-Decalin-2-ol, which Clean-up draws two H's in, its properties shown. */
async function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().pasteModel(withoutStereoOpen(await structureFromSmiles("O[C@H]1CCC[C@@H]2CCCC[C@H]12", styleOf(doc.getState().style))));
  st().setPropertiesShown([st().model.atoms[0].id], true);
  const ids = () => st().model.atoms.map((a) => a.id);
  /** Each chip there is, by its formula. */
  const chips = () => propertiesReader()(st().model).map((c) => c.rows[0].line);
  /** What a copy of all that is drawn is, out to the clipboard and back. */
  const copied = (): Drawn => readDrawn(JSON.parse(JSON.stringify(partToCopy(st().model, { atoms: new Set(ids()), bonds: new Set() }, null))))!;
  return { doc, store, st, ids, chips, copied };
}
const ONE = ["Formula: C10H18O"];

describe("a structure that shows its properties still does", () => {
  it("after Clean-up, its hydrogens drawn anew, and after that is undone and done again", async () => {
    const { doc, store, st, ids, chips } = await page();
    // (drawn without them first, as it was sketched)
    await cleanUp(store, ids(), { ...CLEAN_UP_DEFAULTS, hydrogens: "none" }, {});
    expect(chips()).toEqual(ONE);
    const [before, steps] = [st().model, doc.history().undoDepth];
    await cleanUp(store, ids(), CLEAN_UP_DEFAULTS, {});
    expect(st().model).not.toBe(before);
    expect(doc.history().undoDepth).toBe(steps + 1);
    expect(chips()).toEqual(ONE);
    doc.undo();
    expect(chips()).toEqual(ONE);
    doc.undo();
    doc.undo();
    expect(chips()).toEqual([]);
    for (let i = 0; i < 3; i++) doc.redo();
    expect(chips()).toEqual(ONE);
  });

  it("copied whole and pasted, both, and cut and pasted, the one", async () => {
    const { st, ids, chips, copied } = await page();
    const copy = copied();
    st().pasteModel(centredAt(copy, { x: 40, y: 0 }));
    expect(chips()).toEqual([...ONE, ...ONE]);
    st().setSel({ atoms: new Set(ids()), bonds: new Set(st().model.bonds.map((b) => b.id)) });
    st().deleteSelection();
    expect(chips()).toEqual([]);
    st().pasteModel(centredAt(copy, { x: 0, y: 0 }));
    expect(chips()).toEqual(ONE);
  });

  it("kept as a template and put down from it", async () => {
    const { st, ids, chips } = await page();
    saveTemplate("decalinol", templateTaken(st(), { atoms: ids(), arrows: [], pluses: [], captions: [] })!);
    st().pasteModel(centredAt(templateDrawing(templateNamed("decalinol")!.template)!, { x: 40, y: 0 }));
    expect(chips()).toEqual([...ONE, ...ONE]);
  });

  it("made 3D and drawn as a formula again: the drawing its own, the new one none until asked", async () => {
    const { doc, st, chips } = await page();
    const { atoms } = st().model;
    const solid = { atoms: atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: 0 })), bonds: [], at: { x: 30, y: 0 }, drawnFrom: atoms.map((a) => a.id) } as unknown as Molecule3D;
    doc.edit("make 3D", (d) => ({ ...d, molecules3d: [{ ...solid, id: 99 }], nextId: 100 }));
    expect(chips()).toEqual(ONE);
    const plain = { ...st().model, atoms: atoms.map(({ propertiesShown: _, ...a }) => ({ ...a, x: a.x + 60 })) };
    st().drawFormula3d(99, plain, atoms.map((a) => a.id));
    expect(structuresApart(st().model)).toHaveLength(2);
    expect(chips()).toEqual(ONE);
  });

  it("saved and opened", async () => {
    const { st } = await page();
    const opened = createWorkspaceDocument();
    const other = createEditorStore(opened);
    connectStoreToDocument(other, opened);
    other.getState().openWorkspace(readWorkspace(workspaceText(st()))!, true);
    expect(propertiesReader()(other.getState().model).map((c) => c.rows[0].line)).toEqual(ONE);
  });

  it("joined to another that shows its own: one chip, for the whole", async () => {
    const { doc, st, chips, copied } = await page();
    st().pasteModel(centredAt(copied(), { x: 40, y: 0 }));
    const [a, b] = structuresApart(st().model).map((s) => s.atoms.find((x) => x.el === "O")!.id);
    doc.edit("join", (d) => ({ ...d, model: { ...d.model, bonds: [...d.model.bonds, { id: d.nextId, a, b, order: 1 }] }, nextId: d.nextId + 1 }) as typeof d);
    expect(chips()).toEqual(["Formula: C20H34O2"]);
  });
});
