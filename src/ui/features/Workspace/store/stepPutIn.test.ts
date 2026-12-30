import { afterEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { headSides } from "../chem/atomMap";
import { arrowDrop } from "../utils/arrowDrop";
import { selectionMover } from "../utils/dragSelection";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { openedBySpace } from "../hooks/useSpaceTwice";
import { putDownSmiles, putDownTemplate } from "../utils/quickAddSmiles";
import * as templates from "../utils/templates";
import { pageBoxes } from "../utils/freePlace";
import { movedOn, stepPlace } from "../utils/stepGoing";
import { addStep, stepDropped } from "../utils/stepPutIn";
import { drawnStructureBox } from "../utils/tiedCaptions";
import { arrowsAsLaid } from "../utils/arrowWords";
import { editorLayoutOptions } from "../layoutOptions";
import { styleOf } from "../../../../lib/chem/style";
import type { Arrow } from "./types";

/** *Add a reaction step* (utils/stepPutIn; docs/EDITOR-2D.md, *A step put in*): the room it takes in a scheme, worked by hand. */

const zig = (x: number, y: number, last = "O") => [
  { x, y, r: 0.9, el: "C" },
  { x: x + 1.56, y: y + 0.9, r: 0.9, el: "C" },
  { x: x + 3.12, y, r: 0.9, el: last },
];

/** A row of three compounds and two arrows, words over each, a number under each compound, a note in the row past them; a row below, a title over, a footnote. */
function scheme(first: Partial<Arrow> = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const atoms = [...zig(0, 0), ...zig(11, 0, "N"), ...zig(22, 0, "S"), ...zig(0, -14, "F"), ...zig(11, -14, "Cl")];
  const bonds = [0, 1, 2, 3, 4].flatMap((k) => [{ id: 100 + 2 * k, a: 3 * k, b: 3 * k + 1, order: 1 }, { id: 101 + 2 * k, a: 3 * k + 1, b: 3 * k + 2, order: 1 }]);
  const arrow = (x: number, y: number, rest: object = {}) => ({ x, y, angle: 0, length: 4, ...rest });
  st().putRead({ atoms: atoms.map((a, id) => ({ id, ...a })), bonds } as never, {
    arrows: [arrow(7, 0.45, { color: "#aa0000", ...first }), arrow(18, 0.45), arrow(7, -13.55)],
    pluses: [],
    captions: [],
  } as never);
  const id = st().model.atoms.map((a) => a.id);
  const [a1, a2, a3] = st().arrows.map((a) => a.id);
  const at = (k: number) => id.slice(3 * k, 3 * k + 3);
  const words = (x: number, y: number, text: string, more: object = {}) =>
    void doc.edit("words", (d) => ({ ...d, nextCaptionId: (d.nextCaptionId ?? 1) + 1, captions: [...(d.captions ?? []), { id: d.nextCaptionId ?? 1, x, y, text, ...more }] }));
  words(7, 1.8, "NaH", { arrow: a1 });
  words(18, 1.8, "H2, Pd", { arrow: a2 });
  words(12.5, -2.2, "2", { of: { atom: at(1)[0] }, number: true });
  words(23.5, -2.2, "3", { of: { atom: at(2)[0] }, number: true });
  words(30, 0.45, "overall");
  words(12, 7, "Title");
  words(12, -20, "a footnote");
  st().clearSel();
  return { doc, store, st, at, a1, a2, a3 };
}
const things = (s: ReturnType<ReturnType<typeof scheme>["st"]>) =>
  new Map<string, { x: number; y: number }>([
    ...s.model.atoms.map((a) => [`atom ${a.id}`, { x: a.x, y: a.y }] as const),
    ...s.arrows.map((a) => [`arrow ${a.id}`, { x: a.x, y: a.y }] as const),
    ...s.captions.map((c) => [c.text, { x: c.x, y: c.y }] as const),
  ]);
const sides = (s: ReturnType<ReturnType<typeof scheme>["st"]>, id: number) => {
  const r = headSides(s.model, s.arrows.find((a) => a.id === id)!, s.pluses, s.arrows);
  return [r.reactants, r.heads[0].products].map((side) => side.map((ids) => [...ids].sort((p, q) => p - q)));
};

describe("a step added at an arrow", () => {
  it("is a copy of its starting material and an arrow of the same form, all further along moved by one vector", () => {
    const { doc, store, st, at, a1, a2, a3 } = scheme();
    const was = things(st());
    const before = doc.getState();
    addStep(store, a1, { x: 7, y: 0.45 });
    const now = things(st());
    const made = st().arrows.filter((a) => ![a1, a2, a3].includes(a.id));
    expect(made).toHaveLength(1);
    // (3 atoms of the copy selected, and nothing else)
    const copy = [...st().sel.atoms];
    expect(copy).toHaveLength(3);
    expect(copy.every((id) => !was.has(`atom ${id}`))).toBe(true);
    expect([st().selArrows.size, st().selCaptions.size]).toEqual([0, 0]);
    // (what is further along: compounds 2 and 3 with their numbers, the second arrow with its words, the note - by one vector along the row)
    const by = now.get(`arrow ${a2}`)!.x - 18;
    // (by the copy's width, the arrow's 4, and the arrow's gaps to 1 at its tail, x 5, and to 2 past its point, x 9)
    const [one, two] = [at(0), at(1)].map((ids) => drawnStructureBox(before.model, new Set(ids))!);
    expect(by).toBeCloseTo(one.x1 - one.x0 + 4 + (5 - one.x1) + (two.x0 - 9), 6);
    const on = [...at(1), ...at(2)].map((id) => `atom ${id}`).concat(`arrow ${a2}`, "H2, Pd", "2", "3", "overall");
    for (const [key, p] of was) {
      const q = now.get(key)!;
      expect(q.x - p.x, key).toBeCloseTo(on.includes(key) ? by : 0, 6);
      expect(q.y - p.y, key).toBeCloseTo(0, 6);
    }
    // (the new arrow, in the old one's place moved on, its colour with it; the copy as far from the row's line as what it is of)
    expect(made[0]).toMatchObject({ x: 7 + by, y: 0.45, angle: 0, length: 4, color: "#aa0000" });
    expect(st().captions.some((c) => c.arrow === made[0].id)).toBe(false);
    const [c0, a0] = [st().model.atoms.find((a) => a.id === Math.min(...copy))!, st().model.atoms.find((a) => a.id === at(0)[0])!];
    expect(c0.y).toBeCloseTo(a0.y, 6);
    // (the steps read as drawn: 1 to the copy to 2, and 2 to 3 as before)
    const sorted = copy.sort((p, q) => p - q);
    expect(sides(st(), a1)).toEqual([[at(0)], [sorted]]);
    expect(sides(st(), made[0].id)).toEqual([[sorted], [at(1)]]);
    expect(sides(st(), a2)).toEqual([[at(1)], [at(2)]]);
    // (one step, undone whole)
    doc.undo();
    expect(doc.getState().model).toEqual(before.model);
    expect([doc.getState().arrows, doc.getState().captions]).toEqual([before.arrows, before.captions]);
  });

  it("keeps the kind of the arrow it is put in at, and brings no map", () => {
    const { store, st, a1 } = scheme({ kind: "equilibrium" });
    addStep(store, a1, { x: 7, y: 0.45 });
    const made = st().arrows[st().arrows.length - 1];
    expect(made.kind).toBe("equilibrium");
    expect(made.atomMap).toBeUndefined();
  });

  it("has the room of the arrow as it is drawn out for its words: the copy as far past its point as the first stands before its tail", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const bonds = [{ id: 1, a: 0, b: 1, order: 1 }, { id: 2, a: 1, b: 2, order: 1 }];
    st().putRead({ atoms: zig(0, 0).map((a, id) => ({ id, ...a })), bonds } as never, { arrows: [{ x: 9, y: 0.45, angle: 0, length: 4 }], pluses: [], captions: [] } as never);
    const [arrow] = st().arrows;
    const first = st().model.atoms.map((a) => a.id);
    st().addCaption("HNO3, H2SO4", 9, 1.8, arrow.id);
    const drawn = () => arrowsAsLaid(st(), editorLayoutOptions(styleOf(st().docStyle)))[0];
    const long = drawn().length;
    expect(long).toBeGreaterThan(5.4);
    addStep(store, arrow.id, { x: 9, y: 0.45 });
    const [one, copy] = [first, [...st().sel.atoms]].map((ids) => drawnStructureBox(st().model, new Set(ids))!);
    expect(copy.x0 - (9 + long / 2)).toBeCloseTo(9 - long / 2 - one.x1, 6);
    // (what is put in is kept as it was made, and the arrow is still drawn so)
    expect([st().arrows.length, st().arrows[1].length, drawn().length]).toEqual([2, 4, expect.closeTo(long, 6)]);
  });

  it("moves the arrow and its words too, the new compound to stand before them", () => {
    const { st, a1, a2 } = scheme();
    const place = stepPlace(st(), a1, { x: 7, y: 0.45 })!;
    const { on, arrow } = movedOn(st(), place);
    const words = (of: typeof on) => of.words.map((w) => st().captions.find((c) => c.id === w.id)!.text);
    expect([on.arrows.map((a) => a.id), arrow.arrows.map((a) => a.id)]).toEqual([[a2], [a1]]);
    expect([words(on).includes("NaH"), words(arrow)]).toEqual([false, ["NaH"]]);
  });

  it("is offered at a step alone: not at a line that turns, a line with no head, one joining resonance forms, or one by no compound", () => {
    const offered = (first: Partial<Arrow>) => {
      const { st, a1 } = scheme(first);
      return stepPlace(st(), a1, { x: 7, y: 0.45 }) != null;
    };
    expect(offered({})).toBe(true);
    expect(offered({ kind: "retrosynthetic" })).toBe(true);
    expect(offered({ corners: [{ along: 0.5, across: 0.5 }] })).toBe(false);
    expect(offered({ heads: 0 })).toBe(false);
    expect(offered({ heads: 2 })).toBe(false);
    expect(offered({ y: 60 })).toBe(false);
  });

  it("puts it past the head pointed at, of an arrow with several: what lies past the other stays", () => {
    const { store, st, a1, at } = scheme();
    st().addArrowHead(a1);
    const branch = st().arrows.find((a) => a.id === a1)!;
    expect(branch.branches).toHaveLength(1);
    const place = stepPlace(st(), a1, { x: 9, y: 0.45 });
    const was = things(st());
    if (!place) return expect(place).not.toBeNull();
    addStep(store, a1, { x: 9, y: 0.45 });
    const now = things(st());
    expect(now.get(`atom ${at(1)[0]}`)!.x).toBeGreaterThan(was.get(`atom ${at(1)[0]}`)!.x);
    expect(now.get(`atom ${at(4)[0]}`)).toEqual(was.get(`atom ${at(4)[0]}`));
    const made = st().arrows[st().arrows.length - 1];
    expect(made.branches).toBeUndefined();
  });
});

describe("a structure put down on an arrow", () => {
  // (acetonitrile's three heavy atoms, its middle where it is put)
  const drawn = (x: number, y: number) => ({ atoms: zig(x - 1.56, y - 0.45, "N").map((a, i) => ({ id: 900 + i, ...a })), bonds: [{ id: 990, a: 900, b: 901, order: 1 }, { id: 991, a: 901, b: 902, order: 1 }] }) as never;
  const madeIn = (e: ReturnType<typeof scheme>) => {
    const made = e.st().arrows.filter((a) => ![e.a1, e.a2, e.a3].includes(a.id));
    return { arrow: made[0], count: made.length, put: [...e.st().sel.atoms].sort((p, q) => p - q) };
  };

  it("comes after the arrow's words over its head half, before them over its tail half", () => {
    for (const [x, before] of [[8, false], [6, true]] as const) {
      const e = scheme();
      expect(stepDropped(e.store, drawn(x, 0.9), { x, y: 0.9 })).toBe(true);
      const { arrow, count, put } = madeIn(e);
      expect([count, put.length]).toEqual([1, 3]);
      // (the one with the words, and the new one)
      const [first, second] = before ? [arrow.id, e.a1] : [e.a1, arrow.id];
      expect(sides(e.st(), first)).toEqual([[e.at(0)], [put]]);
      expect(sides(e.st(), second)).toEqual([[put], [e.at(1)]]);
      const words = e.st().captions.find((c) => c.text === "NaH")!;
      const own = e.st().arrows.find((a) => a.id === e.a1)!;
      expect([words.arrow, words.x - own.x]).toEqual([e.a1, expect.closeTo(0, 6)]);
      // (its middle on the row's line)
      const box = drawnStructureBox(e.st().model, new Set(put))!;
      expect((box.y0 + box.y1) / 2).toBeCloseTo(0.45, 6);
    }
  });

  it("is a step by a SMILES typed over the arrow too, and put down as ever off it", () => {
    const e = scheme();
    e.store.setState({ quickAdd: { at: { x: 8, y: 0.45 } } } as never);
    putDownSmiles(e.store, e.st().quickAdd, drawn(0, 0));
    expect(madeIn(e).count).toBe(1);
    for (const p of [{ x: 8, y: 3 }, { x: 9.5, y: 0.45 }]) {
      const f = scheme();
      expect(stepDropped(f.store, drawn(p.x, p.y), p)).toBe(false);
      expect(f.st().arrows).toHaveLength(3);
    }
  });

  it("is a step by what is typed after Space twice with the pointer over the arrow, the field in the middle of the view", () => {
    // (a view of 1000 by 600, ten to a unit, its middle at (50, 30): the pointer at (8, 0.45) of the page, over the first arrow's head half)
    const [r, toWorld] = [{ left: 0, right: 1000, top: 0, bottom: 600, width: 1000, height: 600 }, (x: number, y: number) => ({ x: x / 10, y: y / 10 })];
    const middle = { at: { x: 50, y: 30 }, x: 500, y: 300, within: { width: 1000, height: 600 }, typed: true };
    const typed = (pointer: { x: number; y: number } | null) => {
      const e = scheme();
      const before = e.doc.getState();
      e.st().setQuickAdd(openedBySpace(e.st(), r, toWorld, pointer));
      const opened = e.st().quickAdd!;
      // (where it is first drawn, to go to its place from there: at the pointer)
      const { pasteModel } = e.st();
      let first: { x: number; y: number }[] = [];
      e.store.setState({ pasteModel: (part, ...rest) => (first = [...part.atoms], pasteModel(part, ...rest)) });
      expect(opened).toMatchObject(middle);
      expect(putDownSmiles(e.store, opened, drawn(0, 0))).toBe(true);
      expect(e.st().quickAdd).toBeNull();
      return { ...e, before, opened, first, ...madeIn(e) };
    };
    const over = typed({ x: 80, y: 4.5 });
    expect(over.opened.over).toEqual({ x: 8, y: 0.45 });
    expect(sides(over.st(), over.a1)).toEqual([[over.at(0)], [over.put]]);
    expect(sides(over.st(), over.arrow.id)).toEqual([[over.put], [over.at(1)]]);
    expect([(over.first[0].x + over.first[1].x + over.first[2].x) / 3, over.first[0].y]).toEqual([expect.closeTo(8, 1), expect.closeTo(0, 1)]);
    over.doc.undo();
    expect([over.doc.getState().model, over.doc.getState().arrows]).toEqual([over.before.model, over.before.arrows]);
    // (elsewhere, off the page seen, or not known: in the middle of the view, the scheme as it was)
    for (const pointer of [{ x: 80, y: 30 }, { x: -5, y: 4.5 }, null]) {
      const off = typed(pointer);
      expect([off.opened.over, off.count]).toEqual([undefined, 0]);
      const [a, b] = off.put.slice(1).map((id) => off.st().model.atoms.find((q) => q.id === id)!);
      expect([(a.x + b.x) / 2, off.put.length]).toEqual([expect.closeTo(50.78, 1), 3]);
    }
  });

  it("is no step where the middle of the view alone is over the arrow, the pointer elsewhere or nowhere: put clear of the scheme, which stays as it was", () => {
    // (as above, the middle of the view at (8, 0.45) of the page)
    const [r, toWorld] = [{ left: 0, right: 1000, top: 0, bottom: 600, width: 1000, height: 600 }, (x: number, y: number) => ({ x: (x - 500) / 10 + 8, y: (y - 300) / 10 + 0.45 })];
    for (const pointer of [{ x: 900, y: 550 }, null]) {
      const e = scheme();
      const { model, arrows, captions } = e.doc.getState();
      const there = pageBoxes(e.st(), styleOf(e.st().docStyle));
      e.st().setQuickAdd(openedBySpace(e.st(), r, toWorld, pointer));
      expect(e.st().quickAdd).toMatchObject({ at: { x: 8, y: expect.closeTo(0.45, 9) } });
      expect(putDownSmiles(e.store, e.st().quickAdd, drawn(0, 0))).toBe(true);
      const now = e.doc.getState();
      expect([now.model.atoms.slice(0, model.atoms.length), now.arrows, now.captions]).toEqual([model.atoms, arrows, captions]);
      const came = now.model.atoms.slice(model.atoms.length);
      expect(came).toHaveLength(3);
      for (const a of came) for (const b of there) expect(a.x < b.x0 || a.x > b.x1 || a.y < b.y0 || a.y > b.y1).toBe(true);
    }
  });

  it("is a step by a template's name typed so too", () => {
    const e = scheme();
    const kept = { id: "t1", name: "my acid", atoms: (drawn(0, 0) as { atoms: object[] }).atoms, bonds: (drawn(0, 0) as { bonds: object[] }).bonds };
    vi.spyOn(templates, "templateDrawing").mockReturnValue({ atoms: kept.atoms, bonds: kept.bonds } as never);
    const had = useAppSettings.getState().templates;
    useAppSettings.setState({ templates: [kept] } as never);
    const put = (quickAdd: object) => {
      e.store.setState({ quickAdd } as never);
      expect(putDownTemplate(e.store, e.st().quickAdd, { id: "t1" } as never)).toBe(true);
      return madeIn(e).count;
    };
    expect(put({ at: { x: 50, y: 30 }, typed: true })).toBe(0);
    expect(put({ at: { x: 50, y: 60 }, typed: true, over: { x: 8, y: 0.45 } })).toBe(1);
    useAppSettings.setState({ templates: had });
    vi.restoreAllMocks();
  });

  it("is a step only for one structure: two, or one with an arrow, are put down as ever", () => {
    const { store } = scheme();
    const one = drawn(8, 0.45) as { atoms: object[]; bonds: object[] };
    expect(stepDropped(store, { ...one, bonds: one.bonds.slice(1) } as never, { x: 8, y: 0.45 })).toBe(false);
    expect(stepDropped(store, { ...one, arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 4 }] } as never, { x: 8, y: 0.45 })).toBe(false);
  });
});

describe("a structure carried over an arrow", () => {
  afterEach(() => vi.restoreAllMocks());

  /** The structure `k` of the scheme carried, the pointer from its middle to each of `way`, `ms` between; the drag's own step. `tick`: how far the clock goes on each time it is read. */
  function carried(k: number, tick = 0) {
    const e = scheme();
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => (now += tick));
    const atoms = new Set(e.at(k));
    e.store.setState({ sel: { atoms, bonds: new Set() } });
    const [from, gesture] = [{ x: [0, 11, 22, 0, 11][k] + 1.56, y: k > 2 ? -13.55 : 0.45 }, "drag-1"];
    const before = e.doc.getState();
    const [mover, drop] = [selectionMover(e.store, gesture), arrowDrop(e.store)];
    const to = (x: number, y: number, ms = 5000) => {
      mover.to(x - from.x, y - from.y);
      const going = drop.step(gesture, { x, y }, mover.atoms);
      now += ms;
      return [going, drop.step(gesture, { x, y }, mover.atoms)];
    };
    /** A frame of the drag with the pointer at (x, y): when it is, whether it asks for another, and how far the first arrow and the second have gone. */
    const frame = (x: number, y: number) => {
      const at = now;
      mover.to(x - from.x, y - from.y);
      const going = drop.step(gesture, { x, y }, mover.atoms);
      const [p, q] = [e.a1, e.a2].map((id) => e.st().arrows.find((a) => a.id === id)!.x);
      return { at, going, first: p - 7, second: q - 18 };
    };
    return { ...e, before, atoms, to, frame, xOf: (id: number) => e.st().arrows.find((a) => a.id === id)!.x, letGo: () => drop.drop(gesture, mover.atoms) };
  }

  it("opens the row as it is when come upon: a compound taken off it since the drag first came near stays where it is", () => {
    const e = carried(3);
    // (by the first arrow, not over its row yet)
    e.to(8, 4.4);
    expect(e.st().hoveredArrow).toBeNull();
    const away = e.at(2);
    e.st().moveAtoms(away.map((id) => { const a = e.st().model.atoms.find((x) => x.id === id)!; return { id, x: a.x, y: a.y + 60 }; }), "away");
    const was = e.st().model.atoms.find((a) => a.id === away[0])!.x;
    e.to(8, 0.45);
    expect(e.xOf(e.a2)).toBeGreaterThan(18.1);
    expect(e.st().model.atoms.find((a) => a.id === away[0])!.x).toBe(was);
  });

  it("lights the arrow and opens its row by the room it takes, eased; carried off, the row is shut again, all where it was", () => {
    const e = carried(3);
    const was = things(e.st());
    expect(e.to(8, 0.45, 60)).toEqual([true, true]);
    const part = e.xOf(e.a2) - 18;
    expect(e.st().hoveredArrow).toBe(e.a1);
    expect(e.to(8, 0.5)).toEqual([true, false]);
    const whole = e.xOf(e.a2) - 18;
    expect(part).toBeGreaterThan(0);
    expect(part).toBeLessThan(whole);
    expect(e.xOf(e.a1)).toBeCloseTo(7, 6);
    // (over the tail half: the arrow over to the far side of the room, with its words)
    e.to(6, 0.45);
    expect(e.xOf(e.a1) - 7).toBeCloseTo(whole, 6);
    expect(things(e.st()).get("NaH")!.x - 7).toBeCloseTo(whole, 6);
    e.to(8, 9);
    expect(e.st().hoveredArrow).toBeNull();
    const now = things(e.st());
    for (const [key, p] of was) if (!e.at(3).some((id) => key === `atom ${id}`)) expect(now.get(key), key).toEqual({ x: expect.closeTo(p.x, 9), y: expect.closeTo(p.y, 9) });
    expect(e.letGo()).toBe(false);
  });

  // (a clock on which each piece of the room's work takes a frame's time: 10 ms each time it is read)
  it("is not held back while the row's room is worked out, a piece in a frame: opened for the half under the pointer, and gone over to the other once that is worked out", () => {
    const e = carried(3, 10);
    const all = Array.from({ length: 60 }, () => e.frame(6, 0.45));
    expect(e.st().hoveredArrow).toBe(e.a1);
    const opens = all.findIndex((f) => f.second > 0);
    expect(opens).toBeGreaterThan(3);
    // (another frame asked for all along, the pointer held still)
    expect(all.slice(0, opens + 1).every((f) => f.going)).toBe(true);
    // (before the arrow's words: the arrow there goes on with the rest, from the first frame on)
    for (const f of all) expect(f.first).toBeCloseTo(f.second, 9);
    const whole = all[59].second;
    expect([all[59].going, whole > 3]).toEqual([false, true]);
    const over = Array.from({ length: 40 }, () => e.frame(8, 0.45));
    expect(over[39]).toMatchObject({ going: false, first: expect.closeTo(0, 9), second: expect.closeTo(whole, 9) });
    expect(e.letGo()).toBe(true);
    // (gone to the other half as the row begins to open, that half - of a row with eight words more on it - not worked out for a while yet: over to it all the same, no faster)
    const early = carried(3, 10);
    early.doc.edit("more", (d) => ({ ...d, nextCaptionId: 900, captions: [...d.captions!, ...Array.from({ length: 8 }, (_, k) => ({ id: 800 + k, x: 27 + 2 * k, y: 0.45, text: "w" }))] }) as never);
    const most = (of: { at: number; first: number }[]) => Math.max(...of.slice(1).map((f, k) => Math.abs(f.first - of[k].first) / (f.at - of[k].at)));
    const went = [early.frame(6, 0.45)];
    while (went[went.length - 1].second === 0 && went.length < 60) went.push(early.frame(6, 0.45));
    went.push(...Array.from({ length: 60 }, () => early.frame(8, 0.45)));
    expect(went[went.length - 1]).toMatchObject({ going: false, first: expect.closeTo(0, 9), second: expect.closeTo(whole, 9) });
    expect(most(went)).toBeLessThan(1.01 * Math.max(most(all), most(over)));
  });

  it("is a step put in all the same where it is let go before the room is worked out", () => {
    for (const x of [8, 6]) {
      const [e, late] = [carried(3), carried(3, 10)];
      e.to(x, 0.45);
      late.frame(x, 0.45);
      expect([late.xOf(late.a2), late.st().model.atoms.find((a) => a.id === late.at(1)[0])!.x]).toEqual([18, e.before.model.atoms.find((a) => a.id === e.at(1)[0])!.x]);
      expect([e.letGo(), late.letGo()]).toEqual([true, true]);
      expect([...things(late.st())].map(([key, p]) => [key, +p.x.toFixed(6), +p.y.toFixed(6)])).toEqual([...things(e.st())].map(([key, p]) => [key, +p.x.toFixed(6), +p.y.toFixed(6)]));
    }
  });

  it("reads the page once in a drag, ahead where it comes near an arrow: come over it from there or a second time, the row opens sooner", () => {
    const e = carried(3, 10);
    const framesToOpen = (e: ReturnType<typeof carried>) => Array.from({ length: 60 }, () => e.frame(8, 0.45)).findIndex((f) => f.second > 0);
    const first = framesToOpen(e);
    for (let k = 0; k < 40; k++) e.frame(8, 30);
    expect(e.xOf(e.a2)).toBe(18);
    // (what stands at each of its three arrows, and its words)
    expect(first - framesToOpen(e)).toBe(4);
    const near = carried(3, 10);
    for (let k = 0; k < 10; k++) near.frame(8, 4.4);
    expect(near.st().hoveredArrow).toBeNull();
    expect(first - framesToOpen(near)).toBe(4);
  });

  it("is a step put in where it is let go, all of it the drag's one step", () => {
    for (const [x, tail] of [[8, false], [6, true]] as const) {
      const e = carried(3);
      e.to(x, 0.45);
      expect(e.letGo()).toBe(true);
      const made = e.st().arrows.find((a) => ![e.a1, e.a2, e.a3].includes(a.id))!;
      const [first, second] = tail ? [made.id, e.a1] : [e.a1, made.id];
      expect(sides(e.st(), first)).toEqual([[e.at(0)], [e.at(3)]]);
      expect(sides(e.st(), second)).toEqual([[e.at(3)], [e.at(1)]]);
      expect([[...e.st().sel.atoms], e.st().selArrows.size, e.st().hoveredArrow]).toEqual([e.at(3), 0, null]);
      e.doc.undo();
      expect([e.doc.getState().model, e.doc.getState().arrows, e.doc.getState().captions]).toEqual([e.before.model, e.before.arrows, e.before.captions]);
      vi.restoreAllMocks();
    }
  });

  it("is an ordinary move for one of the arrow's own compounds, and for a part of a structure", () => {
    const own = carried(1);
    expect(own.to(8, 0.45)).toEqual([false, false]);
    expect(own.letGo()).toBe(false);
    vi.restoreAllMocks();
    const part = scheme();
    part.store.setState({ sel: { atoms: new Set(part.at(3).slice(0, 2)), bonds: new Set() } });
    expect(arrowDrop(part.store).step("drag-2", { x: 8, y: 0.45 }, new Set(part.at(3).slice(0, 2)))).toBe(false);
  });
});
