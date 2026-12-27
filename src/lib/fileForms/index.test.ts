/**
 * Saved data brought to the form this Meno writes as it is opened (docs/FILE-IO.md, *Files saved by earlier builds*). For each
 * converter, a small file of the form before it, written here by hand, is converted and opened with what it held intact. A file of
 * the form written now passes through as it is; one of a newer form, or of no form Meno knows, is refused with a plain reason.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { currentForm, FORMS, inCurrentForm, RECORD, WORKSPACE, type Converter, type SavedData, type Step } from "./index";
import { arrangementsUntold } from "./arrangementsUntold";
import { arrowsDrawnOut } from "./arrowsDrawnOut";
import { cageCentresMarked } from "./cageCentresMarked";
import { electronsAsRelations } from "./electronsAsRelations";
import { electronsOfMetals } from "./electronsOfMetals";
import { conformersAsked } from "./conformersAsked";
import { conformersShownAsSaved } from "./conformersShownAsSaved";
import { conversationToolsAsOneTable } from "./conversationToolsAsOneTable";
import { groupsBoundAsDrawn } from "./groupsBoundAsDrawn";
import { mapsOfEarlierForm } from "./mapsOfEarlierForm";
import { numbersAsKinds } from "./numbersAsKinds";
import { pairsLentToMetals } from "./pairsLentToMetals";
import { valuesToRead } from "./valuesToRead";
import { callSaid } from "../../ui/features/Workspace/conversation/said";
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

/**
 * A conversation as a file of the third form kept it: what its model asked for by the tools then - a piece put down, a step added and
 * wired, a step's options set, a bond drawn anew where it is - and the row of each answer.
 */
const OLD_CALLS = [
  { tool: "put_structure", args: { smiles: "CCOC(C)=O" } },
  { tool: "put_arrow" },
  { tool: "put_plus", args: {} },
  { tool: "put_text", args: { name: "Notes", text: "Esterified" } },
  { tool: "add_step", args: { kind: "Energy window", by: "meno" } },
  { tool: "wire", args: { from: "set:3", to: "step:7" } },
  { tool: "set_options", args: { step: "step:7", options: { window: 7 } } },
  { tool: "change", args: { id: "bond:8", drawn: "wedge", narrow: "atom:1" } },
  { tool: "change", args: { id: "atom:3", label: "NH2" } },
  { tool: "read", args: { id: "structure:1" } },
];
const OLD_CONVERSATION = {
  x0: -10,
  y0: -10,
  x1: 60,
  y1: 40,
  rights: { read: true, propose: true },
  said: [
    { by: "person", text: "Draw the ester and set it up", at: 1 },
    { by: "model", text: "", calls: OLD_CALLS, at: 2 },
    { by: "tool", tool: "put_structure", ok: true, answer: { id: "structure:9", atoms: ["atom:9", "atom:10"] }, things: ["structure:9"], at: 3 },
    { by: "tool", tool: "put_arrow", ok: true, answer: { id: "arrow:1" }, at: 4 },
    { by: "tool", tool: "set_options", ok: false, answer: "There is no such object", at: 5 },
    { by: "tool", tool: "change", ok: true, answer: { id: "bond:8", drawn: "wedge", narrow: "atom:1" }, at: 6 },
    { by: "tool", tool: "read", ok: true, answer: { smiles: "CCO" }, things: ["structure:1"], at: 7 },
    { by: "model", text: "Done.", at: 8 },
  ],
  sent: [],
};
/** The same calls, as the seven tools say them now. */
const CALLS_NOW = [
  { tool: "put", args: { what: "structure", smiles: "CCOC(C)=O" } },
  { tool: "put", args: { what: "arrow" } },
  { tool: "put", args: { what: "plus" } },
  { tool: "put", args: { what: "text", name: "Notes", text: "Esterified" } },
  { tool: "put", args: { what: "step", kind: "Energy window", by: "meno" } },
  { tool: "put", args: { what: "wire", from: "set:3", to: "step:7" } },
  { tool: "change", args: { command: "set", id: "step:7", options: { window: 7 } } },
  { tool: "change", args: { command: "set", id: "bond:8", drawn: "wedge", narrow: "atom:1" } },
  { tool: "change", args: { command: "set", id: "atom:3", label: "NH2" } },
  { tool: "read", args: { id: "structure:1" } },
];

describe("a workspace of the third form, its conversations' tools those of before the one table", () => {
  it("opens with what each model asked for said by the seven tools - each call, and the row of each answer - the rest as it was", () => {
    const saved = { format: WORKSPACE, version: 3, ...SN2, relations: ARROWS, conversations: [OLD_CONVERSATION] };
    const data = converted(saved, WORKSPACE);
    expect(data.version).toBe(currentForm(WORKSPACE));
    expect(data.relations).toBe(ARROWS);
    const page = opened(JSON.stringify(saved));
    const said = page.conversations![0].said;
    expect(said.flatMap((s) => (s.by === "model" && s.calls ? s.calls : []))).toEqual(CALLS_NOW);
    expect(said.flatMap((s) => (s.by === "tool" ? [s.tool] : []))).toEqual(["put", "put", "change", "change", "read"]);
    // (each row of what was said, and each answer, as it was: none left out)
    expect(said.map((s) => s.at)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(said.find((s) => s.at === 3)).toEqual({ ...OLD_CONVERSATION.said[2], tool: "put" });
    // (and so the exchange says what each did, as it did when it was saved)
    expect(CALLS_NOW.map(callSaid)).toEqual([
      "Put down CCOC(C)=O",
      "Put down an arrow",
      'Put down a "+"',
      "Put down a text, Notes",
      "Added a step: Energy window",
      "Wired a set to a step",
      "Set a step's options",
      "Drew a bond as a wedge",
      "Labelled an atom NH2",
      "Read a structure in the frame",
    ]);
    // (saved again: in the form written now, passing through as it is)
    const again = JSON.parse(workspaceText(page));
    expect(again.version).toBe(currentForm(WORKSPACE));
    expect(converted(again, WORKSPACE)).toBe(again);
    expect(again.conversations[0].said[1].calls).toEqual(CALLS_NOW);
  });

  it("of the first form: converted through every form between", () => {
    const page = opened(JSON.stringify({ format: WORKSPACE, ...SN2, pushes: OLD_PUSHES, conversations: [OLD_CONVERSATION] }));
    expect(page.relations).toEqual(ARROWS);
    expect(page.conversations![0].said[1]).toMatchObject({ by: "model", calls: CALLS_NOW });
  });

  it("is converted on a copy: the data given is left as it was", () => {
    const saved = { format: WORKSPACE, version: 3, ...SN2, conversations: [OLD_CONVERSATION] };
    const before = structuredClone(saved);
    converted(saved, WORKSPACE);
    expect(saved).toEqual(before);
  });
});

/** HO- and bromomethane as a file of the fourth form keeps them where an atom map numbers them: each map number shown, the C's as a locant would have it. */
const SN2_MAPPED_4 = {
  format: WORKSPACE,
  version: 4,
  atoms: [
    { id: 1, x: -3, y: 0, el: "O", charge: -1, map: 1 },
    { id: 2, x: 0, y: 0, el: "C", map: 2, mapText: { base: "4a" } },
    { id: 3, x: 1.5, y: 0, el: "Br" },
  ],
  bonds: SN2.bonds,
};

describe("a workspace of the fourth form, its map numbers shown wherever an atom had one", () => {
  it("opens with each map number shown as a plain number, on the atoms that had one - the kind kept, as saved again", () => {
    const data = converted(SN2_MAPPED_4, WORKSPACE);
    expect(data.version).toBe(currentForm(WORKSPACE));
    expect(data.atoms).toEqual([
      { id: 1, x: -3, y: 0, el: "O", charge: -1, map: 1, numberShown: "map" },
      { id: 2, x: 0, y: 0, el: "C", map: 2, numberShown: "map" },
      { id: 3, x: 1.5, y: 0, el: "Br" },
    ]);
    const page = opened(JSON.stringify(SN2_MAPPED_4));
    expect(page.model.atoms.map((a) => [a.numberShown ?? null, a.numberText?.base ?? null])).toEqual([["map", "1"], ["map", "2"], [null, null]]);
    // (saved again: the form written now, the kind kept, the number as written not - and opened again the same)
    const again = JSON.parse(workspaceText(page));
    expect(again.version).toBe(currentForm(WORKSPACE));
    expect(converted(again, WORKSPACE)).toBe(again);
    expect(again.atoms.map((a: { numberShown?: string; numberText?: unknown; mapText?: unknown }) => [a.numberShown ?? null, a.numberText ?? null, a.mapText ?? null])).toEqual([["map", null, null], ["map", null, null], [null, null, null]]);
    expect(workspaceText(opened(JSON.stringify(again)))).toBe(workspaceText(page));
  });

  it("is converted on a copy: the data given is left as it was", () => {
    const before = structuredClone(SN2_MAPPED_4);
    converted(SN2_MAPPED_4, WORKSPACE);
    expect(SN2_MAPPED_4).toEqual(before);
  });
});

describe("the converter of atom numbers to kinds", () => {
  it("shows each drawn atom's map number, and takes what stood in a number's place off atoms, molecules in 3D and maps - reading nothing else", () => {
    const data = numbersAsKinds({
      format: WORKSPACE,
      atoms: [{ id: 1, map: 3, mapText: { base: "4a" } }, { id: 2, map: 0 }, { id: 3, mapText: { base: "1'" } }, null, 7],
      molecules3d: [{ id: 1, atoms: [], mapTexts: [[3, { base: "4a" }]] }, { id: 2 }, null],
      arrows: [{ id: 1, atomMap: { maps: [], texts: [null, { base: "4a" }], own: [0] } }, { id: 2 }, "x"],
      structureMaps: [{ map: { maps: [], texts: [] } }, { map: 5 }, null],
    });
    expect(data).toEqual({
      format: WORKSPACE,
      atoms: [{ id: 1, map: 3, numberShown: "map" }, { id: 2, map: 0 }, { id: 3 }, null, 7],
      molecules3d: [{ id: 1, atoms: [] }, { id: 2 }, null],
      arrows: [{ id: 1, atomMap: { maps: [], own: [0] } }, { id: 2 }, "x"],
      structureMaps: [{ map: { maps: [] } }, { map: 5 }, null],
    });
    expect(numbersAsKinds({ format: RECORD })).toEqual({ format: RECORD });
  });
});

describe("the converter of a mapped arrow to one with its own map", () => {
  // (a double bond with the configuration it keeps and its label, in a structure no map is of, on the page of a mapped arrow)
  const saved = {
    format: WORKSPACE,
    version: 7,
    atoms: [{ id: 1, el: "C", x: 0, y: 0, map: 1 }, { id: 2, el: "C", x: 9, y: 0 }, { id: 3, el: "C", x: 10, y: 1, label: "R" }, { id: 4, el: "C", x: 11, y: 0 }, { id: 5, el: "C", x: 12, y: 1 }],
    bonds: [{ id: 6, a: 2, b: 3, order: 1 }, { id: 7, a: 3, b: 4, order: 2, config: { set: { refs: [2, 5], cis: false } } }, { id: 8, a: 4, b: 5, order: 1 }],
    arrows: [null, 7, { id: 1, x: 0, y: 0 }, { id: 2, atomMap: { maps: [] } }],
  };

  it("marks a page and a copy that have one for the page to go through, and touches nothing else", () => {
    for (const [kind, version] of [[WORKSPACE, 7], [RECORD, 5]] as const) {
      const given = { ...saved, format: kind, version };
      const before = structuredClone(given);
      expect(converted(given, kind)).toEqual({ ...before, version: currentForm(kind), mapsOfEarlierForm: true });
      expect(given).toEqual(before);
    }
  });

  it("leaves one with no mapped arrow as it is, a map between structures and one of the form written now too", () => {
    for (const arrows of [undefined, [], [{ id: 1 }, { id: 2, atomMap: null }], "x"]) expect(mapsOfEarlierForm({ ...saved, arrows })).toEqual({ ...saved, arrows });
    expect(mapsOfEarlierForm({ format: RECORD, structureMaps: [{ map: { maps: [] } }] })).toEqual({ format: RECORD, structureMaps: [{ map: { maps: [] } }] });
    const now = { ...saved, version: currentForm(WORKSPACE) };
    expect(converted(now, WORKSPACE)).toBe(now);
  });
});

describe("a page and a copy saved while words drew their arrow out", () => {
  const saved = { atoms: [], bonds: [], arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 4 }], captions: [null, 7, { id: 1, text: "3a", x: 9, y: 9 }, { id: 2, text: "H2, Pd/C", x: 0, y: 1, arrow: 1 }] };

  it("are marked for the page to go through where words are an arrow's, and nothing else is touched", () => {
    for (const [kind, version] of [[WORKSPACE, 7], [RECORD, 5]] as const) {
      const given = { ...saved, format: kind, version };
      const before = structuredClone(given);
      expect(converted(given, kind)).toEqual({ ...before, version: currentForm(kind), arrowsDrawnOut: true });
      expect(given).toEqual(before);
      const now = { ...saved, format: kind, version: currentForm(kind) };
      expect(converted(now, kind)).toBe(now);
    }
  });

  it("are left as they are where no words are an arrow's", () => {
    for (const captions of [undefined, [], [{ id: 1, text: "3a" }, { id: 2, arrow: null }], "x"]) expect(arrowsDrawnOut({ ...saved, captions })).toEqual({ ...saved, captions });
  });
});

describe("a page and a copy saved before a slide could have steps", () => {
  const slides = [{ id: 1, x: 0, y: 0, w: 32, h: 18 }, { id: 2, x: 40, y: 0, w: 21, h: 29.7, paper: { size: "A4" } }];
  const saved = { atoms: [{ id: 1, el: "O", x: 0, y: 0 }], bonds: [], slides };

  it("are read as they are, and the page opens with its slides as they were: each shows all of itself, come to by a move", () => {
    for (const kind of [WORKSPACE, RECORD] as const) {
      const given = { ...saved, format: kind, version: currentForm(kind) };
      const before = structuredClone(given);
      expect(converted(given, kind)).toEqual(before);
    }
    const page = readWorkspace(JSON.stringify({ ...saved, pictures: [], format: WORKSPACE, version: currentForm(WORKSPACE) }));
    expect(page?.drawn.slides?.map((s) => [s.w, s.h, s.steps, s.change])).toEqual([[32, 18, undefined, undefined], [21, 29.7, undefined, undefined]]);
  });
});

describe("a copy of the second form, its map numbers shown", () => {
  it("reads with each map number shown as a plain number", () => {
    const saved = { ...SN2_MAPPED_4, format: RECORD, version: 2 };
    expect(converted(saved, RECORD).version).toBe(currentForm(RECORD));
    expect(readRecord(JSON.stringify(saved))?.atoms.map((a) => a.numberShown ?? null)).toEqual(["map", "map", null]);
  });
});

describe("the converter of a conversation's tools to the one table", () => {
  it("moves each call as it is, reading nothing into it: what is no call, or names no tool of before, left as it was", () => {
    const strays = [null, 7, "put_arrow", { tool: "put_arrow", args: [1] }, { tool: "toString" }, { tool: "look", args: { names: true } }, { args: {} }];
    const data = conversationToolsAsOneTable({ format: WORKSPACE, conversations: [null, 3, { said: "x" }, { said: [null, { by: "model", calls: strays, text: "", at: 1 }, { by: "tool", tool: "constructor", at: 2 }] }] });
    expect(data.conversations).toEqual([null, 3, { said: "x" }, { said: [null, { by: "model", calls: strays, text: "", at: 1 }, { by: "tool", tool: "constructor", at: 2 }] }]);
    // (what it puts, or how it changes, said once, whatever the old arguments held of that name)
    const once = conversationToolsAsOneTable({ conversations: [{ said: [{ by: "model", calls: [{ tool: "put_plus", args: { what: "minus" } }, { tool: "change", args: { command: "rewrite", id: "atom:1" } }] }] }] });
    expect((once.conversations as { said: { calls: unknown[] }[] }[])[0].said[0].calls).toEqual([
      { tool: "put", args: { what: "plus" } },
      { tool: "change", args: { command: "set", id: "atom:1" } },
    ]);
    expect(conversationToolsAsOneTable({ format: WORKSPACE })).toEqual({ format: WORKSPACE });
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

describe("a converter that cannot read what a file holds", () => {
  // (each converter there is, by the step it is in: a step of several has each of them run alone)
  const each = ([WORKSPACE, RECORD] as const).flatMap((kind) => FORMS[kind].converters.flatMap((step, k) => [step].flat().map((c) => [kind, c.name, k, c] as const)));
  /** What `then` gives, the converter `c` of `kind`, in its step at `k`, throwing. */
  function throwing<T>(kind: typeof WORKSPACE | typeof RECORD, k: number, c: Converter, then: () => T): T {
    const converters = FORMS[kind].converters as Step[];
    const was = converters[k];
    const thrown: Converter = () => {
      throw new Error("not read");
    };
    converters[k] = [was].flat().map((own) => (own === c ? thrown : own));
    try {
      return then();
    } finally {
      converters[k] = was;
    }
  }

  it.each(each)("%s, %s: the file opens with it as it was, the others run, and it is said", (kind, _name, k, c) => {
    const saved = { format: kind, ...SN2 };
    throwing(kind, k, c, () => {
      expect(inCurrentForm(saved, kind)).toMatchObject({ data: { version: currentForm(kind) }, unread: 1 });
      const text = JSON.stringify({ ...saved, pushes: OLD_PUSHES });
      const [read, model] = kind === WORKSPACE ? ((w) => [w, w?.drawn] as const)(readWorkspace(text)) : ((r) => [r, r] as const)(readRecord(text));
      expect(model?.atoms.map((a) => a.el)).toEqual(["O", "C", "Br"]);
      expect(read?.leftOut).toEqual({ earlier: 1 });
      // (the arrows moved by their own converter, before or after it, unless it is that one)
      expect(model?.relations).toEqual(c === electronsAsRelations ? undefined : ARROWS);
    });
  });

  it("asks each thing once, and what version 0.1.37 wrote in the order written down", () => {
    for (const [kind, from] of [[WORKSPACE, 5], [RECORD, 3]] as const) {
      const all = FORMS[kind].converters.flat();
      expect(new Set(all).size).toBe(all.length);
      expect(FORMS[kind].converters.slice(from - FORMS[kind].first)).toEqual([[cageCentresMarked, groupsBoundAsDrawn, electronsOfMetals, pairsLentToMetals, valuesToRead], arrangementsUntold, [mapsOfEarlierForm, arrowsDrawnOut, conformersAsked, conformersShownAsSaved]]);
      // (neither form of a page nor of a copy is a new one for it)
      expect(currentForm(kind)).toBe(from + 3);
    }
  });

  it("does not run for a file of the form after it", () => {
    for (const [kind, , k, c] of each) throwing(kind, k, c, () => expect(inCurrentForm({ format: kind, version: FORMS[kind].first + k + 1, ...SN2 }, kind)).not.toHaveProperty("unread"));
  });
});

describe("the converter of electron-pushing arrows to relations", () => {
  it("moves each arrow as it is, reading nothing into it: what does not read is left out as the page opens", () => {
    const data = electronsAsRelations({ format: WORKSPACE, pushes: [null, { id: "x", from: 3, bend: "far" }] });
    expect(data.relations).toEqual([null, { id: "x", kind: "electrons", ends: [3, undefined], shape: { bend: "far" } }]);
  });
});
