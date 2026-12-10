/**
 * Saved data brought to the form this Meno writes as it is opened (docs/FILE-IO.md, *Files saved by earlier builds*). For each
 * converter, a small file of the form before it, written here by hand, is converted and opened with what it held intact. A file of
 * the form written now passes through as it is; one of a newer form, or of no form Meno knows, is refused with a plain reason.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { currentForm, inCurrentForm, RECORD, WORKSPACE, type SavedData } from "./index";
import { electronsAsRelations } from "./electronsAsRelations";
import { connectStoreToDocument, createEditorStore } from "../../ui/features/Workspace/store";
import { createWorkspaceDocument } from "../../ui/features/Workspace/document";
import { readWorkspace, workspaceText } from "../../ui/features/Workspace/utils/workspace";
import { readRecord, recordText } from "../../ui/features/Workspace/utils/copyPaste";

// HO- and bromomethane, an SN2's two arrows: the hydroxide's pair to the carbon, the C-Br bond's pair to the bromine
const SN2 = {
  atoms: [
    { id: 1, x: -3, y: 0, el: "O", charge: -1 },
    { id: 2, x: 0, y: 0, el: "C" },
    { id: 3, x: 1.5, y: 0, el: "Br" },
  ],
  bonds: [{ id: 10, a: 2, b: 3, order: 1 }],
};

/** The two arrows as a file saved before arrows were relations held them: each its id, its two ends, and what the chemist chose of it. */
const OLD_PUSHES = [
  { id: 1, from: { atom: 1 }, to: { atom: 2 }, fromPair: true },
  { id: 2, from: { bond: 10 }, to: { atom: 3 }, half: true, bend: { along: 0.5, out: 0.6 }, noPair: true, color: "#cc0000" },
];

/** The same two arrows as the page holds them now. */
const ARROWS = [
  { id: 1, kind: "electrons", ends: [{ atom: 1 }, { atom: 2 }], shape: { fromPair: true } },
  { id: 2, kind: "electrons", ends: [{ bond: 10 }, { atom: 3 }], shape: { half: true, bend: { along: 0.5, out: 0.6 }, noPair: true }, color: "#cc0000" },
];

/** A workspace's text opened on a page, as a .meno is. */
function opened(text: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const ws = readWorkspace(text);
  expect(ws).not.toBeNull();
  store.getState().openWorkspace(ws!, true);
  return store.getState();
}
/** The arrows of a workspace's text opened on a page. */
const openedArrows = (text: string) => opened(text).relations;

/** What the data is in the form written now - failing the test with the reason it was refused. */
function converted(data: unknown, kind: typeof WORKSPACE | typeof RECORD): SavedData {
  const r = inCurrentForm(data, kind);
  if ("problem" in r) throw new Error(r.problem);
  return r.data;
}

describe("a workspace saved by an earlier build", () => {
  it("of the first form, saying no form (a set's members not kept, arrows not relations): opens with its arrows", () => {
    const saved = { format: WORKSPACE, ...SN2, pushes: OLD_PUSHES };
    const data = converted(saved, WORKSPACE);
    expect(data.version).toBe(currentForm(WORKSPACE));
    expect(data).not.toHaveProperty("pushes");
    expect(data.relations).toEqual(ARROWS);
    expect(openedArrows(JSON.stringify(saved))).toEqual(ARROWS);
  });

  it("of the first form, saying so: the same", () => {
    expect(openedArrows(JSON.stringify({ format: WORKSPACE, version: 1, ...SN2, pushes: OLD_PUSHES }))).toEqual(ARROWS);
  });

  it("of the second form (a set's members kept, arrows not yet relations): opens with its arrows, a gap's end too", () => {
    const pushes = [...OLD_PUSHES, { id: 3, from: { atom: 2 }, to: { gap: [1, 2] } }];
    const sets = [{ id: 1, x0: -4, y0: -1, x1: 2, y1: 1, members: [{ structure: 1 }] }];
    const saved = { format: WORKSPACE, version: 2, ...SN2, pushes, sets };
    const data = converted(saved, WORKSPACE);
    expect(data.sets).toEqual(sets);
    expect(openedArrows(JSON.stringify(saved))).toEqual([...ARROWS, { id: 3, kind: "electrons", ends: [{ atom: 2 }, { gap: [1, 2] }] }]);
  });

  it("with an arrow whose end is gone, or that is no arrow at all: opens without that one, as before", () => {
    const pushes = [{ id: 1, from: { atom: 1 }, to: { atom: 99 } }, null, 7, ...OLD_PUSHES.slice(1)];
    expect(openedArrows(JSON.stringify({ format: WORKSPACE, version: 2, ...SN2, pushes }))).toEqual([{ ...ARROWS[1], id: 1 }]);
  });

  it("with no arrows: gains none", () => {
    const data = converted({ format: WORKSPACE, version: 2, ...SN2 }, WORKSPACE);
    expect(data).not.toHaveProperty("relations");
    expect(data).not.toHaveProperty("pushes");
  });

  it("is converted on a copy: the data given is left as it was", () => {
    const saved = { format: WORKSPACE, version: 2, ...SN2, pushes: OLD_PUSHES };
    const before = structuredClone(saved);
    converted(saved, WORKSPACE);
    expect(saved).toEqual(before);
  });
});

describe("a copy made by an earlier build - on the clipboard, in a picture, in an Office object", () => {
  it("of the first form (arrows not relations): reads with its arrows", () => {
    const saved = { format: RECORD, version: 1, ...SN2, pushes: OLD_PUSHES };
    expect(converted(saved, RECORD).version).toBe(currentForm(RECORD));
    expect(readRecord(JSON.stringify(saved))?.relations).toEqual(ARROWS);
  });

  it("saying no form: read as of the first", () => {
    expect(readRecord(JSON.stringify({ format: RECORD, ...SN2, pushes: OLD_PUSHES }))?.relations).toEqual(ARROWS);
  });
});

describe("data of the form written now", () => {
  it("passes through as it is: the same object", () => {
    const ws = { format: WORKSPACE, version: currentForm(WORKSPACE), ...SN2, relations: ARROWS };
    expect(converted(ws, WORKSPACE)).toBe(ws);
    const record = { format: RECORD, version: currentForm(RECORD), ...SN2, relations: ARROWS };
    expect(converted(record, RECORD)).toBe(record);
  });

  it("is what Meno writes", () => {
    const page = opened(JSON.stringify({ format: WORKSPACE, version: currentForm(WORKSPACE), ...SN2, relations: ARROWS }));
    const saved = JSON.parse(workspaceText(page));
    expect(saved.version).toBe(currentForm(WORKSPACE));
    expect(saved.relations).toEqual(ARROWS);
    expect(converted(saved, WORKSPACE)).toBe(saved);
    expect(openedArrows(JSON.stringify(saved))).toEqual(ARROWS);
    const record = JSON.parse(recordText({ ...page.model, relations: page.relations }));
    expect(record.version).toBe(currentForm(RECORD));
    expect(converted(record, RECORD)).toBe(record);
  });
});

describe("data refused", () => {
  it("of a form newer than this Meno writes: saved by a newer Meno", () => {
    for (const kind of [WORKSPACE, RECORD] as const) {
      expect(inCurrentForm({ format: kind, version: currentForm(kind) + 1, ...SN2 }, kind)).toEqual({ problem: "it was saved by a newer Meno - update Meno to open it" });
    }
    expect(readWorkspace(JSON.stringify({ format: WORKSPACE, version: currentForm(WORKSPACE) + 1, ...SN2 }))).toBeNull();
    expect(readRecord(JSON.stringify({ format: RECORD, version: currentForm(RECORD) + 1, ...SN2 }))).toBeNull();
  });

  it("of no form Meno knows, or not Meno's of that kind: not read", () => {
    for (const version of [0, -1, 1.5, "2", null, Infinity]) {
      expect(inCurrentForm({ format: WORKSPACE, version, ...SN2 }, WORKSPACE)).toEqual({ problem: "it is not a workspace Meno reads" });
      expect(inCurrentForm({ format: RECORD, version, ...SN2 }, RECORD)).toEqual({ problem: "it is not a copy Meno reads" });
    }
    for (const data of [null, 7, "meno-workspace", [], { ...SN2 }, { format: RECORD, version: 1 }]) {
      expect(inCurrentForm(data, WORKSPACE)).toEqual({ problem: "it is not a workspace Meno reads" });
    }
  });
});

describe("the converter of electron-pushing arrows to relations", () => {
  it("moves each arrow as it is, reading nothing into it: what does not read is left out as the page opens", () => {
    const data = electronsAsRelations({ format: WORKSPACE, pushes: [null, { id: "x", from: 3, bend: "far" }] });
    expect(data.relations).toEqual([null, { id: "x", kind: "electrons", ends: [3, undefined], shape: { bend: "far" } }]);
  });
});
