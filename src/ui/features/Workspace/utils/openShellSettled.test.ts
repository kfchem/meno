// A file version 0.1.37 wrote (lib/fileForms/testdata/openShellOfForm5.json, by its own code): radicals in a set, each with a value - the
// radical cation of N,N-dimethyl-p-phenylenediamine in four drawings, TEMPO in two, benzyl in two - and the neutral diamine; and the keys it
// gave the radical cation of N-cyclohexyl-p-phenylenediamine, drawn three ways, a flat drawing was kept of, and one of aniline's a step's
// value is of. This Meno has one key for a compound's drawings; what was kept of each is still its own.
import { describe, expect, it } from "vitest";
import saved from "../../../../lib/fileForms/testdata/openShellOfForm5.json?raw";
import type { Entry } from "../../../../lib/entry";
import { restructured, structureKey } from "../../../../lib/steps/restructure";
import { cleanUp } from "../chem/cleanUp";
import { createWorkspaceDocument } from "../document";
import { sameAsKept } from "../projections/flatAgain";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnRecord } from "../store/types";
import { drawnHash, setMembers } from "../workflow/entries";
import { drawnFromSmiles } from "./smilesDrawn";
import { readWorkspace, workspaceText } from "./workspace";

type Json = { version: number; atoms: { id: number; el: string; radical?: string }[]; sets: { members: { structure: number[]; record: DrawnRecord }[] }[] };
const file: { page: Json; kept: string[]; constitution: string } = JSON.parse(saved);
const opened = (page: Json) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(JSON.stringify(page))!, true);
  return { doc, store };
};
const values = ({ doc }: ReturnType<typeof opened>) => {
  const now = doc.getState();
  return setMembers(now, now.sets![0]).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value);
};
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9];

describe("radicals in a file of version 0.1.37", () => {
  it("each keep their value however they were drawn, and are saved with one key for each compound", () => {
    expect(file.page.version).toBe(5);
    const were = file.page.sets[0].members.map((m) => m.record.of);
    expect(new Set(were).size).toBe(9);
    const first = opened(file.page);
    expect(values(first)).toEqual(ALL);
    const page: Json = JSON.parse(workspaceText(first.store.getState()));
    const members = page.sets[0].members;
    const { model } = first.doc.getState();
    const keys = members.map((m) => m.record.of);
    expect(keys).toEqual(members.map((m) => drawnHash(model, m.structure)));
    expect([[0, 4], [4, 6], [6, 8], [8, 9]].map(([from, to]) => new Set(keys.slice(from, to)).size)).toEqual([1, 1, 1, 1]);
    expect(new Set(keys).size).toBe(4);
    // (the closed-shell one's key is the one it had)
    expect(keys[8]).toBe(were[8]);
    expect(values(opened(page))).toEqual(ALL);
  });

  it("keep them through Clean up", { timeout: 60_000 }, async () => {
    const at = opened(file.page);
    at.doc.edit("page", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 0.3 * Math.sin(a.id * 7), y: a.y + 0.3 * Math.cos(a.id * 5) })) } }));
    const before = new Map(at.doc.getState().model.atoms.map((a) => [a.id, a]));
    await cleanUp(at.store);
    const moved = at.doc.getState().model.atoms.filter((a) => Math.hypot(a.x - before.get(a.id)!.x, a.y - before.get(a.id)!.y) > 0.01);
    expect(moved.length).toBeGreaterThan(50);
    expect(values(at)).toEqual(ALL);
  });

  it("but one edited since does not: an atom's element, or its unpaired electron gone", () => {
    const edited = (change: (a: Json["atoms"][number]) => Json["atoms"][number], n: number) => {
      const own = new Set(file.page.sets[0].members[n].structure);
      return values(opened({ ...file.page, atoms: file.page.atoms.map((a) => (own.has(a.id) ? change(a) : a)) }));
    };
    expect(edited((a) => (a.el === "O" ? { ...a, el: "S" } : a), 4)).toEqual(ALL.map((v) => (v === 5 ? undefined : v)));
    expect(edited(({ radical: _r, ...a }) => a, 1)).toEqual(ALL.map((v) => (v === 2 ? undefined : v)));
  });
});

describe("what version 0.1.37 kept of a radical by its structure's key", () => {
  const cation = ["C1CCCCC1[NH+]C1=CC=C(N)C=C1", "C1CCCCC1NC1=CC=C([NH2+])C=C1", "C1CCCCC1[NH+]=C1C=C[C](N)C=C1"].map((s) => drawnFromSmiles(s, "flat", true));

  it("a flat drawing under a chair is still of the structure; not of the neutral compound", () => {
    expect(cation.map((part, i) => sameAsKept(part, file.kept[i]))).toEqual([true, true, true]);
    const neutral = drawnFromSmiles("C1CCCCC1NC1=CC=C(N)C=C1", "flat", true);
    expect(file.kept.map((kept) => sameAsKept(neutral, kept))).toEqual([false, false, false]);
  });

  it("a value of a step's structure still rides; the neutral one's does not", () => {
    // (aniline, its hydrogens atoms, with or without a charge at its nitrogen: an entry says no unpaired electron, only its charges)
    const aniline = (charge?: 1) => {
      const atoms = [...Array.from({ length: 6 }, () => ({ el: "C" })), { el: "N", ...(charge ? { charge } : {}) }, ...Array.from({ length: 7 }, () => ({ el: "H" }))];
      const bonds = [...[2, 1, 2, 1, 2, 1].map((order, k) => ({ a1: k, a2: (k + 1) % 6, order })), { a1: 0, a2: 6, order: 1 }, ...[1, 2, 3, 4, 5, 6, 6].map((c, k) => ({ a1: c, a2: 7 + k, order: 1 }))];
      return { structure: { atoms, bonds }, properties: { energy: { value: 1, unit: "none", status: "computed", of: file.constitution } } } as unknown as Entry;
    };
    expect(structureKey(aniline(1))).toBe(file.constitution);
    expect([restructured(aniline(1), "Re-bond").stale, restructured(aniline(), "Re-bond").stale]).toEqual([[], ["energy"]]);
  });
});
