/**
 * Clean up with options, *Hydrogens* (docs/LAYOUT-2D.md, *Fewer H's, or none*): under None an H is drawn only where nothing else states
 * its centre, and each such H is marked so - said once by the structure's one mark at its top right, no ring on the H - while it and its
 * bond are as they were left; a later Clean-up that draws it as its own rules ask takes the mark off. Under Fewer nothing is marked.
 * An H an arrow points to stays drawn under both, the same atom, and is never marked.
 * One Undo. Known answers, measured.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import type { Relation } from "../../../../lib/chem/relation";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { H_KEPT, hKeptStands } from "../utils/layoutMarks";
import { layoutNoteLines, layoutNotesKey, layoutNotesOf, structureNoteSays, structureNotesOf } from "../utils/layoutNotes";
import { readMarks } from "../utils/readMarks";
import { cleanUp } from "./cleanUp";
import { stereoOf } from "./stereoOf";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles!;
const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;

/** A canvas holding `m` and the relations `relations`, as a workspace tab is put together. */
function canvas(m: Model, relations: Relation[] = []) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10, relations, nextRelationId: relations.length + 1 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/** The H's of `m` bonded to a stereocentre its drawing states, by id. */
function centreHs(m: Model): number[] {
  const centres = new Set(stereoOf(m).centres.keys());
  return m.atoms.filter((a) => a.el === "H" && m.bonds.some((b) => (b.a === a.id && centres.has(b.b)) || (b.b === a.id && centres.has(b.a)))).map((a) => a.id);
}
const kept = (m: Model) => m.atoms.filter((a) => a.unsure?.as.startsWith(H_KEPT)).map((a) => a.id);

describe("Hydrogens None: an H kept where nothing else states its centre, said by the structure's mark", () => {
  it("sparteine: two bridgehead H's kept, each marked, no ring on either; one note, one line; read back as given; one Undo", async () => {
    const before = await placed(smilesOf("Sparteine"));
    // (measured: as placed, its four centres' H's drawn)
    expect(centreHs(before)).toHaveLength(4);
    const { doc, store } = canvas(before);
    await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, hydrogens: "none" });
    const after = doc.getState().model;
    const hs = centreHs(after);
    expect(hs).toHaveLength(2);
    expect(kept(after)).toEqual(hs);
    expect(after.atoms.filter((a) => hs.includes(a.id)).every((a) => hKeptStands(a, after.bonds))).toBe(true);
    // (no ring: the readers' marks leave a kept H alone)
    expect(hs.some((id) => readMarks(after).atoms.has(id))).toBe(false);
    const notes = layoutNotesOf(after);
    expect(notes.map((n) => [n.hKept, n.onAnother, n.unwedged])).toEqual([[2, 0, 0]]);
    expect(layoutNoteLines(notes[0])).toEqual(["2 H's drawn though none was asked: nothing else states their centres"]);
    expect(structureNoteSays(structureNotesOf(after)[0], "")).toEqual({ warnings: layoutNoteLines(notes[0]), info: [] });
    expect(layoutNotesKey(after)).not.toBe("");
    expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
    doc.undo();
    expect(doc.getState().model).toEqual(before);
  });

  it("a mark stays while its H is as it was left: moved, it stays; its wedge turned, it goes; Clean-up as Auto then marks none", async () => {
    const { doc, store } = canvas(await placed(smilesOf("Phorbol")));
    await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, hydrogens: "none" });
    const after = doc.getState().model;
    const [h] = kept(after);
    expect(kept(after)).toHaveLength(1);
    expect(layoutNoteLines(layoutNotesOf(after)[0])).toEqual(["1 H drawn though none was asked: nothing else states its centre"]);
    const moved = { ...after, atoms: after.atoms.map((a) => (a.id === h ? { ...a, x: a.x + 0.4 } : a)) };
    expect(layoutNotesOf(moved).map((n) => n.hKept)).toEqual([1]);
    const wedged = { ...after, bonds: after.bonds.map((b) => (b.a === h || b.b === h ? { ...b, stereo: b.stereo === "down" ? ("up" as const) : ("down" as const), narrow: b.a === h ? b.b : b.a } : b)) };
    expect(layoutNotesOf(wedged)).toEqual([]);
    await cleanUp(store, null);
    const auto = doc.getState().model;
    expect(kept(auto)).toEqual([]);
    expect(layoutNotesOf(auto)).toEqual([]);
    // (measured: Auto's three H's at its ring-fusion centres again)
    expect(centreHs(auto)).toHaveLength(3);
  });

  it("Fewer marks nothing: sparteine keeps its four H's - each at a centre whose every bond is in a ring - unmarked", async () => {
    const { doc, store } = canvas(await placed(smilesOf("Sparteine")));
    await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, hydrogens: "fewer" });
    const after = doc.getState().model;
    expect(centreHs(after)).toHaveLength(4);
    expect(kept(after)).toEqual([]);
    expect(layoutNotesOf(after)).toEqual([]);
  });

  it("an H an arrow points to stays under Fewer and None, the same atom, and is not marked: testosterone's ring-fusion H's", async () => {
    const before = await placed(smilesOf("Testosterone"));
    const o = before.atoms.find((a) => a.el === "O")!.id;
    // (measured: as placed, its three ring-fusion H's drawn - an arrow between atoms from the first of them to an O)
    const hs = centreHs(before);
    expect(hs).toHaveLength(3);
    const arrow: Relation = { id: 1, kind: "link", ends: [{ atom: hs[0] }, { atom: o }] };
    for (const hydrogens of ["fewer", "none"] as const) {
      const { doc, store } = canvas(before, [arrow]);
      await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, hydrogens });
      const after = doc.getState().model;
      // (Fewer: all three, as each is at a ring atom whose every bond is in a ring; None: only the one the arrow points to)
      expect(centreHs(after), hydrogens).toEqual(hydrogens === "fewer" ? hs : [hs[0]]);
      expect(kept(after), hydrogens).toEqual([]);
      expect(layoutNotesOf(after), hydrogens).toEqual([]);
      expect(doc.getState().relations, hydrogens).toEqual([arrow]);
      expect(compared(stereoOf(before), stereoOf(after)), hydrogens).toEqual([]);
    }
  });

  it("testosterone under None: no H kept, so no mark", async () => {
    const before = await placed(smilesOf("Testosterone"));
    const { doc, store } = canvas(before);
    await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, hydrogens: "none" });
    const after = doc.getState().model;
    expect(centreHs(after)).toEqual([]);
    expect(layoutNotesOf(after)).toEqual([]);
    expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
  });
});
