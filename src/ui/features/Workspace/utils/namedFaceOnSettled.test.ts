// A page version 0.1.37 wrote (lib/fileForms/testdata/namedFaceOnOfForm5.json, by its own code), each structure in a set with a value: the
// dppf and the allylpalladium chloride dimer it put down by name and the two Cp* it drew out on an iron, each with an unpaired electron
// marked on a ring's or an allyl's carbon; the same iron with its Cp* as labels; and dppf, the dimer, Krische's catalyst and Cp* as labels
// alone. This Meno marks none by a name but Cp* alone; what was measured of each is still its own.
import { expect, it } from "vitest";
import saved from "../../../../lib/fileForms/testdata/namedFaceOnOfForm5.json?raw";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnRecord } from "../store/types";
import { drawnHash, setMembers } from "../workflow/entries";
import { readWorkspace, workspaceText } from "./workspace";

type Json = { version: number; atoms: { id: number; el: string }[]; sets: { members: { structure: number[]; record: DrawnRecord }[] }[] };
const file: { page: Json } = JSON.parse(saved);
const opened = (page: Json) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(JSON.stringify(page))!, true);
  const now = doc.getState();
  return { now, page: JSON.parse(workspaceText(store.getState())) as Json, values: setMembers(now, now.sets![0]).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value) };
};
const ALL = [1, 2, 3, 4, 5, 6, 7, 8];

it("complexes by name on a page of version 0.1.37 keep their values, drawn out or as labels, and once saved again", () => {
  expect(file.page.version).toBe(5);
  const first = opened(file.page);
  expect(first.values).toEqual(ALL);
  // (no label is called read otherwise: it names what it named)
  expect(first.now.model.atoms.filter((a) => a.unsure)).toEqual([]);
  const members = first.page.sets[0].members;
  expect(members.map((m) => m.record.of)).toEqual(members.map((m) => drawnHash(first.now.model, m.structure)));
  expect(opened(first.page).values).toEqual(ALL);
});

it("but a label changed since is another compound", () => {
  const label = file.page.sets[0].members[4].structure[0];
  expect(opened({ ...file.page, atoms: file.page.atoms.map((a) => (a.id === label ? { ...a, el: "dppe" } : a)) }).values).toEqual(ALL.map((v) => (v === 5 ? undefined : v)));
});
