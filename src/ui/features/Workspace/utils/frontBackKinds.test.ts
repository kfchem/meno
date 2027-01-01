import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { levelParts } from "../../../../lib/chem/levelledPicture";
import { ACS_1996 } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { drawingLayout } from "../fileActions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, EditorState } from "../store/types";
import { readRecord, recordText } from "./copyPaste";
import { levelOfThing, nameOf, structuresHeld, thingsOrdered, underneath, chosenNames, type ChosenThings, type OrderedKind, type OrderedThing } from "./pageOrder";
import { readWorkspace, workspaceText } from "./workspace";

const water = (n: number) => ({ atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.76, y: 0.59, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 40 + n, y: 0 } });
const at = (id: number, x: number, y: number, more: object = {}) => ({ id, x, y, r: 0.9, el: "C", ...more });
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1, stereo: "none" });
const unit = { id: 900, type: "SRU", label: "n" };

/**
 * A page with each kind of thing that lies on it: a chain with a repeat unit in brackets, an ion in brackets with its charge at their
 * corner, an arrow with two heads and words over it, an electron arrow with a level of its own to be given, two lobes free on the page, a
 * "+", a cycle, writing by a pen and a marker, a picture, a PDF, a text and a molecule in 3D.
 */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().pasteModel({
    atoms: [at(1, 0, 0), at(2, 1.4, 0.8, { sgroups: [unit] }), at(3, 2.8, 0, { sgroups: [unit] }), at(4, 4.2, 0.8), at(5, 10, 0, { el: "N", charge: 1 })],
    bonds: [bond(6, 1, 2), bond(7, 2, 3), bond(8, 3, 4)],
    relations: [
      { id: 1, kind: "electrons", ends: [{ atom: 1 }, { atom: 4 }], color: "#101010" },
      { id: 2, kind: "orbital", ends: [], at: { x: 20, y: 9 }, shape: { form: "p" }, color: "#111111" },
    ],
    pluses: [{ id: 1, x: 6, y: -4 }],
    arrows: [{ id: 1, x: 0, y: -4, length: 4, angle: 0, color: "#161616", branches: [{ leaves: 0.4, to: { along: 1, across: -7 } }] }],
    captions: [{ id: 1, x: 2, y: -3.4, text: "words", arrow: 1, side: "over" }],
    shapes: [
      { id: 1, kind: "brackets", x0: 9, y0: -1, x1: 11, y1: 1, stroke: "#121212", around: [5] },
      { id: 2, kind: "rect", x0: -2, y0: -2, x1: 3, y1: 2, fill: "#ffe08a" },
    ],
    inks: [
      { id: 1, pen: "pen", width: 1, color: "#141414", strokes: [{ points: [0, 5, 0.5, 1, 6, 0.5] }] },
      { id: 2, pen: "marker", width: 4, color: "#131313", strokes: [{ points: [0, 7, 0.5, 1, 8, 0.5] }] },
    ],
    cycles: [{ id: 1, x: 20, y: 0, r: 3, color: "#151515" }],
    molecules3d: [water(0)],
  } as unknown as Drawn);
  st().addPictures([{ name: "p.png", sha256: "a".repeat(64), media: "image/png", width: 40, height: 30 }], { x: 60, y: 0 });
  st().addPdfs([{ name: "p.pdf", sha256: "b".repeat(64), pages: [[595, 842]] }], { x: 100, y: 0 });
  st().addTexts([{ name: "t.txt", text: "words" }], { x: 160, y: 0 });
  return { doc, st };
}

const LIST: Record<OrderedKind, keyof ChosenThings> = { pdf: "pdfs", text: "texts", picture: "pictures", shape: "shapes", orbital: "relations", relation: "relations", marker: "inks", pen: "inks", structure: "atoms", cycle: "cycles", arrow: "arrows", plus: "pluses", caption: "captions", molecule: "molecules3d" };
const chosen = (...ts: readonly OrderedThing[]): ChosenThings => ts.reduce<ChosenThings>((c, t) => ({ ...c, [LIST[t.kind]]: [...(c[LIST[t.kind]] ?? []), t.id] }), {});
const fromBack = (st: Pick<EditorState, "model">) => [...thingsOrdered(st as EditorState)].sort(underneath);
const names = (ts: readonly OrderedThing[]) => ts.map(nameOf);

describe("each kind of thing, to the front and to the back", () => {
  const kinds = [...new Set(fromBack(page().st()).map((t) => t.kind))];

  it("is every kind but one that lies with its structure", () => {
    expect(kinds).toEqual(["pdf", "text", "picture", "shape", "orbital", "marker", "structure", "cycle", "arrow", "plus", "caption", "pen", "molecule"]);
  });

  for (const kind of kinds) {
    it(`${kind}: over all the rest, and under it, the rest as it lay; and each undone`, () => {
      const { doc, st } = page();
      const was = fromBack(st());
      const thing = was.find((t) => t.kind === kind)!;
      const rest = names(was).filter((n) => n !== nameOf(thing));
      const before = workspaceText(st(), new Set());
      st().orderThings(chosen(thing), true);
      expect(names(fromBack(st()))).toEqual([...rest, nameOf(thing)]);
      // (undone, and - where it was not there already - as it was)
      if (names(was)[was.length - 1] !== nameOf(thing)) doc.undo();
      expect(workspaceText(st(), new Set())).toBe(before);
      st().orderThings(chosen(thing), false);
      expect(names(fromBack(st()))).toEqual([nameOf(thing), ...rest]);
      if (names(was)[0] !== nameOf(thing)) doc.undo();
      expect(workspaceText(st(), new Set())).toBe(before);
    });
  }

  it("several of different kinds go together, in the order they were in among themselves, in one step", () => {
    const { doc, st } = page();
    const was = fromBack(st());
    const some = was.filter((t) => ["shape", "structure", "caption", "arrow"].includes(t.kind));
    const rest = names(was).filter((n) => !names(some).includes(n));
    st().orderThings(chosen(...some), true);
    expect(names(fromBack(st()))).toEqual([...rest, ...names(some)]);
    doc.undo();
    st().orderThings(chosen(...some), false);
    expect(names(fromBack(st()))).toEqual([...names(some), ...rest]);
    doc.undo();
    expect(names(fromBack(st()))).toEqual(names(was));
  });

  it("is so in a copy and in a saved page: the order of all of it, and what each lies on", () => {
    const { st } = page();
    for (const kind of ["shape", "arrow", "structure", "orbital", "pdf", "text", "picture", "cycle"] as const) st().orderThings(chosen(fromBack(st()).find((t) => t.kind === kind)!), true);
    const kindsNow = fromBack(st()).map((t) => t.kind);
    expect(kindsNow.slice(-8)).toEqual(["shape", "arrow", "structure", "orbital", "pdf", "text", "picture", "cycle"]);
    const opened = readWorkspace(workspaceText(st(), new Set(), ["c".repeat(64)]))!;
    expect(fromBack({ ...page().doc.getState(), ...opened.drawn, model: opened.drawn, pdfs: opened.pdfs, texts: opened.texts } as never).map((t) => t.kind)).toEqual(kindsNow);
    // (copied - the lists of the page that are the drawing's -, and pasted on another page)
    const { model, relations, shapes, captions, arrows, pluses, cycles, inks, pictures } = st();
    const copied = readRecord(recordText({ ...model, relations, shapes, captions, arrows, pluses, cycles, inks, pictures, molecules3d: opened.drawn.molecules3d } as unknown as Drawn))!;
    const other = page();
    const had = new Set(names(fromBack(other.st())));
    other.st().pasteModel(copied);
    const there = fromBack(other.st()).filter((t) => !had.has(nameOf(t)));
    const carried = new Set(there.map((t) => t.kind));
    expect(there.map((t) => t.kind)).toEqual(kindsNow.filter((k) => carried.has(k)));
    expect(carried.size).toBeGreaterThan(8);
  });

  it("is written into a picture in the page's order: a repeat unit's brackets and count with their structure, an ion's as a shape", () => {
    const { st } = page();
    const pictured = () => drawingLayout({ ...st().model, relations: st().relations, shapes: st().shapes, captions: st().captions, arrows: st().arrows, pluses: st().pluses, cycles: st().cycles, inks: st().inks } as unknown as Drawn, { aromaticEnabled: false, aromaticRings: {} } as never, ACS_1996).layout;
    const unmoved = pictured();
    expect(unmoved.onLevels).toBeUndefined();
    st().orderThings(chosen(fromBack(st()).find((t) => t.kind === "structure")!), true);
    st().orderThings({ shapes: st().shapes.filter((s) => s.kind === "brackets").map((s) => s.id) }, true);
    const parts = levelParts(pictured());
    expect(parts).toHaveLength(3);
    const texts = parts.map((p) => p.layout.texts.map((t) => t.text).join());
    // (the count n with the chain, over the rest; the ion's brackets, and the charge at them, over all)
    expect(texts[1]).toBe("n");
    expect(parts[2].layout.shapes).toHaveLength(1);
    expect(texts[2]).toBe("+");
    expect(texts[0]).toContain("words");
    expect(texts[0]).not.toMatch(/(^|,)n(,|$)|\+,\+/);
  });
});

describe("what lies as one", () => {
  it("is each structure, and several that one group stands round", () => {
    const group = { id: 7, type: "GEN" };
    const other = { id: 8, type: "GEN" };
    const atoms = [at(1, 0, 0), at(2, 3, 0, { sgroups: [other] }), at(3, 6, 0, { sgroups: [group] }), at(4, 9, 0, { sgroups: [group, other] }), at(5, 12, 0)] as never;
    expect(structuresHeld(atoms, [])).toEqual([[0], [1, 2, 3], [4]]);
    expect(structuresHeld([at(1, 0, 0), at(2, 3, 0)] as never, [])).toEqual([[0], [1]]);
    const { st } = page();
    st().pasteModel({ atoms: [at(1, 0, 20, { sgroups: [group] }), at(2, 5, 20, { sgroups: [group] })], bonds: [] } as unknown as Drawn);
    const [a, b] = st().model.atoms.slice(-2);
    st().orderThings({ atoms: [a.id] }, true);
    expect(st().model.atoms.find((x) => x.id === b.id)!.level).toBe(st().model.atoms.find((x) => x.id === a.id)!.level);
    expect(st().model.atoms.find((x) => x.id === a.id)!.level).toBeGreaterThan(0);
  });

  it("is molecules in 3D superposed, all by any one of them", () => {
    const { st } = page();
    const [m] = st().molecules3d;
    const doc = { ...st(), molecules3d: [{ ...m, id: 1, superposed: { id: 3, n: 1 } }, { ...m, id: 2 }, { ...m, id: 4, superposed: { id: 3, n: 2 } }] } as unknown as EditorState;
    const front = [...thingsOrdered(doc)].filter((t) => t.kind === "molecule");
    expect(front).toHaveLength(3);
    expect([...chosenNames(doc, { molecules3d: [1] })].sort()).toEqual(["molecule:1", "molecule:4"]);
    expect([...chosenNames(doc, { molecules3d: [2] })]).toEqual(["molecule:2"]);
  });

  it("is a thing a slide's step names, at the level it lies on: what is on its way into another lies there", () => {
    const { st } = page();
    const [arrow] = st().arrows;
    st().orderThings({ arrows: [arrow.id] }, true);
    st().orderThings({ atoms: [st().model.atoms[0].id] }, true);
    const electrons = st().relations!.find((r) => r.kind === "electrons")!;
    expect(levelOfThing(st(), { thing: "arrow", id: arrow.id })).toBe(1);
    expect(levelOfThing(st(), { structure: st().model.atoms[1].id })).toBe(2);
    expect(levelOfThing(st(), { thing: "relation", id: electrons.id })).toBe(2);
    expect(levelOfThing(st(), { thing: "molecule", id: st().molecules3d[0].id })).toBe(0);
  });
});
