import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { join } from "node:path";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { changeSet } from "../../../../lib/doc/document";
import { editMenuState } from "../../../../lib/doc/editMenu";
import { menuWords } from "../../../../lib/doc/stepWords";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { stepNames } from "../../../../test/stepNames";
import { createWorkspaceDocument } from "../document";
import { putDownSmiles } from "../utils/quickAddSmiles";
import { copyTakesOver, dragCopy } from "../utils/dragCopy";
import { dragSelection } from "../utils/dragSelection";
import { lineUp } from "../utils/lineUpMove";
import { connectStoreToDocument, createEditorStore } from ".";
import type { Drawn } from "./types";

// What the Edit menu says after each way of changing the page: "Undo" and what the step did, in the menus' words. Two halves: every name
// an edit is made with anywhere in the source, against the table below - so that an edit given a new name, or none, is found here and
// its words looked at - and the ways themselves, each done on a page and the menu read after it.

/** The names said as they are, begun with a capital: "Undo Add arrow". */
const AS_THEY_ARE = new Set([
  "... ...", "answer ... questions", "answer a question", "change an answer", "add Haworth ring", "add Newman projection", "add PDF", "add PDFs", "add arrow", "add arrow between atoms", "add arrow head", "add atom", "add bond",
  "add chair", "add conversation", "add cycle", "add electron arrow", "add files", "add film", "add hydrogens", "add morph", "add name", "add orbital", "add picture", "add pictures",
  "add plus", "add print frame", "add results", "add set", "add shape", "add slide", "add step", "add steps", "add structure", "add table", "add text",
  "add unpaired electron", "add wire", "align text", "bind ring", "bold", "bring to front", "change ... atoms to ...", "change 3D style",
  "change aromatic circle", "change aromatic circles", "change arrow", "change arrow between atoms", "change arrow style", "change atom", "change brackets",
  "change atom numbering", "change atom to ...", "change bond order", "change bonds' kind", "change calculation", "change charge",
  "change conversation", "change cycle", "change cycle's arrows", "change double bond", "change drawing style", "change electron arrow",
  "change line spacing", "change magnification", "change of slide", "change options", "change orbital", "change radical", "change ring junction", "change shape", "change shapes' lines",
  "change stereo", "change table", "change typeface", "choose atoms", "close results", "close text", "colour", "colour ribbon", "colour shapes' lines", "colour text",
  "colour writing", "complete without hydrogens", "compounds as a set", "conversation", "cut", "delete PDF", "delete arrow",
  "delete arrow between atoms", "delete atom", "delete atoms", "delete bond", "delete brackets", "delete conversation", "delete cycle", "delete electron arrow", "delete measurement",
  "delete molecule", "delete morph", "delete orbital", "delete picture", "delete plus", "delete print frame", "delete set", "delete sets", "delete shape", "delete slide",
  "delete step", "delete text", "delete texts", "delete wire", "delete writing", "detach text", "discard changes", "draw as chair", "draw as formula", "draw bond",
  "draw chain", "draw flat", "draw group", "draw ring", "draw template", "duplicate slide", "edit notes", "edit text", "expand PDF", "expand abbreviation", "expand text",
  "fill ring", "fill shapes", "fit frames", "flip chair", "forming bond", "fuse chair", "gather into a stack", "gather pages", "give an option its own value",
  "hide R/S", "hide atom map", "hide atom numbers", "hide chip", "hide properties", "highlight", "join as conformers", "keep configuration", "keep label as typed",
  "keep raw outputs", "keep run", "keep set in file", "keep set out of file", "lay out as a grid", "length of step", "make atom label", "make five-membered ring",
  "make one structure", "make six-membered ring", "map atoms", "mark as checked", "mark as not checked", "mark text", "measure angle",
  "measure distance", "measure torsion angle", "merge atoms", "minimize PDF", "minimize text", "motion of step", "number compounds", "open results", "open structure",
  "open text", "open texts", "open workspace", "pair conformers", "paste", "place structures", "propose answers", "put bond behind", "put bond in front",
  "put down procedure", "put mark back", "put page back", "put pages in rows", "read as a Fischer projection", "read structure",
  "regular", "remove arrow head", "remove name", "remove forming bond", "remove unpaired electron", "rename set", "render picture", "renumber atoms", "reorder slides", "reorder steps", "repeat steps", "resize conversation",
  "resize picture", "resize set", "resize shape", "resize slide", "resize text", "rewrite structure", "round shape's corners", "rub out", "run step",
  "send to back", "separate", "set ...", "set bond orders", "show R/S", "show another atom map", "show as abbreviation", "show atom map", "show properties",
  "show atom numbers", "show chip", "show frame", "show frames", "show run", "show the chair's other view", "show the page about a slide", "spread pages", "start of step",
  "stop keeping raw outputs", "stop keeping run", "stop step", "superpose", "swap groups", "swap morph", "take an option from a property", "take waters off", "tell apart by colour",
  "tell apart by paleness", "tie numbers", "treat frames as conformers",
  "treat frames as separate", "turn cycle round", "turn molecule", "turn molecules", "turn over", "turn page", "turn picture", "type text",
  "use primary style", "use secondary style", "write at brackets", "write by hand", "write count",
]);

/** The moves, all said as "Move": what was moved is seen. */
const MOVES = new Set([
  "move PDF", "move arrow", "move atom", "move conversation", "move mark", "move molecule", "move molecules", "move orbital", "move page", "move picture",
  "move plus", "move set", "move slide", "move step", "move text",
]);

/** The names said otherwise, as the menus call what was done. */
const OTHERWISE: Readonly<Record<string, string>> = {
  "clean up": "Clean-up",
  "delete selection": "Delete",
  "extend bond": "Draw bond",
  "label side": "Change label side",
  "label weight": "Change label weight",
  "make ... 3D structures": "... structures in 3D",
  "make 3D structure": "3D structure",
  "make 3D structure again": "3D structure",
  "paper of print frame": "Change paper",
  "put brackets": "Add brackets",
  "separate structures": "Separate",
  "size text": "Change text size",
  "turn selection": "Turn",
};

/** Names worked out as the edit is made, each tried below by what it gives: what is written there. */
const WORKED_OUT = new Set([
  // (a conversation's step, named by what it did as soon as that is known: lib/doc/stepWords.test, conversation/outside.test)
  "CONVERSATION_STEP",
  // (the step's own name kept, its configuration put in it)
  'step.label ?? "keep configuration"',
  // (the name it was made with kept, as its search ends)
  '(doc.gestureOnTop() === g.key && doc.history().undoLabel) || "make 3D structure"',
  // (given by the call: every call's name is in the table)
  "label",
  "name",
  "ops.GROUP_STEP",
  'step ?? (gesture != null ? gestureLabel(gesture) : "paste")',
  // (by what the gesture does, and by what the bond is made)
  "gestureLabel(gesture)",
  "bondChangeLabel(get().model.bonds.find((b) => b.id === id), patch)",
  "bondChangeLabel(bond, patch)",
]);

/** Where a drawing is put down with no name given, and so said as pasted. */
const SAID_AS_PASTED = [
  // (a paste)
  "ui/features/Workspace/clipboardActions.ts",
  // (a trial over drawings, on no page a person sees)
  "ui/features/Workspace/configuration/corpusCheck.ts",
  // (in a conversation's own step, said by it)
  "ui/features/Workspace/conversation/change.ts",
  // (the arrow of a structure let go over an arrow: in the drag's own step, named by its gesture)
  "ui/features/Workspace/utils/arrowDrop.ts",
  // (a copy dragged, named by its gesture)
  "ui/features/Workspace/utils/dragSelection.ts",
  // (a reaction step added, named by its gesture)
  "ui/features/Workspace/utils/stepPutIn.ts",
];

const said = (name: string) => (MOVES.has(name) ? "Move" : (OTHERWISE[name] ?? (AS_THEY_ARE.has(name) ? name.charAt(0).toUpperCase() + name.slice(1) : undefined)));

describe("every name an edit is made with", () => {
  const src = join(process.cwd(), "src");
  const found = stepNames(src);

  it("is in the table, and the menu says it as the table does", () => {
    expect(found.named.length).toBeGreaterThan(200);
    // (a name not here: add it, in the words a chemist would use for what was done)
    expect(found.named.filter((n) => said(n.name) === undefined)).toEqual([]);
    expect(found.named.filter((n) => menuWords(n.name) !== said(n.name))).toEqual([]);
  });

  it("is still one: no name in the table that no edit has", () => {
    const names = new Set(found.named.map((n) => n.name));
    expect([...AS_THEY_ARE, ...MOVES, ...Object.keys(OTHERWISE)].filter((n) => !names.has(n))).toEqual([]);
  });

  it("is written where the edit is made, or worked out in one of the ways known", () => {
    expect(found.workedOut.filter((w) => !WORKED_OUT.has(w.text))).toEqual([]);
  });

  it("is given for a drawing put down any way but a paste", () => {
    expect([...new Set(found.unnamed)].sort()).toEqual(SAID_AS_PASTED);
  });
});

type Page = ReturnType<typeof page>;
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  /** A ring of six carbons about (x, 0), let go of: its atoms. */
  const ring = (x: number) => {
    const atoms = Array.from({ length: 6 }, (_, k) => ({ id: k + 1, x: x + L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3), el: "C" }));
    const had = new Set(st().model.atoms.map((a) => a.id));
    st().pasteModel({ atoms, bonds: atoms.map((a, k) => ({ id: 10 + k, a: a.id, b: atoms[(k + 1) % 6].id, order: 1 as const })) } as Drawn);
    st().clearSel();
    return st().model.atoms.filter((a) => !had.has(a.id)).map((a) => a.id);
  };
  return { doc, store, st, ring };
}

// (a window to drag on)
const toWorld = (cx: number, cy: number) => ({ x: cx / 100, y: cy / 100 });
const copyKey = IS_MAC ? { key: "Alt", altKey: true } : { key: "Control", ctrlKey: true };
let fire: (type: string, x: number, more?: Record<string, unknown>) => void;
beforeEach(() => {
  const w = new EventTarget() as EventTarget & Record<string, unknown>;
  const frames = new Map<number, () => void>();
  let n = 0;
  w.requestAnimationFrame = (f: () => void) => (frames.set(++n, f), n);
  w.cancelAnimationFrame = (k: number) => void frames.delete(k);
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "boolean" ? { capture: o } : (o as AddEventListenerOptions | undefined));
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => add(type, f, opts(o));
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => take(type, f, opts(o));
  vi.stubGlobal("window", w);
  // (a second from each to the next: what glides back is there by then)
  let t = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => t);
  fire = (type, x, more = {}) => {
    t += 1000;
    w.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: 0, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, button: 0, pointerId: 1, ...more }));
    for (const [k, f] of [...frames]) {
      frames.delete(k);
      f();
    }
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The ways of changing a page: what is done, and what Undo then says. */
const WAYS: readonly [string, (p: Page) => unknown, string][] = [
  // drawing
  ["an atom put down", (p) => p.st().addAtom(0, 0, "C"), "Add atom"],
  ["a bond between two atoms", (p) => p.st().addBond(p.st().addAtom(0, 0, "C"), p.st().addAtom(L, 0, "C"), 1), "Add bond"],
  ["a chain drawn over empty space", (p) => {
    p.st().startChainAt(0, 0);
    for (let x = 0.1; x <= 3 * L; x += 0.1) p.st().updateExtend(x, 0.1);
    p.st().commitExtend();
  }, "Draw chain"],
  ["a chair from Quick Add", (p) => p.st().putChair({ x: 0, y: 0 }), "Add chair"],
  ["the chair chosen again", (p) => (p.st().putChair({ x: 0, y: 0 }), p.st().putChair({ x: 0, y: 0 })), "Show the chair's other view"],
  ["a Haworth ring from Quick Add", (p) => p.st().putHaworth({ x: 0, y: 0 }), "Add Haworth ring"],
  ["an arrow", (p) => p.st().addArrow(0, 0), "Add arrow"],
  ["a plus sign", (p) => p.st().addPlus(0, 0), "Add plus"],
  ["a bond made double", (p) => {
    const [a, b] = p.ring(0);
    p.st().updateBond(p.st().model.bonds.find((x) => [x.a, x.b].includes(a) && [x.a, x.b].includes(b))!.id, { order: 2 });
  }, "Make bond double"],
  // typing
  ["a label typed on an atom", (p) => {
    p.st().beginLabelEdit(p.ring(0)[0]);
    p.st().setLabelEditValue("N");
    p.st().commitLabelEdit("N");
  }, "Change atom to N"],
  ["a label typed on several", (p) => {
    const ids = p.ring(0);
    p.st().beginLabelEdit(ids[0], undefined, { atoms: ids.slice(0, 3) });
    p.st().setLabelEditValue("N");
    p.st().commitLabelEdit("N");
  }, "Change 3 atoms to N"],
  ["words put on the page", (p) => p.st().addCaption("Pd/C", 0, 0), "Add text"],
  // dragging
  ["a selection dragged", (p) => {
    p.st().selectStructure(p.ring(0)[0]);
    dragSelection(p.store, toWorld, { x: 0, y: 0 }, () => {});
    fire("pointermove", 3000);
    fire("pointerup", 3000);
  }, "Move"],
  ["a copy dragged, its key held at the press", (p) => {
    const [a] = p.ring(0);
    p.st().selectStructure(a);
    dragCopy(p.store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: a }, () => {});
    fire("pointermove", 3000);
    fire("pointermove", 3200);
    fire("pointerup", 3200);
  }, "Copy"],
  ["a drag turned into a copy by its key", (p) => {
    p.st().selectStructure(p.ring(0)[0]);
    dragSelection(p.store, toWorld, { x: 0, y: 0 }, () => {});
    fire("pointermove", 3000);
    fire("keydown", 3000, copyKey);
    fire("pointermove", 3100, copyKey);
    fire("pointerup", 3100, copyKey);
  }, "Copy"],
  ["a copy whose key is let go before the button: a move", (p) => {
    p.st().selectStructure(p.ring(0)[0]);
    dragSelection(p.store, toWorld, { x: 0, y: 0 }, () => {});
    fire("pointermove", 3000, copyKey);
    fire("keyup", 3000, { key: copyKey.key });
    fire("pointermove", 3100);
    fire("pointerup", 3100);
  }, "Move"],
  ["words dragged by themselves, turned into a copy", (p) => {
    const id = p.st().addCaption("Pd/C", 0, 0);
    p.st().updateCaption(id, { x: 3, y: 0, arrow: null }, "g");
    copyTakesOver(p.store, toWorld, { x: 0, y: 0 }, { kind: "caption", id }, { x: 3, y: 0 }, { clientX: 300, clientY: 0, shiftKey: false, metaKey: false, ctrlKey: true, altKey: true }, () => p.st().dropGesture(`caption:${id}:g`), () => {});
    fire("pointerup", 300, { ctrlKey: true, altKey: true });
  }, "Copy"],
  ["a structure turned by its handle", (p) => p.st().moveAtoms([{ id: p.ring(0)[0], x: 9, y: 9 }], "turn-1"), "Turn"],
  ["a structure turned over", (p) => (p.st().selectStructure(p.ring(0)[0]), p.st().turnSelectionOver("vertical")), "Turn over"],
  ["structures lined up", (p) => {
    p.ring(0);
    const [b] = p.ring(20);
    p.st().moveAtoms(p.st().model.atoms.filter((a) => a.id >= b).map((a) => ({ id: a.id, x: a.x, y: a.y + 3 })), "drag-1");
    p.st().selectAll();
    vi.stubGlobal("window", undefined);
    lineUp(p.store, "top");
  }, "Line up"],
  // pasting, and putting down
  ["a structure pasted", (p) => p.ring(0), "Paste"],
  ["a structure typed as SMILES", (p) => {
    p.st().setQuickAdd({ at: { x: 0, y: 0 }, x: 0, y: 0, within: { width: 800, height: 600 } });
    putDownSmiles(p.store, p.st().quickAdd, { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }], bonds: [] });
  }, "Add structure"],
  ["a selection deleted", (p) => (p.st().selectStructure(p.ring(0)[0]), p.st().deleteSelection()), "Delete"],
  ["a structure cut", (p) => {
    p.ring(0);
    p.st().deleteDrawn({ ...p.st().model });
  }, "Cut"],
  // cleaning up
  ["Clean-up", (p) => p.st().relayout({ change: { atoms: p.ring(0).slice(0, 1).map((id) => ({ id, x: 9, y: 9 })), bonds: [] }, labels: [], drawnOut: [] }), "Clean-up"],
  // setting
  ["an arrow's kind", (p) => p.st().setArrowForm([p.st().addArrow(0, 0)], { kind: "equilibrium" }), "Change arrow"],
  ["a charge", (p) => p.st().stepCharge(p.ring(0)[0], 1), "Change charge"],
  ["a colour", (p) => p.st().colourParts({ atoms: p.ring(0), bonds: [] }, "color", "#ff0000"), "Colour"],
  ["the drawing style", (p) => p.st().setDocumentStyle({ ...p.st().docStyle, bondLengthPt: 20 } as never), "Change drawing style"],
  ["the lines of a table", (p) => p.st().updateCaption(p.st().addCaption("a\tb", 0, 0, undefined, undefined, undefined, undefined, { grid: {} }), { grid: { lines: "all" } }), "Change table"],
  ["the size of words", (p) => p.st().updateCaptions([[p.st().addCaption("Pd/C", 0, 0), { size: 14 }]], "size text"), "Change text size"],
  // conversing
  ["what a conversation does", (p) => p.doc.actAs("conversation", changeSet("c-1", "Claude"), () => void p.st().addArrow(0, 0)), "Claude"],
];

describe("Undo after each way of changing the page", () => {
  it.each(WAYS)("%s", (_, way, words) => {
    const p = page();
    way(p);
    const at = editMenuState(p.doc.history(), { tagName: "BODY" });
    // (named, and nothing to redo: Redo grey)
    expect(at).toEqual({ undo: true, redo: false, undoName: words });
    // (and Redo by the same words, once undone)
    p.doc.undo();
    expect(editMenuState(p.doc.history(), { tagName: "BODY" })).toMatchObject({ redo: true, redoName: words });
  });
});
