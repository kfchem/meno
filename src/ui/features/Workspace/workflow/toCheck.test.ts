import "../parts/all";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, setFigureChecked, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { CompoundSource, Model, WorkflowSet } from "../store/types";
import { regionText, type CompoundRow } from "../utils/compoundSet";
import { compoundSetAdded, compoundsFilled } from "../utils/compoundSetPage";
import { atomAs, bondAs } from "../utils/figures";
import { rowCheck } from "../utils/rowCheck";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { setConnectionMaker } from "../conversation/connections";
import { scriptedModel } from "../conversation/scripted";
import type { ModelReply } from "../conversation/turn";
import { setMembers } from "./entries";
import { canWire, CAME_FROM, emptyAt, findSet, givesOf, inputOf, sourcesInto, TO_CHECK, wiredMembers } from "./flow";
import { addStep, connect } from "./model";
import { emptyIn } from "./run";
import { readWorkflow } from "./saved";

const sha = "c".repeat(64);

/**
 * Ethanol as a figure of the PDF was read: every atom read from it, about
 * naught, a bond 1 apart - its O marked unsure ("atom"), or its C-O bond
 * ("bond"), or nothing of it.
 */
function ethanol(unsure?: "atom" | "bond"): Model {
  const seen = (x: number, y: number) => ({ sha256: sha, page: 0, x, y, bond: 14.4 });
  const bonds: Model["bonds"] = [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ];
  const atoms: Model["atoms"] = [
    { id: 1, el: "C", x: -1, y: 0, r: 0.3, seen: seen(-1, 0) },
    { id: 2, el: "C", x: 0, y: 0.5, r: 0.3, seen: seen(0, 0.5) },
    { id: 3, el: "O", x: 1, y: 0, r: 0.3, seen: seen(1, 0) },
  ];
  if (unsure === "atom") atoms[2] = { ...atoms[2], unsure: { said: ["Drawn as O, or as Q"], as: atomAs(atoms[2], bonds) } };
  if (unsure === "bond") bonds[1] = { ...bonds[1], unsure: { said: ["A line here may be a double bond"], as: bondAs(bonds[1]) } };
  return { atoms, bonds };
}

/** Where compound `n` is drawn in the PDF, its number under it: nine to a page, one under the other, in the order of their numbers - the order a set of them has. */
function source(n: number, unsure?: string): CompoundSource {
  const page = Math.floor((n - 1) / 9);
  const down = 70 * ((n - 1) % 9);
  return { at: regionText(sha, page, [10, 20 + down, 60, 70 + down]), caption: regionText(sha, page, [30, 72 + down, 34, 78 + down]), label: String(n), ...(unsure ? { unsure } : {}) };
}

/**
 * Forty compounds of a PDF, numbered 1 to 40, three of them to check: 7,
 * its O read unsure; 18, its C-O bond; and 32, its number set under
 * another structure too. The rest read with certainty.
 */
const FORTY: CompoundRow[] = Array.from({ length: 40 }, (_, k) => {
  const n = k + 1;
  return { key: `row ${n}`, model: ethanol(n === 7 ? "atom" : n === 18 ? "bond" : undefined), sources: [source(n, n === 32 ? "32 also numbers a different structure (p. 5)" : undefined)] };
});

/**
 * A page with the set of a PDF's compounds filled with `rows`, and two
 * Duplicates steps: *Passed* wired from the set's own port, *Checking*
 * from its *To check*.
 */
function page(rows: readonly CompoundRow[] = FORTY): { doc: WorkspaceDocument; set: number; passed: number; checking: number } {
  const before = emptyWorkspaceDocument();
  const set = before.nextWorkflowId ?? 1;
  let doc = compoundsFilled(compoundSetAdded(before, { x: 20, y: 0 }, { name: "paper.pdf", sha256: sha }), set, rows);
  const passed = doc.nextWorkflowId!;
  doc = addStep(doc, "duplicates", 400, 0, undefined, "meno");
  const checking = doc.nextWorkflowId!;
  doc = addStep(doc, "duplicates", 400, -200, undefined, "meno");
  doc = connect(doc, { set }, passed);
  doc = connect(doc, { set, exit: TO_CHECK }, checking);
  return { doc, set, passed, checking };
}

/** The numbers of the rows that come into a step, in order. */
const numbersInto = (doc: WorkspaceDocument, step: number): string[] => (inputOf(doc, step)?.records ?? []).map((r) => r?.sources?.[0].label ?? "?");
const setOf = (doc: WorkspaceDocument, id: number): WorkflowSet => findSet(doc, id)!;
/** The atoms of the row numbered `n`. */
function rowAtoms(doc: WorkspaceDocument, set: number, n: number): number[] {
  const { structures, records } = setMembers(doc, setOf(doc, set));
  return structures[records.findIndex((r) => r?.sources?.[0].label === String(n))];
}
const all = Array.from({ length: 40 }, (_, k) => String(k + 1));
const but = (...out: string[]) => all.filter((n) => !out.includes(n));

afterEach(() => setConnectionMaker(() => null));

describe("a set of a PDF's compounds sets aside only what is unsure", () => {
  it("three unsure of forty: the three come out of To check, the thirty-seven out of the set's own port - the rows its table signs, and no others", () => {
    const { doc, set, passed, checking } = page();
    expect(numbersInto(doc, checking)).toEqual(["7", "18", "32"]);
    expect(numbersInto(doc, passed)).toEqual(but("7", "18", "32"));
    expect(inputOf(doc, passed)!.structures).toHaveLength(37);
    expect(inputOf(doc, checking)!.structures).toHaveLength(3);
    // (the table's sign goes by the same rule: these three, and why)
    const { structures, records } = setMembers(doc, setOf(doc, set));
    const signed = structures.flatMap((ids, k) => (rowCheck(doc.model, ids, records[k]?.sources ?? []) ? [records[k]!.sources![0].label] : []));
    expect(signed).toEqual(["7", "18", "32"]);
    expect(rowCheck(doc.model, rowAtoms(doc, set, 7), records[6]!.sources!)).toBe("parts of its drawing were not read with certainty");
    expect(rowCheck(doc.model, rowAtoms(doc, set, 32), records[31]!.sources!)).toBe("32 also numbers a different structure (p. 5)");
    // (both give structures drawn, each its own name on the page; one step wired from each)
    expect(givesOf(doc, { set, exit: TO_CHECK })).toBe("structures");
    expect(sourcesInto(doc, checking).map((s) => s.name)).toEqual(["To check"]);
    expect(sourcesInto(doc, passed).map((s) => s.name)).toEqual(["Compounds of paper.pdf"]);
  });

  it("moves a row the chemist answers by an edit - and only that row - out of To check, the next run's input changed with it", () => {
    const { doc, set, passed, checking } = page();
    // (7's O drawn as N: its mark goes, and so does 7)
    const o = doc.model.atoms.find((a) => rowAtoms(doc, set, 7).includes(a.id) && a.el === "O")!.id;
    const edited = { ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((a) => (a.id === o ? { ...a, el: "N" } : a)) } };
    expect(numbersInto(edited, checking)).toEqual(["18", "32"]);
    expect(numbersInto(edited, passed)).toEqual(but("18", "32"));
    // (18's marked bond made double: 18 goes too; 32's doubt is of its number, which no edit of the drawing answers)
    const bond = edited.model.bonds.find((b) => b.unsure)!.id;
    const again = { ...edited, model: { ...edited.model, bonds: edited.model.bonds.map((b) => (b.id === bond ? { ...b, order: 2 as const } : b)) } };
    expect(numbersInto(again, checking)).toEqual(["32"]);
    expect(numbersInto(again, passed)).toEqual(but("32"));
    // (an edit elsewhere in the drawing - a plain row's atom - moves nothing)
    const plain = again.model.atoms.find((a) => rowAtoms(again, set, 1).includes(a.id) && a.el === "O")!.id;
    const elsewhere = { ...again, model: { ...again.model, atoms: again.model.atoms.map((a) => (a.id === plain ? { ...a, el: "S" } : a)) } };
    expect(numbersInto(elsewhere, checking)).toEqual(["32"]);
    expect(numbersInto(elsewhere, passed)).toEqual(but("32"));
  });

  it("moves a row said to be checked against the figure, its number's doubt with it; said not to be, it is back in To check", () => {
    const { doc, set, passed, checking } = page();
    const checked = setFigureChecked(doc, rowAtoms(doc, set, 32), true);
    expect(numbersInto(checked, checking)).toEqual(["7", "18"]);
    expect(numbersInto(checked, passed)).toEqual(but("7", "18"));
    const back = setFigureChecked(checked, rowAtoms(doc, set, 32), false);
    expect(numbersInto(back, checking)).toEqual(["7", "18", "32"]);
    // (a row only part of whose atoms are said checked is not answered: 7's O still open, and marked)
    const part = setFigureChecked(doc, rowAtoms(doc, set, 7).slice(0, 2), true);
    expect(numbersInto(part, checking)).toEqual(["7", "18", "32"]);
  });

  it("gives nothing from To check once every row is answered: a step wired from it ends at once, saying nothing came in", () => {
    const { doc, set, checking } = page();
    const answered = [7, 18, 32].reduce((d, n) => setFigureChecked(d, rowAtoms(doc, set, n), true), doc);
    expect(numbersInto(answered, checking)).toEqual([]);
    expect(emptyAt(answered, { set, exit: TO_CHECK })).toBe(true);
    expect(emptyAt(answered, { set })).toBe(false);
    const step = answered.steps!.find((s) => s.id === checking)!;
    expect(emptyIn(answered, step, "meno")).toBe("Nothing came in");
    // (and none to check from the start: the set's own port gives every row, To check none)
    const sure = page(FORTY.map((r, k) => ({ ...r, model: ethanol(), sources: [source(k + 1)] })));
    expect(numbersInto(sure.doc, sure.passed)).toEqual(all);
    expect(wiredMembers(sure.doc, { set: sure.set, exit: TO_CHECK }, setOf(sure.doc, sure.set)).structures).toEqual([]);
  });

  it("wires each port once into an input, and both into one input as two sets, each row named by the port it came from", () => {
    const { doc, set, passed } = page();
    // (the same port again: nothing new)
    expect(connect(doc, { set }, passed)).toBe(doc);
    const both = connect(doc, { set, exit: TO_CHECK }, passed);
    expect(both.wires).toHaveLength(3);
    expect(canWire(doc, { set, exit: TO_CHECK }, passed)).toBe(true);
    const input = inputOf(both, passed)!;
    expect(input.structures).toHaveLength(40);
    expect(input.records.map((r) => r?.properties?.[CAME_FROM]?.value)).toEqual([...Array(37).fill("Compounds of paper.pdf"), ...Array(3).fill("To check")]);
    // (To check of a set that is not a PDF's gives nothing)
    expect(wiredMembers(doc, { set: passed, exit: TO_CHECK }, { id: passed, x0: 0, x1: 1, y0: 0, y1: 1, members: [] })).toEqual({ structures: [], records: [], molecules: [], pictures: [] });
  });

  it("keeps which port a wire comes from when saved and read back; a file saved before there was To check opens as it was, its wires from the set's own port", () => {
    const { doc, set, passed, checking } = page();
    const read = readWorkflow(JSON.parse(JSON.stringify({ sets: doc.sets, steps: doc.steps, wires: doc.wires })))!;
    expect(read.wires).toEqual(doc.wires);
    expect(read.wires.map((w) => w.from)).toEqual([{ set }, { set, exit: "check" }]);
    // (an exit no set has is read as the set's own port)
    const odd = readWorkflow({ sets: doc.sets, steps: doc.steps, wires: [{ id: 99, from: { set, exit: "other" }, to: { step: passed, port: doc.wires![0].to.port } }] })!;
    expect(odd.wires[0].from).toEqual({ set });
    // (a workspace saved before: no wire names an exit - as this one, its To check wire not yet made - and it opens as it was saved)
    const old = { ...doc, wires: doc.wires!.filter((w) => w.to.step !== checking) };
    const saving = createWorkspaceDocument();
    saving.reset({ ...saving.getState(), ...old });
    const text = workspaceText(createEditorStore(saving).getState());
    expect(JSON.parse(text).wires).toEqual([{ id: old.wires[0].id, from: { set }, to: old.wires[0].to }]);
    const opened = readWorkspace(text)!;
    expect(opened.workflow!.wires).toEqual(old.wires);
    expect(opened.workflow!.sets).toEqual(old.sets);
    expect(opened.drawn.atoms.map((a) => [a.id, a.el, a.seen, a.unsure])).toEqual(old.model.atoms.map((a) => [a.id, a.el, a.seen, a.unsure]));
    // (its wire from the set's own port: the rows that need no check)
    const reopened = { ...old, model: { ...old.model, atoms: opened.drawn.atoms, bonds: opened.drawn.bonds }, sets: opened.workflow!.sets, steps: opened.workflow!.steps, wires: opened.workflow!.wires };
    expect(numbersInto(reopened, passed)).toEqual(but("7", "18", "32"));
  });
});

describe("a conversation's change to a row of a PDF's compounds", () => {
  /** The page above in the app, with a conversation over all of it that may change the drawing, and what it is scripted to say. */
  function talking(replies: (o: number) => readonly ModelReply[]) {
    const p = page();
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), ...p.doc });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const frame = { x0: -2000, y0: -2000, x1: 2000, y1: 2000 };
    const id = store.getState().addConversation(frame)!;
    store.getState().updateConversation(id, { frame, rights: { read: true, propose: true } });
    const o = doc.getState().model.atoms.find((a) => rowAtoms(p.doc, p.set, 7).includes(a.id) && a.el === "O")!.id;
    setConnectionMaker(() => scriptedModel(replies(o)));
    return { ...p, doc, store, id };
  }
  const relabel = (o: number): ModelReply[] => [{ text: "", calls: [{ tool: "change", args: { command: "set", id: `atom:${o}`, label: "N" } }] }, { text: "Done." }];

  it("kept, moves its row out of To check as the chemist's own edit does - and only that row", async () => {
    const t = talking(relabel);
    await t.store.getState().sendToConversation(t.id, "Row 7's O is an N");
    t.store.getState().keepConversationChanges(t.id);
    const d = t.doc.getState();
    expect(numbersInto(d, t.checking)).toEqual(["18", "32"]);
    expect(numbersInto(d, t.passed)).toEqual(but("18", "32"));
  });

  it("discarded, leaves its row in To check, all as it was", async () => {
    const t = talking(relabel);
    const before = t.doc.getState().model;
    await t.store.getState().sendToConversation(t.id, "Row 7's O is an N");
    expect(t.store.getState().discardConversationChanges(t.id)).toBe("dropped");
    const d = t.doc.getState();
    expect(d.model).toEqual(before);
    expect(numbersInto(d, t.checking)).toEqual(["7", "18", "32"]);
    expect(numbersInto(d, t.passed)).toEqual(but("7", "18", "32"));
  });
});
