// A file version 0.1.37 wrote (lib/fileForms/testdata/cutOfForm5.json, by its own code): four structures in a set, each with a value -
// octa-tert-butylcuneane, Pd(PtBu3)2 and ten valines in a row, whose identity that version did not work out in full, so that their keys
// had the drawing in them; and, second, 1-phenylethanol, whose key had not. (The cuneane's identity there was one of three, by the order
// its atoms were in.) Opened here each keeps its value, and keeps it through Clean-up.
import { describe, expect, it } from "vitest";
import { identityBefore } from "../../../../lib/chem/identity";
import { analogues } from "../../../../lib/layout/testdata/analogues";
import file from "../../../../lib/fileForms/testdata/cutOfForm5.json?raw";
import { cleanUp } from "../chem/cleanUp";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { structureInputOf } from "../chem/identityOf";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnRecord, Model } from "../store/types";
import { drawingKey, drawnHash, hash, setMembers } from "../workflow/entries";
import { readWorkspace, workspaceText } from "./workspace";
import { measured } from "../../../../testing/timeouts";

type Json = { version: number; atoms: { id: number; el: string }[]; sets: { members: { structure: number[]; record: DrawnRecord }[] }[] };
const opened = (text: string) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(text)!, true);
  return { doc, store };
};
const values = ({ doc }: ReturnType<typeof opened>) => {
  const now = doc.getState();
  return setMembers(now, now.sets![0]).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value);
};
const saved = (edit: (json: Json) => void = () => {}): string => {
  const json: Json = JSON.parse(file);
  edit(json);
  return JSON.stringify(json);
};

describe("a file of version 0.1.37 with structures of many alike groups", () => {
  it("opens with every value, and is saved with the keys of now", () => {
    expect((JSON.parse(file) as Json).version).toBe(5);
    const first = opened(saved());
    expect(values(first)).toEqual([1, 2, 3, 4]);
    const again: Json = JSON.parse(workspaceText(first.store.getState()));
    const { model } = first.doc.getState();
    const members = again.sets[0].members;
    expect(members.map((m) => m.record.of)).toEqual(members.map((m) => drawnHash(model, m.structure)));
    const were = (JSON.parse(file) as Json).sets[0].members.map((m) => m.record.of);
    expect(members.map((m, i) => m.record.of === were[i])).toEqual([false, true, false, false]);
    expect(JSON.stringify(again)).not.toContain("ofUntold");
    expect(values(opened(JSON.stringify(again)))).toEqual([1, 2, 3, 4]);
  });

  it("keeps them through Clean-up", { timeout: 60_000 }, async () => {
    const at = opened(saved());
    // (each atom a little off its place, as a drawing made by hand is: Clean-up puts them back)
    at.doc.edit("page", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 0.3 * Math.sin(a.id * 7), y: a.y + 0.3 * Math.cos(a.id * 5) })) } }));
    const before = new Map(at.doc.getState().model.atoms.map((a) => [a.id, a]));
    const keys = () => at.doc.getState().sets![0].members!.map((m) => ("structure" in m ? drawingKey(at.doc.getState().model, m.structure) : ""));
    const drawn = keys();
    await cleanUp(at.store);
    const moved = at.doc.getState().model.atoms.filter((a) => Math.hypot(a.x - before.get(a.id)!.x, a.y - before.get(a.id)!.y) > 0.01);
    expect(moved.length).toBeGreaterThan(80);
    expect(keys()).not.toEqual(drawn);
    expect(values(at)).toEqual([1, 2, 3, 4]);
  });

  it("takes the value of one that was edited after it was given, and of that one alone", () => {
    const edited = saved((json) => {
      const own = new Set(json.sets[0].members[3].structure);
      json.atoms.find((a) => own.has(a.id) && a.el === "O")!.el = "S";
    });
    expect(values(opened(edited))).toEqual([1, 2, 3, undefined]);
  });
});

describe("a page of a thousand structures of version 0.1.37", () => {
  it("opens with every value kept, the keys of those worked out in full the same", { timeout: measured(13_700) }, () => {
    const page: Model = { atoms: [], bonds: [] };
    let next = 1;
    const members = analogues().slice(0, 1000).map(({ smiles }, n) => {
      const drawn = drawnFromSmiles(smiles);
      const ids = new Map(drawn.atoms.map((a) => [a.id, next++]));
      page.atoms.push(...drawn.atoms.map((a) => ({ ...a, id: ids.get(a.id)!, x: a.x + (n % 40) * 40, y: a.y + Math.floor(n / 40) * 40 })));
      page.bonds.push(...drawn.bonds.map((b) => ({ ...b, id: next++, a: ids.get(b.a)!, b: ids.get(b.b)!, ...(b.narrow == null ? {} : { narrow: ids.get(b.narrow)! }) })));
      const { input, unread } = structureInputOf(drawn);
      const { text, complete } = identityBefore(input);
      const structure = [...ids.values()];
      return { structure, record: { of: hash(complete && !unread.length ? text : `${text}|as drawn|${drawingKey(page, structure, false)}`).toString(36), properties: { measured: { value: n + 1, unit: "none", status: "computed" } } } };
    });
    const { atoms: _a, bonds: _b, sets, ...rest } = JSON.parse(file);
    const text = JSON.stringify({ ...rest, nextId: next + 10, ...page, sets: [{ ...sets[0], id: next, members }] });
    expect(values(opened(text))).toEqual(members.map((_, n) => n + 1));
  });
});
