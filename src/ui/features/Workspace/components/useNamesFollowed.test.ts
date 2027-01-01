/** The names on the page following their structures: when they are asked, and how they are written (components/useNamesFollowed). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { NamesWritten } from "../../../../lib/chem/names/write";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { keyOf } from "../utils/nameFollows";
import { busyIn, followNames, NAME_RESTS_MS } from "./useNamesFollowed";

const OPTS = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const atom = (id: number, x: number): Atom => ({ id, x, y: id % 2 ? 0 : 0.5, el: "C", r: 0 });
const bond = (id: number, a: number, b: number): Bond => ({ id, a, b, order: 1, stereo: "none" });
const ALKANES = ["methane", "ethane", "propane", "butane", "pentane", "hexane", "heptane", "octane in several words"];
/** By the number of its atoms; a chain of six has none. */
/** Whether a structure has a name of its class too, given first: one of five atoms has none. */
let two = false;
const nameOf = (p: Model): NamesWritten => (p.atoms.length === 6 ? { none: "Meno does not name this yet." } : { names: [...(p.atoms.length === 5 ? [] : [{ name: `class ${p.atoms.length}`, preferred: false, kind: "class" as const }]).slice(0, two ? 1 : 0), { name: ALKANES[p.atoms.length - 1], preferred: true, kind: "systematic" }] });

/** Propane (1-3) with its name, and a methane (9) well away with none; `asked` has the sizes of what was asked. */
const page = ({ busy = () => false, slow = 0, text = "propane", of }: { busy?: () => boolean; slow?: number; text?: string; of?: string } = {}) => {
  const doc = createWorkspaceDocument();
  const model = { atoms: [atom(1, 0), atom(2, 1), atom(3, 2), atom(9, 20)], bonds: [bond(1, 1, 2), bond(2, 2, 3)] };
  doc.reset({ ...doc.getState(), nextId: 10, model, nextCaptionId: 2, captions: [{ id: 1, x: 1, y: -1, text, of: { atom: 1 }, name: { of: of ?? keyOf(model, 1) } }] });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const asked: number[][] = [];
  const signals: AbortSignal[] = [];
  const ask = async (parts: readonly Model[], signal: AbortSignal) => {
    signals.push(signal);
    asked.push(parts.map((p) => p.atoms.length));
    if (slow) await new Promise((r) => setTimeout(r, slow));
    return parts.map(nameOf);
  };
  const stop = followNames(doc, { ask, busy });
  return { doc, st: () => store.getState(), asked, signals, stop, text: () => doc.getState().captions![0].text, behind: () => doc.getState().captions![0].name!.of !== keyOf(doc.getState().model, 1) };
};
type On = ReturnType<typeof page>;
/** An atom more at the end of the chain. */
const grow = (p: On) => {
  const atoms = p.st().model.atoms.filter((a) => a.id !== 9);
  const end = atoms[atoms.length - 1];
  p.st().addAtomBonded(end.id, end.x + 1, 0.5 - end.y);
};
const rested = (ms = NAME_RESTS_MS + 1) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  two = false;
});
afterEach(() => void vi.useRealTimers());

describe("a name on the page", () => {
  it("is the new structure's once the chemist has stopped: one ask for five edits 100 ms apart, the old one standing until then", async () => {
    const p = page();
    await rested();
    for (let i = 0; i < 4; i++) {
      grow(p);
      await rested(100);
      expect(p.text()).toBe("propane");
    }
    await rested();
    expect([p.text(), p.asked]).toEqual(["heptane", [[7]]]);
    p.stop();
  });

  it("is not asked where the compound is the same: moved, or something else drawn", async () => {
    const p = page();
    p.doc.edit("move atom", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x + 3 })) } }));
    await rested();
    p.st().addAtomBonded(9, 21, 0);
    await rested();
    expect([p.text(), p.asked]).toEqual(["propane", []]);
    p.stop();
  });

  it("is not asked while a press is held", async () => {
    let held = true;
    const p = page({ busy: () => held });
    grow(p);
    await rested(2000);
    expect([p.text(), p.asked]).toEqual(["propane", []]);
    held = false;
    await rested();
    expect(p.text()).toBe("butane");
    p.stop();
  });

  it("is never that of a structure drawn on meanwhile: an answer on its way is dropped", async () => {
    const p = page({ slow: 500 });
    const texts = new Set<string>();
    p.doc.subscribe(() => texts.add(p.text()));
    grow(p);
    await rested(400);
    grow(p);
    await rested(1000);
    expect([[...texts], p.asked, p.signals.map((g) => g.aborted)]).toEqual([["propane", "pentane"], [[4], [5]], [true, false]]);
    p.stop();
  });

  it("is written no more once the page is closed", async () => {
    const p = page({ slow: 500 });
    grow(p);
    await rested(400);
    p.stop();
    await rested(1000);
    expect(p.text()).toBe("propane");
  });

  it("is empty where there is none, its place kept, and comes again", async () => {
    const p = page();
    for (let i = 0; i < 3; i++) grow(p);
    await rested();
    expect([p.text(), p.doc.getState().captions!.length, p.behind()]).toEqual(["", 1, false]);
    grow(p);
    await rested();
    expect([p.text(), p.behind()]).toEqual(["heptane", false]);
    p.stop();
  });

  it("is no step: undo takes back the edit alone with the name of then in the same moment, and redo is kept; nothing is asked twice", async () => {
    const p = page();
    for (let i = 0; i < 2; i++) {
      grow(p);
      await rested();
    }
    expect([p.text(), p.asked]).toEqual(["pentane", [[4], [5]]]);
    const back: string[] = [];
    for (let i = 0; i < 2; i++) {
      p.doc.undo();
      back.push(p.text());
    }
    expect(back).toEqual(["butane", "propane"]);
    await rested();
    for (let i = 0; i < 2; i++) {
      p.doc.redo();
      back.push(p.text());
    }
    expect(back.slice(2)).toEqual(["butane", "pentane"]);
    await rested();
    expect(p.asked).toHaveLength(2);
    p.stop();
  });

  it("gone back to where no name was asked, is there at once where it is known", async () => {
    const p = page();
    grow(p);
    grow(p);
    await rested();
    p.doc.undo();
    await rested();
    expect([p.text(), p.asked]).toEqual(["butane", [[5], [4]]]);
    // (drawn on from propane again, butane passed by: its name is had)
    p.doc.undo();
    grow(p);
    grow(p);
    await rested();
    p.doc.undo();
    expect(p.text()).toBe("butane");
    grow(p);
    await rested();
    expect([p.text(), p.asked.length]).toEqual(["pentane", 2]);
    p.stop();
  });

  it("leaves the document as saved as it was", async () => {
    const p = page();
    grow(p);
    p.doc.markSaved();
    await rested();
    expect([p.text(), p.doc.history().dirty]).toEqual(["butane", false]);
    p.stop();
  });

  it("opened, stands as it was saved; one of another structure is asked", async () => {
    const same = page({ text: "n-propane" });
    await rested();
    expect([same.text(), same.asked]).toEqual(["n-propane", []]);
    same.stop();
    const other = page({ text: "ethane", of: "another" });
    await rested(1);
    expect([other.text(), other.asked, other.doc.history().dirty]).toEqual(["propane", [[3]], false]);
    other.stop();
  });

  it("keeps the edge towards its structure, and a look given to all of it", async () => {
    const p = page();
    p.st().updateCaption(1, { marks: [{ from: 0, to: 7, color: "#ff0000" }] });
    grow(p);
    const { y } = p.doc.getState().captions![0];
    await rested();
    const [c] = p.doc.getState().captions!;
    expect([c.text, c.marks, c.y]).toEqual(["butane", [{ from: 0, to: 6, color: "#ff0000" }], expect.closeTo(y, 6)]);
    p.stop();
  });

  it("grows away from its structure, in lines: the first stays where it was", async () => {
    const p = page();
    p.st().updateCaption(1, { width: 4 });
    const lines = () => [...new Set(wordsSet(p.doc.getState().captions![0], OPTS, labelSetOf(OPTS)).items.map((t) => t.y))].sort((a, b) => b - a);
    for (let i = 0; i < 5; i++) grow(p);
    const [was] = lines();
    await rested();
    expect([p.text(), lines().length > 1, lines()[0]]).toEqual(["octane in several words", true, expect.closeTo(was, 6)]);
    p.stop();
  });
});

it("the page is busy while a label or words are typed, and not at rest", () => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), nextId: 10, model: { atoms: [atom(1, 0), atom(2, 1)], bonds: [bond(1, 1, 2)] } });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  expect(busyIn(store)).toBe(false);
  store.getState().beginLabelEdit(1);
  expect(busyIn(store)).toBe(true);
  store.getState().cancelLabelEdit();
  expect(busyIn(store)).toBe(false);
  store.getState().setCaptionEdit({ id: null, at: { x: 0, y: 0 } });
  expect(busyIn(store)).toBe(true);
  store.getState().setCaptionEdit(null);
  expect(busyIn(store)).toBe(false);
});

describe("a name that is not the one given first", () => {
  const kindOf = (p: On) => p.doc.getState().captions![0].name!.kind;
  const put = (p: On, kind?: "class" | "systematic") => p.doc.reset({ ...p.doc.getState(), captions: p.doc.getState().captions!.map((c) => ({ ...c, name: { ...c.name!, ...(kind ? { kind } : {}) } })) });

  it("goes on being of its kind as the structure is edited, and the first goes on being the first", async () => {
    two = true;
    for (const [kind, name] of [["systematic", "butane"], [undefined, "class 4"]] as const) {
      const p = page();
      put(p, kind);
      grow(p);
      await rested();
      expect([p.text(), kindOf(p)]).toEqual([name, kind]);
      p.stop();
    }
  });

  it("is the first where the structure has none of its kind, and of its kind again where it has", async () => {
    two = true;
    const p = page();
    put(p, "class");
    grow(p);
    await rested();
    expect(p.text()).toBe("class 4");
    grow(p);
    await rested();
    expect([p.text(), kindOf(p), p.behind()]).toEqual([ALKANES[4], "class", false]);
    p.doc.undo();
    expect([p.text(), kindOf(p)]).toEqual(["class 4", "class"]);
    p.stop();
  });
});
