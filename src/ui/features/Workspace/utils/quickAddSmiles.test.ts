import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { EditorState, Model, Molecule3D } from "../store/types";
import { namedDrawn, putDownFound, putDownGroup, putDownSmiles, whileOpen } from "./quickAddSmiles";
import { groupRead } from "./grow";
import { cardRect } from "../pageGl/conversationCard";
import { drawnFoot, freeRoomFor, pageBoxes } from "./freePlace";
import { centredAt } from "./copyPaste";
import { cycleThings, snapToCycles } from "./cycles";
import { inScope } from "../conversation/scope";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { aloneInput, labelRead } from "../../../../lib/chem/abbreviationPlace";
import { layout2D } from "../../../../lib/layout/engine";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

/** Ethanol as the plugin would give it back: three atoms in a row. */
const ethanol = (): Model => ({
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: 1.3, y: 0.75, r: 0.9, el: "C" },
    { id: 3, x: 2.6, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ],
});

const opened = (st: () => EditorState): NonNullable<EditorState["quickAdd"]> => {
  const q = { at: { x: 10, y: 5 }, x: 100, y: 100, within: { width: 800, height: 600 } };
  st().setQuickAdd(q);
  return st().quickAdd!;
};

describe("a SMILES typed in Quick Add", () => {
  it("is drawn where Quick Add was opened, once read, and Quick Add closes", () => {
    const { doc, store, st } = editor();
    const asked = opened(st);
    expect(putDownSmiles(store, asked, ethanol())).toBe(true);
    expect(st().model.atoms).toHaveLength(3);
    expect(st().quickAdd).toBeNull();
    // (undone by what was done, not as a paste)
    expect(doc.history().undoLabel).toBe("add structure");
  });

  it("is dropped with its Quick Add, the work on it let go of - and what goes wrong while it is open is told", async () => {
    const { store, st } = editor();
    const asked = opened(st);
    let left = 0;
    const forever = (signal: AbortSignal) => new Promise<Model>((_, fail) => signal.addEventListener("abort", () => (left++, fail(new Error("let go of")))));
    const reading = whileOpen(store, asked, forever);
    expect(left).toBe(0);
    opened(st);
    expect(await reading).toBeNull();
    expect(left).toBe(1);
    const again = st().quickAdd;
    expect(await whileOpen(store, again, async () => ethanol())).toEqual(ethanol());
    await expect(whileOpen(store, again, async () => Promise.reject(new Error("not read")))).rejects.toThrow("not read");
    // (stopped in its field, Quick Add left open: let go of too - and nothing of it put down, though it came just then)
    const stop = new AbortController();
    const stopped = whileOpen(store, again, forever, stop);
    stop.abort();
    expect(await stopped).toBeNull();
    expect(left).toBe(2);
    expect(await whileOpen(store, again, async () => ethanol(), stop)).toBeNull();
    expect(st().quickAdd).toBe(again);
  });

  it("is not drawn should Quick Add go while it is read - Escape, a press elsewhere, another opened", () => {
    const { store, st } = editor();
    const asked = opened(st);
    st().setQuickAdd(null);
    expect(putDownSmiles(store, asked, ethanol())).toBe(false);
    expect(st().model.atoms).toHaveLength(0);
    // (another opened meanwhile: not the one it was typed in)
    const first = opened(st);
    opened(st);
    expect(putDownSmiles(store, first, ethanol())).toBe(false);
    expect(st().model.atoms).toHaveLength(0);
  });

  it("is drawn once for an Enter pressed twice, as quick as the first: the second reading finds its Quick Add gone", () => {
    const { doc, store, st } = editor();
    const asked = opened(st);
    expect(putDownSmiles(store, asked, ethanol())).toBe(true);
    expect(putDownSmiles(store, asked, ethanol())).toBe(false);
    expect(st().model.atoms).toHaveLength(3);
    doc.undo();
    expect(st().model.atoms).toHaveLength(0);
  });
});

/** The box round a drawing's atoms, half a bond round each (as utils/freePlace `drawnFoot` takes it). */
const boxOfAtoms = (atoms: readonly { x: number; y: number }[]) => {
  const pad = NOMINAL_BOND_LENGTH / 2;
  return { x0: Math.min(...atoms.map((a) => a.x)) - pad, y0: Math.min(...atoms.map((a) => a.y)) - pad, x1: Math.max(...atoms.map((a) => a.x)) + pad, y1: Math.max(...atoms.map((a) => a.y)) + pad };
};
type B = { x0: number; y0: number; x1: number; y1: number };
const overlap = (a: B, b: B) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const middle = (b: B) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
const near = (p: { x: number; y: number }, q: { x: number; y: number }) => {
  expect(p.x).toBeCloseTo(q.x, 9);
  expect(p.y).toBeCloseTo(q.y, 9);
};

/** HCN in 3D, along z, at the page's origin. */
const hcn = {
  id: 1,
  atoms: [{ el: "H", x: 0, y: 0, z: -1.066 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 0, y: 0, z: 1.153 }],
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3 }],
  at: { x: 0, y: 0 },
} as unknown as Molecule3D;

describe("a SMILES typed in Quick Add, where something is there already", () => {
  it("is put exactly where it was asked for where that is free: nothing else on the page near it", () => {
    const { store, st } = editor();
    st().addArrow(60, 60);
    putDownSmiles(store, opened(st), ethanol());
    near(middle(boxOfAtoms(st().model.atoms)), { x: 10, y: 5 });
    expect(st().showRequest).toBeNull();
  });

  it("is put in the free room nearest, over nothing, where a structure stands at the point asked - and one undo takes it away", () => {
    const { doc, store, st } = editor();
    putDownSmiles(store, opened(st), ethanol());
    const first = boxOfAtoms(st().model.atoms);
    putDownSmiles(store, opened(st), ethanol());
    expect(st().model.atoms).toHaveLength(6);
    const second = boxOfAtoms(st().model.atoms.slice(3));
    expect(overlap(first, second)).toBe(false);
    // (nearest: just beside it, a bond apart and a grid's step at most further - not anywhere on the page)
    const off = Math.hypot(middle(second).x - 10, middle(second).y - 5);
    expect(off).toBeLessThanOrEqual(first.x1 - first.x0 + 2 * NOMINAL_BOND_LENGTH + 1e-9);
    // (brought into view, should it lie past it)
    expect(st().showRequest).not.toBeNull();
    doc.undo();
    expect(st().model.atoms).toHaveLength(3);
  });

  it("is put clear of every kind of thing on the page: an arrow, a \"+\", words, a molecule in 3D, a conversation's frame", () => {
    const style = styleOf(editor().st().docStyle);
    const foot = drawnFoot(centredAt(ethanol(), { x: 0, y: 0 }), { x: 0, y: 0 }, style);
    const things: [string, (e: ReturnType<typeof editor>) => void][] = [
      ["arrow", (e) => void e.st().addArrow(0, 0)],
      ["plus", (e) => void e.st().addPlus(0, 0)],
      ["words", (e) => void e.st().addCaption("Pd(PPh3)4, K2CO3", 0, 0)],
      ["molecule in 3D", (e) => e.store.setState({ molecules3d: [hcn] })],
      ["conversation", (e) => void e.st().addConversation({ x0: 2, y0: -20, x1: 60, y1: 20 })],
    ];
    for (const [name, put] of things) {
      const e = editor();
      put(e);
      const st = e.st();
      const taken = [...pageBoxes(st, style), ...st.conversations.map((c) => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }))];
      expect(taken.some((b) => overlap(b, foot)), name).toBe(true);
      const p = freeRoomFor(st, foot, { x: 0, y: 0 }, style);
      const box = { x0: p.x + foot.x0, y0: p.y + foot.y0, x1: p.x + foot.x1, y1: p.y + foot.y1 };
      expect(taken.some((b) => overlap(b, box)), name).toBe(false);
    }
  });
});

describe("a SMILES typed in Quick Add where a conversation's frame is", () => {
  // (a conversation's frame, empty, put down where nothing is)
  const framed = () => {
    const e = editor();
    e.st().addConversation({ x0: 0, y0: 0, x1: 24 * NOMINAL_BOND_LENGTH, y1: 14 * NOMINAL_BOND_LENGTH });
    const c = e.st().conversations[0];
    return { ...e, id: c.id, frame: { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 } };
  };
  const ask = (st: () => EditorState, at: { x: number; y: number }) => {
    st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 } });
    return st().quickAdd!;
  };

  type Room = { x0: number; y0: number; x1: number; y1: number };
  const within = (b: Room, f: Room) => b.x0 >= f.x0 - 1e-9 && b.y0 >= f.y0 - 1e-9 && b.x1 <= f.x1 + 1e-9 && b.y1 <= f.y1 + 1e-9;
  /** The atoms of what was put down last: ethanol's three. */
  const last = (st: () => EditorState) => boxOfAtoms(st().model.atoms.slice(-3));
  /** As Space pressed twice opens it: its field at `at`, the middle of the view, the pointer at `pointer` - or nowhere on the page. */
  const spaced = (st: () => EditorState, at: { x: number; y: number }, pointer?: { x: number; y: number }) => {
    st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, ...(pointer ? { aim: { at: pointer } } : {}) });
    return st().quickAdd!;
  };

  it("goes in where the chemist double-clicked inside it, exactly there: the conversation sees it, and one undo takes it out", () => {
    const { doc, store, st, frame } = framed();
    const at = { x: frame.x0 + 12, y: frame.y1 - 8 };
    putDownSmiles(store, ask(st, at), ethanol());
    near(middle(last(st)), at);
    expect(inScope(doc.getState(), { frame }).structure).toHaveLength(1);
    doc.undo();
    expect(inScope(doc.getState(), { frame }).structure).toEqual([]);
  });

  it("where something is there, or it would lie half outside, or under the card: in the frame, off the card and what is there", () => {
    const { doc, store, st, frame } = framed();
    const card = cardRect(frame)!;
    const at = { x: frame.x0 + 12, y: frame.y1 - 8 };
    putDownSmiles(store, ask(st, at), ethanol());
    for (const p of [at, { x: frame.x0 + 0.2, y: frame.y0 + 0.2 }, { x: card.x0 - 0.2, y: at.y }]) {
      const before = st().model.atoms.map((a) => ({ ...a }));
      putDownSmiles(store, ask(st, p), ethanol());
      expect(within(last(st), frame)).toBe(true);
      expect(last(st).x1).toBeLessThanOrEqual(card.x0 + 1e-9);
      for (let k = 0; k < before.length; k += 3) expect(overlap(last(st), boxOfAtoms(before.slice(k, k + 3)))).toBe(false);
    }
    expect(inScope(doc.getState(), { frame }).structure).toHaveLength(4);
  });

  it("where there is no room left in it: outside, whole, beside it", () => {
    const { doc, store, st, frame } = framed();
    doc.edit("full", (d) => ({ ...d, pictures: [{ id: 1, name: "a.png", mime: "image/png", data: "", x: (frame.x0 + frame.x1) / 2, y: (frame.y0 + frame.y1) / 2, w: frame.x1 - frame.x0 - 1, h: frame.y1 - frame.y0 - 1 }] }) as never);
    putDownSmiles(store, ask(st, middle(frame)), ethanol());
    expect(st().model.atoms).toHaveLength(3);
    expect(overlap(last(st), frame)).toBe(false);
    expect(within(last(st), { x0: frame.x0 - 10, y0: frame.y0 - 10, x1: frame.x1 + 10, y1: frame.y1 + 10 })).toBe(true);
  });

  /** As *Draw as structure* opens it on words whose middle is `words`: beside them, at `at`. */
  const besideWords = (st: () => EditorState, words: { x: number; y: number }, at: { x: number; y: number }) => {
    st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, given: "CCO", wordsAt: words, aim: { at } });
    return st().quickAdd!;
  };

  it("drawn of words that lie in the frame, goes in beside them, by the frame's side too; of words outside it, stays out; with no room, outside", () => {
    const { doc, store, st, frame } = framed();
    const words = { x: frame.x0 + 6, y: frame.y1 - 8 };
    putDownSmiles(store, besideWords(st, words, { x: words.x + 6, y: words.y }), ethanol());
    near(middle(last(st)), { x: words.x + 6, y: words.y });
    expect(inScope(doc.getState(), { frame }).structure).toHaveLength(1);
    doc.undo();
    expect(inScope(doc.getState(), { frame }).structure).toEqual([]);
    // (beside the words lies the card, or the frame's side: in the frame still, whole)
    putDownSmiles(store, besideWords(st, { x: cardRect(frame)!.x0 - 2, y: words.y }, { x: frame.x1 + 1, y: words.y }), ethanol());
    expect([within(last(st), frame), last(st).x1 <= cardRect(frame)!.x0 + 1e-9]).toEqual([true, true]);
    // (the words outside, the place beside them in the frame)
    putDownSmiles(store, besideWords(st, { x: frame.x0 - 2, y: words.y }, { x: frame.x0 + 4, y: words.y - 6 }), ethanol());
    expect(overlap(last(st), frame)).toBe(false);
    doc.edit("full", (d) => ({ ...d, pictures: [{ id: 1, name: "a.png", mime: "image/png", data: "", x: (frame.x0 + frame.x1) / 2, y: (frame.y0 + frame.y1) / 2, w: frame.x1 - frame.x0 - 1, h: frame.y1 - frame.y0 - 1 }] }) as never);
    putDownSmiles(store, besideWords(st, words, { x: words.x + 6, y: words.y }), ethanol());
    expect(overlap(last(st), frame)).toBe(false);
  });

  it("stays out where the pointer was not in the frame: the middle of the view in it alone - the conversation holds nothing more", () => {
    const { doc, store, st, frame } = framed();
    const before = inScope(doc.getState(), { frame });
    for (const asked of [() => spaced(st, middle(frame)), () => spaced(st, middle(frame), { x: frame.x0 - 5, y: 0 })]) {
      putDownSmiles(store, asked(), ethanol());
      expect(overlap(last(st), frame)).toBe(false);
      expect(inScope(doc.getState(), { frame })).toEqual(before);
    }
    // (the pointer in it, the field outside it: there, where the field stood)
    putDownSmiles(store, spaced(st, { x: frame.x0 - 12, y: -40 }, middle(frame)), ethanol());
    near(middle(last(st)), { x: frame.x0 - 12, y: -40 });
    // (the pointer in it as well: it goes in, where the field stood)
    putDownSmiles(store, spaced(st, { x: frame.x0 + 12, y: frame.y1 - 8 }, { x: frame.x0 + 3, y: frame.y0 + 3 }), ethanol());
    near(middle(last(st)), { x: frame.x0 + 12, y: frame.y1 - 8 });
  });

  it("asked for beside another conversation's frame laid over this one: in this one, clear of the other", () => {
    const { doc, store, st, frame } = framed();
    const other = { x0: frame.x0 - 30, y0: frame.y0 - 1, x1: frame.x0 + 10, y1: frame.y1 + 1 };
    doc.edit("another", (d) => ({ ...d, conversations: [...d.conversations!, { ...d.conversations![0], id: 9, ...other }] }));
    putDownSmiles(store, ask(st, { x: other.x1 + 0.3, y: frame.y1 - 5 }), ethanol());
    expect([within(last(st), frame), overlap(last(st), other)]).toEqual([true, false]);
  });

  it("a ring typed at the pointer goes in there; a compound found once its Quick Add has gone stays out", () => {
    const { doc, store, st, frame } = framed();
    const at = { x: frame.x0 + 12, y: frame.y1 - 8 };
    putDownGroup(store, spaced(st, { x: 500, y: 500 }, at), groupRead("Ph", "point", false, () => false) as never);
    expect(inScope(doc.getState(), { frame }).structure).toHaveLength(1);
    const asked = ask(st, { x: at.x, y: at.y - 10 });
    st().setQuickAdd(null);
    putDownFound(store as never, asked, ethanol(), "add ethanol", () => false);
    expect(overlap(last(st), frame)).toBe(false);
  });

  it("is put clear of the frame, never half inside it, where it was asked for just outside it", () => {
    const { store, st, frame } = framed();
    putDownSmiles(store, ask(st, { x: frame.x0 - 0.5, y: (frame.y0 + frame.y1) / 2 }), ethanol());
    expect(overlap(boxOfAtoms(st().model.atoms), frame)).toBe(false);
  });
});

describe("a SMILES typed in Quick Add at a point the chemist chose", () => {
  const style = () => styleOf(editor().st().docStyle);
  const foot = () => drawnFoot(centredAt(ethanol(), { x: 0, y: 0 }), { x: 0, y: 0 }, style());
  const things: [string, (e: ReturnType<typeof editor>) => void][] = [
    ["structure", (e) => e.st().appendModel(ethanol())],
    ["arrow", (e) => void e.st().addArrow(0, 0)],
    ["plus", (e) => void e.st().addPlus(0, 0)],
  ];
  /** All a thing takes up on the page, as one box. */
  const takenBy = (st: EditorState) => {
    const bs = pageBoxes(st, style());
    return { x0: Math.min(...bs.map((b) => b.x0)), y0: Math.min(...bs.map((b) => b.y0)), x1: Math.max(...bs.map((b) => b.x1)), y1: Math.max(...bs.map((b) => b.y1)) };
  };

  it("is kept exactly, nearer than a bond's length to a structure, an arrow or a \"+\", where it touches none", () => {
    for (const [name, put] of things) {
      const e = editor();
      put(e);
      const b = takenBy(e.st());
      const f = foot();
      // (its box a third of a bond right of the thing's)
      const at = { x: b.x1 + NOMINAL_BOND_LENGTH / 3 - f.x0, y: (b.y0 + b.y1) / 2 };
      expect(freeRoomFor(e.st(), f, at, style()), name).toBe(at);
    }
  });

  it("is moved where it touches one, and then clear of it by a bond's length", () => {
    for (const [name, put] of things) {
      const e = editor();
      put(e);
      const b = takenBy(e.st());
      const f = foot();
      const at = { x: b.x1 - 0.1 - f.x0, y: (b.y0 + b.y1) / 2 };
      const p = freeRoomFor(e.st(), f, at, style());
      expect(p, name).not.toEqual(at);
      const box = { x0: p.x + f.x0, y0: p.y + f.y0, x1: p.x + f.x1, y1: p.y + f.y1 };
      const apart = Math.max(box.x0 - b.x1, b.x0 - box.x1, box.y0 - b.y1, b.y0 - box.y1);
      expect(apart, name).toBeGreaterThanOrEqual(NOMINAL_BOND_LENGTH - 1e-9);
    }
  });

  it("stands on a slide where it was asked for on it: the slide is no thing", () => {
    const { store, st } = editor();
    st().addSlide({ x: 0, y: 0, w: 40, h: 22.5 });
    st().setQuickAdd({ at: { x: 3, y: 2 }, x: 100, y: 100, within: { width: 800, height: 600 } });
    putDownSmiles(store, st().quickAdd, ethanol());
    near(middle(boxOfAtoms(st().model.atoms)), { x: 3, y: 2 });
  });

  it("is moved clear of a structure standing on a slide, asked for over it", () => {
    const { store, st } = editor();
    st().addSlide({ x: 0, y: 0, w: 40, h: 22.5 });
    putDownSmiles(store, opened(st), ethanol());
    const first = boxOfAtoms(st().model.atoms);
    putDownSmiles(store, opened(st), ethanol());
    expect(overlap(first, boxOfAtoms(st().model.atoms.slice(3)))).toBe(false);
  });

  it("stands inside a drawn rectangle where it was asked for in it: the shape is no thing", () => {
    const { store, st } = editor();
    st().addShape({ kind: "rect", x0: -20, y0: -12, x1: 20, y1: 12 });
    st().setQuickAdd({ at: { x: 3, y: 2 }, x: 100, y: 100, within: { width: 800, height: 600 } });
    putDownSmiles(store, st().quickAdd, ethanol());
    near(middle(boxOfAtoms(st().model.atoms)), { x: 3, y: 2 });
  });

  it("is moved clear of a structure standing inside a drawn rectangle, asked for over it", () => {
    const { store, st } = editor();
    st().addShape({ kind: "rect", x0: -20, y0: -12, x1: 40, y1: 24 });
    putDownSmiles(store, opened(st), ethanol());
    const first = boxOfAtoms(st().model.atoms);
    putDownSmiles(store, opened(st), ethanol());
    expect(overlap(first, boxOfAtoms(st().model.atoms.slice(3)))).toBe(false);
  });

  it("near a catalytic cycle's line, is put on the line, as one let go there is - and stays there, touching nothing", () => {
    const { store, st } = editor();
    const r = 4 * NOMINAL_BOND_LENGTH;
    st().addCycle({ x: 0, y: 0, r });
    // (asked for half a bond inside the line, at its right)
    const at = { x: r - NOMINAL_BOND_LENGTH / 2, y: 0 };
    st().setQuickAdd({ at, x: 100, y: 100, within: { width: 800, height: 600 } });
    // (where the cycle's line takes it: its box's middle on the line - lib/chem/cycle `ontoCycle`)
    const [thing] = cycleThings(centredAt(ethanol(), at), [], styleOf(st().docStyle));
    const by = snapToCycles(st().cycles, thing.box)!;
    expect(Math.hypot(by.x, by.y)).toBeGreaterThan(0.1);
    const lined = centredAt(ethanol(), { x: at.x + by.x, y: at.y + by.y });
    putDownSmiles(store, st().quickAdd, ethanol());
    for (const [i, a] of st().model.atoms.entries()) near(a, lined.atoms[i]);
    const [put] = cycleThings(st().model, [], styleOf(st().docStyle));
    const m = middle(put.box);
    expect(Math.hypot(m.x, m.y)).toBeCloseTo(r, 6);
    expect(st().showRequest).toBeNull();
  });
});

describe("a molecule the dictionary has, typed in Quick Add", () => {
  it("is drawn from a layout made already where it is given one, not laid out again", () => {
    const laid = layout2D(aloneInput(labelRead("DMF", [])!));
    const as = (m: Model) => m.atoms.map((a) => [a.x, a.y].map((v) => Math.round(v * 1e6) / 1e6 + 0));
    const over = { ...laid, y: laid.y.map((y) => -y) };
    expect(as(namedDrawn("DMF", undefined, laid))).toEqual(as(namedDrawn("DMF")));
    expect(as(namedDrawn("DMF", undefined, over))).toEqual(as(namedDrawn("DMF")).map(([x, y]) => [x, -y + 0]));
  });

  it("is drawn out as the canvas draws its label out: its atoms, each an element, none left a label", () => {
    for (const [label, atoms, bonds] of [["DMF", 5, 4], ["Et3N", 7, 6], ["THF", 5, 5], ["PdCl2", 3, 2]] as const) {
      const m = namedDrawn(label);
      expect([label, m.atoms.length, m.bonds.length]).toEqual([label, atoms, bonds]);
      expect(m.atoms.every((a) => isElementSymbol(a.el))).toBe(true);
    }
  });

  it("is put down where Quick Add was opened, as a SMILES read is", () => {
    const { store, st } = editor();
    const asked = opened(st);
    expect(putDownSmiles(store, asked, namedDrawn("DMF"))).toBe(true);
    expect(st().model.atoms.map((a) => a.el).sort()).toEqual(["C", "C", "C", "N", "O"]);
  });
});
