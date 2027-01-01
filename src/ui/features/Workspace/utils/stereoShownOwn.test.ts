import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

// R and S, E and Z are Meno's own (docs/EDITOR-2D.md, *R and S*): the menu's *Show* sets up no plugin and says nothing as they come.
// Here no plugin is set up: a role's worker asked for fails, as on a Meno with none - and every one asked for is counted.
const asked = vi.hoisted(() => ({ roles: [] as string[] }));
vi.mock("../../../../lib/roles/worker", async (original) => ({
  ...(await original<typeof import("../../../../lib/roles/worker")>()),
  chemWorker: (role: string) => {
    asked.roles.push(role);
    return Promise.reject(new Error("Needs a plugin"));
  },
}));

import { createWorkspaceDocument, stereoShownOf } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model, Molecule3D } from "../store/types";
import { cipMarksOf } from "../chem/cipMarks";
import { drawnFromSmiles } from "./smilesDrawn";
import { runStereoItem, stereoItemFor } from "./stereoShown";

/** A page with the flat drawing of `smiles` on it, as the page puts one down. */
function page(smiles: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(drawnFromSmiles(smiles));
  store.getState().setSel({ atoms: new Set(), bonds: new Set() });
  return { doc, st: () => store.getState(), model: () => doc.getState().model };
}

/** The R or S on each atom given, as the page draws it: none where it is not asked for. */
const letters = (m: Model, ids: readonly number[]) => ids.map((id) => cipMarksOf(m).centres.get(id) ?? null);

const none = { kind: null, id: null, selection: "none" as const };

/** Whatever was set going as they were shown - a module loaded, a promise taken up - come to its end, so that nothing asked late is missed. */
async function settled() {
  await vi.dynamicImportSettled();
  await new Promise((r) => setTimeout(r, 0));
}

describe("Show R/S: Meno's own, no plugin set up and nothing said", () => {
  it("on lactic acid's centre, right-clicked: its S, and no plugin asked for", async () => {
    asked.roles.length = 0;
    // (S)-lactic acid, C[C@H](O)C(=O)O: at the CH, OH > COOH > CH3 > H
    const p = page("C[C@H](O)C(=O)O");
    const centre = p.model().atoms[1].id;
    const item = stereoItemFor(p.st(), { ...none, kind: "atom", id: centre })!;
    expect(item).toMatchObject({ name: "Show R/S", show: true });
    runStereoItem(p.st(), item);
    expect(p.model().atoms.filter((a) => a.stereoShown).map((a) => a.id)).toEqual([centre]);
    expect(p.doc.history().undoLabel).toBe("show R/S");
    expect(letters(p.model(), [centre])).toEqual(["S"]);
    await settled();
    expect(asked.roles).toEqual([]);
  });

  it("on beta-D-glucopyranose chosen whole, from the menu on the selection: its five, and no plugin asked for; hidden again the same way", async () => {
    asked.roles.length = 0;
    // OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O: C-5 the 3rd atom, C-1 the 5th, C-2 the 7th, C-3 the 9th, C-4 the 11th
    const p = page("OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O");
    const ids = p.model().atoms.map((a) => a.id);
    const [c5, c1, c2, c3, c4] = [2, 4, 6, 8, 10].map((k) => ids[k]);
    p.st().setSel({ atoms: new Set(ids), bonds: new Set(p.model().bonds.map((b) => b.id)) });
    const show = stereoItemFor(p.st(), { kind: "atom", id: c1, selection: "here" })!;
    expect(show).toMatchObject({ name: "Show R/S", show: true });
    runStereoItem(p.st(), show);
    expect(letters(p.model(), [c1, c2, c3, c4, c5])).toEqual(["R", "R", "S", "S", "R"]);
    const hide = stereoItemFor(p.st(), { kind: "atom", id: c1, selection: "here" })!;
    expect(hide).toMatchObject({ name: "Hide R/S", show: false });
    runStereoItem(p.st(), hide);
    expect(p.model().atoms.some((a) => a.stereoShown)).toBe(false);
    expect(cipMarksOf(p.model()).centres.size).toBe(0);
    await settled();
    expect(asked.roles).toEqual([]);
  });

  it("on a molecule in 3D: its labels shown as it was made, and no plugin asked for", async () => {
    asked.roles.length = 0;
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const m3d: Omit<Molecule3D, "id"> = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "C", x: 1.5, y: 0, z: 0 },
        { el: "C", x: 2.2, y: 1.2, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 2 },
      ],
      at: { x: 30, y: 0 },
      stereo: { atoms: { 0: "R" }, bonds: { 1: "E" } },
    };
    store.getState().pasteModel({ atoms: [], bonds: [], molecules3d: [m3d] });
    const id = store.getState().molecules3d[0].id;
    const item = stereoItemFor(store.getState(), { kind: "molecule3d", id, selection: "none" })!;
    expect(item).toMatchObject({ name: "Show R/S and E/Z", show: true });
    runStereoItem(store.getState(), item);
    expect(stereoShownOf(store.getState().molecules3d[0])).toEqual({ atoms: [0], bonds: [1] });
    await settled();
    expect(asked.roles).toEqual([]);
  });

  it("is the store's one step and nothing else", () => {
    const calls: unknown[][] = [];
    const of = { atoms: [3], bonds: [], molecules: [{ id: 7 }] };
    runStereoItem({ setStereoShown: (...a: unknown[]) => void calls.push(a) }, { name: "Show R/S", show: true, of });
    expect(calls).toEqual([[of, true]]);
  });

  it("the page's menu item runs it and nothing more: no plugin set up, no line said", () => {
    const source = readFileSync(join(process.cwd(), "src/ui/features/Workspace/Workspace.tsx"), "utf8");
    const at = source.indexOf("const showStereo =");
    expect(at).toBeGreaterThan(0);
    const body = source.slice(at, source.indexOf("\n\n", at));
    expect(body).toContain("runStereoItem(");
    expect(body).not.toMatch(/chemWorker|setChemError|setChemOffer|useRoleOffer|useNotices/);
  });
});
