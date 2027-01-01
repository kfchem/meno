// A file version 0.1.37 wrote (lib/fileForms/testdata/faceOnOfForm5.json, by its own code): ferrocene in seven drawings in a set, each with a
// value, and the keys it gave a cyclohexylferrocene a flat drawing was kept of and a ferrocene a step's value is of. This Meno has one key
// for a compound's drawings; what was kept of each is still its own.
import { describe, expect, it } from "vitest";
import saved from "../../../../lib/fileForms/testdata/faceOnOfForm5.json?raw";
import type { Entry } from "../../../../lib/entry";
import { restructured, structureKey } from "../../../../lib/steps/restructure";
import { CP, FaceOnHand } from "../chem/testdata/faceOnHand";
import { createWorkspaceDocument } from "../document";
import { sameAsKept } from "../projections/flatAgain";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnRecord, Model } from "../store/types";
import { partOf } from "../chem/structuresIn";
import { drawnHash, setMembers } from "../workflow/entries";
import { runMenoDrawn } from "../workflow/meno";
import { readWorkspace, workspaceText } from "./workspace";

type Json = { version: number; atoms: { id: number; el: string }[]; sets: { members: { structure: number[]; record: DrawnRecord }[] }[] };
const file: { page: Json; kept: Record<"lines" | "middle", string>; constitution: string } = JSON.parse(saved);
const opened = (page: Json) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(JSON.stringify(page))!, true);
  const now = doc.getState();
  return { now, page: JSON.parse(workspaceText(store.getState())) as Json, values: setMembers(now, now.sets![0]).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value) };
};

describe("ferrocenes in a file of version 0.1.37", () => {
  it("each keep their value, in each of seven drawings, and are saved with one key", () => {
    expect(file.page.version).toBe(5);
    const first = opened(file.page);
    expect(first.values).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const members = first.page.sets[0].members;
    expect(new Set(members.map((m) => m.record.of))).toEqual(new Set([drawnHash(first.now.model, members[0].structure)]));
    expect(new Set(file.page.sets[0].members.map((m) => m.record.of)).size).toBe(6);
    expect(opened(first.page).values).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("but one that was edited since does not", () => {
    const own = new Set(file.page.sets[0].members[4].structure);
    const atoms = file.page.atoms.map((a) => (own.has(a.id) && a.el === "Fe" ? { ...a, el: "Ru" } : a));
    expect(opened({ ...file.page, atoms }).values).toEqual([1, 2, 3, 4, undefined, 6, 7]);
  });

  it("Remove duplicates keeps one of the seven", () => {
    const { now, page } = opened(file.page);
    const came = page.sets[0].members.map((m, place) => ({ place, drawn: partOf(now.model, new Set(m.structure)) }));
    const out = runMenoDrawn("duplicates", came, {});
    expect(out.ok && out.said).toMatch(/^1 of 7 /);
  });
});

describe("what version 0.1.37 kept of a complex by its structure's key", () => {
  const cyclohexyl = (how: "lines" | "middle", metal = "Fe"): Model => {
    const h = new FaceOnHand();
    const fe = h.at(metal, 0, 0);
    const [r, q] = [h.ring(fe, CP, 2), h.ring(fe, CP, -2)];
    h.bound(fe, r, how).bound(fe, q, how);
    return h.bond(r[0], h.ring(fe, [1, 1, 1, 1, 1, 1], 6)[4]).model;
  };
  it("a flat drawing under a chair is still of the structure; not of another", () => {
    for (const how of ["lines", "middle"] as const) expect([sameAsKept(cyclohexyl(how), file.kept[how]), sameAsKept(cyclohexyl(how, "Ru"), file.kept[how])]).toEqual([true, false]);
  });

  it("a value of a step's structure still rides; another structure's does not", () => {
    // (ferrocene with a line to each atom, its hydrogens atoms)
    const ring = [0, 1, 2, 3, 4];
    const structure = (metal: string) => {
      const atoms = [{ el: metal }, ...Array.from({ length: 10 }, () => ({ el: "C" })), ...Array.from({ length: 10 }, () => ({ el: "H" }))];
      const bonds = [0, 5].flatMap((at) => ring.flatMap((k) => [{ a1: 1 + at + k, a2: 1 + at + ((k + 1) % 5), order: [2, 1, 2, 1, 1][k] }, { a1: 0, a2: 1 + at + k, order: 1 }, { a1: 1 + at + k, a2: 11 + at + k, order: 1 }]));
      return { atoms, bonds };
    };
    const entry = (metal: string) => ({ structure: structure(metal), properties: { energy: { value: 1, unit: "none", status: "computed", of: file.constitution } } }) as unknown as Entry;
    expect(structureKey(entry("Fe"))).not.toBe(file.constitution);
    expect([restructured(entry("Fe"), "Re-bond").stale, restructured(entry("Ru"), "Re-bond").stale]).toEqual([[], ["energy"]]);
  });
});
