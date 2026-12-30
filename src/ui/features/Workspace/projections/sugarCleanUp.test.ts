import { describe, expect, it } from "vitest";
import { layout2D } from "../../../../lib/layout/engine";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { cleanUp } from "../chem/cleanUp";
import { DRAWN_FLAT } from "../chem/cleanUpSaid";
import { sameStereo } from "../chem/sameStereo";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { chairsIn } from "./chair";
import { flipOf } from "./flip";
import { onlyStandardSugarChairs } from "./projection";
import { chairFromFlat, withChair } from "./fromFlat";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";

// Clean-up of a sugar on a page: a flat glucose drawn with wedges becomes Meno's chair, the compound the same, one undo step; a chair the
// chemist flipped is kept; *Draw flat* draws it flat for that once.

/** A SMILES drawn flat with wedges, as a chemist draws it (`drawnFromSmiles`, its sugars flat): atom k of the SMILES has id k + 1. */
const flatDrawing = (smiles: string): Model => drawnFromSmiles(smiles);

/** beta-D-glucopyranose drawn flat with wedges, on a page. */
function page() {
  const flat = flatDrawing("OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O");
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(flat);
  return { doc, store };
}

const allIds = (m: Model) => new Set(m.atoms.map((a) => a.id));
const places = (m: Model) => m.atoms.map((a) => [a.id, a.x, a.y, a.z ?? null]);

describe("the engine's chair and the tool's", () => {
  it.each([
    ["methyl beta-D-glucopyranoside", "OC[C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@@H]1O"],
    ["methyl alpha-D-glucopyranoside, its groups at C1 and C2 turned clear", "OC[C@H]1O[C@H](OC)[C@H](O)[C@@H](O)[C@@H]1O"],
  ])("%s: the unit the layout draws is Draw as chair's of its flat drawing, up to a shift", (_, smiles) => {
    const flat = flatDrawing(smiles);
    // (C1 is atom 4 of the SMILES; its ring 2, 3, 4, 7, 9, 11, and a group's first atom on each)
    const made = chairFromFlat(flat, 5);
    if (!made || "refused" in made) throw new Error("no chair");
    const tool = new Map(withChair(flat, made).atoms.map((a) => [a.id - 1, a]));
    const g = smilesInput(smiles);
    const out = layout2D(g);
    const u = factsOf(g).sugars.units[0];
    const shown = [...u.atoms, ...u.atoms.flatMap((r) => factsOf(g).around[r].filter((x) => !u.atoms.includes(x)))];
    const L = NOMINAL_BOND_LENGTH;
    const [dx, dy] = [tool.get(u.c1)!.x - out.x[u.c1] * L, tool.get(u.c1)!.y - out.y[u.c1] * L];
    for (const a of shown) {
      expect(tool.get(a)!.x).toBeCloseTo(out.x[a] * L + dx, 6);
      expect(tool.get(a)!.y).toBeCloseTo(out.y[a] * L + dy, 6);
    }
    for (const a of u.atoms) expect(tool.get(a)!.z!).toBeCloseTo(out.depth[a]! * L, 6);
  });
});

describe("Clean-up of a sugar drawn flat", () => {
  it("draws it as Meno's chair, the compound the same, as one undo step", async () => {
    const { doc, store } = page();
    const was = doc.getState().model;
    expect(chairsIn(was, allIds(was))).toHaveLength(0);
    await cleanUp(store);
    const now = doc.getState().model;
    expect(chairsIn(now, allIds(now))).toHaveLength(1);
    expect(sameStereo(was, now)).toBe(true);
    expect(now.bonds.filter((b) => b.stereo === "up" || b.stereo === "down")).toEqual([]);
    doc.undo();
    expect(places(doc.getState().model)).toEqual(places(was));
  });

  it("draws the same chair when cleaned up twice", async () => {
    const { doc, store } = page();
    await cleanUp(store);
    const once = places(doc.getState().model);
    await cleanUp(store);
    const twice = places(doc.getState().model);
    const off = Math.max(...twice.map((r, i) => Math.max(...r.map((v, k) => Math.abs((v ?? 0) - (once[i][k] ?? 0))))));
    expect(twice.map((r) => r[0])).toEqual(once.map((r) => r[0]));
    expect(off).toBeLessThan(1e-9);
  });

  it("keeps a chair the chemist flipped", async () => {
    const { doc, store } = page();
    await cleanUp(store);
    const m = doc.getState().model;
    const flip = flipOf(m, allIds(m));
    expect(flip && "moves" in flip).toBe(true);
    if (!flip || !("moves" in flip)) return;
    store.getState().placeSolid(flip.moves, "flip chair");
    const flipped = places(doc.getState().model);
    await cleanUp(store);
    const after = doc.getState().model;
    expect(chairsIn(after, allIds(after))).toHaveLength(1);
    const ring = chairsIn(after, allIds(after))[0];
    const at = (rows: (number | null)[][]) => rows.filter((r) => ring.includes(r[0]!)).map((r) => r.slice(3));
    expect(at(places(after))).toEqual(at(flipped));
  });

  it("Draw flat draws it flat for that once; the next Clean-up draws the chair again", async () => {
    const { doc, store } = page();
    await cleanUp(store);
    await cleanUp(store, null, DRAWN_FLAT);
    const flat = doc.getState().model;
    expect(flat.atoms.filter((a) => a.z != null)).toEqual([]);
    expect(flat.bonds.some((b) => b.stereo === "up" || b.stereo === "down")).toBe(true);
    await cleanUp(store);
    const again = doc.getState().model;
    expect(chairsIn(again, allIds(again))).toHaveLength(1);
  });

  it("3D says no conformation was taken from Meno's own chair of glucose, and says it after Flip chair", async () => {
    const { doc, store } = page();
    await cleanUp(store);
    const m = doc.getState().model;
    expect(onlyStandardSugarChairs(m, allIds(m))).toBe(true);
    const flip = flipOf(m, allIds(m));
    if (!flip || !("moves" in flip)) throw new Error("no flip");
    store.getState().placeSolid(flip.moves, "flip chair");
    const flipped = doc.getState().model;
    expect(onlyStandardSugarChairs(flipped, allIds(flipped))).toBe(false);
  });
});
