/** Where the numbers of the slides' steps stand on the page (docs/PRESENTING.md, *Steps*): beside their things, clear of the drawing and of one another, large enough to read. */
import { describe, expect, it } from "vitest";
import { ACS_1996 } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, SlideStep, Thing } from "../store/types";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { marksOf, pairLines, stepWide, type StepMark } from "./stepMarks";
import { boxOfThing, thingsOnPage } from "./stepThings";

const C = (id: number, x: number, y = 0) => ({ id, el: "C", x, y, r: 0.3 });
const picture = (id: number, x: number, y: number, w = 2, h = 2) => ({ id, name: `${id}.png`, sha256: "a".repeat(64), media: "image/png" as const, px: [10, 10] as [number, number], x, y, w, h });
const pic = (id: number): Thing => ({ thing: "picture", id });
const propane: Thing = { structure: 1 };

/** A slide of 32 by 18 round the middle: on it a propane at its left and picture 1 over its middle; and whatever `more` says. */
function page(steps: (Partial<SlideStep> & { things: readonly Thing[] })[], more: Partial<WorkspaceDocument> = {}): EditorState {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [C(3, -8), C(1, -7), C(2, -6)], bonds: [{ id: 21, a: 3, b: 1, order: 1 as const }, { id: 22, a: 1, b: 2, order: 1 as const }] },
    nextId: 30,
    pictures: [picture(1, 0, 5)],
    slides: [{ id: 1, x: 0, y: 0, w: 32, h: 18, steps: steps.map((s, i) => ({ id: i + 1, motion: "in" as const, start: "click" as const, seconds: 0.5, ...s })) }],
    ...more,
  }));
  return store.getState();
}
const marks = (st: EditorState, own = 0.4) => marksOf(st, ACS_1996, () => 1, () => own);
const spot = (m: StepMark) => ({ x: m.x + m.dx, y: m.y + m.dy });
const boxed = (m: StepMark) => ({ x0: spot(m).x - m.wide / 2, x1: spot(m).x + m.wide / 2, y0: spot(m).y - m.wide / 2, y1: spot(m).y + m.wide / 2 });
const meets = (a: ReturnType<typeof boxed>, b: ReturnType<typeof boxed>) => a.x0 < b.x1 - 1e-9 && a.x1 > b.x0 + 1e-9 && a.y0 < b.y1 - 1e-9 && a.y1 > b.y0 + 1e-9;
/** What the numbers are over, of the things and of one another. */
const covered = (st: EditorState, ms = marks(st)) => [
  ...ms.flatMap((m) => thingsOnPage(st).filter((t) => meets(boxed(m), boxOfThing(st, t, ACS_1996)!)).map((t) => [m.key, t])),
  ...ms.flatMap((m, i) => ms.slice(i + 1).filter((o) => meets(boxed(m), boxed(o))).map((o) => [m.key, o.key])),
];

describe("the numbers of the steps on the page", () => {
  it("say the click each step is on, and whether its things go at it", () => {
    const ms = marks(page([{ things: [pic(1)] }, { things: [propane], motion: "out", start: "with" }, { things: [propane] }]));
    expect(ms.map((m) => [m.step, m.n, m.out])).toEqual([[1, 1, false], [2, 1, true], [3, 2, false]]);
    expect(new Set(ms.map((m) => m.key)).size).toBe(3);
  });

  it("stand over their thing, from its left, and clear of it; a thing's second beside its first", () => {
    const st = page([{ things: [pic(1)] }, { things: [propane] }, { things: [propane], motion: "out" }]);
    const [a, b, c] = marks(st);
    expect(boxed(a).x0).toBeCloseTo(-1, 9);
    expect(boxed(a).y0).toBeGreaterThan(6);
    expect(boxed(a).y0).toBeLessThan(6.3);
    expect(spot(c).y).toBeCloseTo(spot(b).y, 9);
    expect(spot(c).x - spot(b).x).toBeGreaterThan(1);
    expect(covered(st)).toEqual([]);
  });

  it("stand elsewhere beside it where something is over it: at its right end, under it, or at its side", () => {
    const at = (...others: ReturnType<typeof picture>[]) => {
      const st = page([{ things: [pic(1)] }], { pictures: [picture(1, 0, 0, 6, 2), ...others.map((p, i) => ({ ...p, id: i + 2 }))] });
      expect(covered(st)).toEqual([]);
      return boxed(marks(st)[0]);
    };
    const left = picture(0, -2, 2.4, 3, 2);
    const over = picture(0, 0, 2.4, 8, 2);
    const under = picture(0, 0, -2.4, 8, 2);
    expect(at()).toMatchObject({ x0: -3 });
    expect(at(left).x1).toBeCloseTo(3, 9);
    expect(at(left).y0).toBeGreaterThan(1);
    expect(at(over).y1).toBeLessThan(-1);
    expect(at(over, under).x1).toBeLessThan(-3);
    expect(at(over, under, picture(0, -5, 0, 3, 2)).x0).toBeGreaterThan(3);
    // (a tall thing between two: half way down its side)
    const tall = page([{ things: [pic(1)] }], { pictures: [picture(1, 0, 0, 1, 6), picture(2, 0, 4, 8, 3), picture(3, 0, -4, 8, 3)] });
    expect(spot(marks(tall)[0]).y).toBeCloseTo(0, 9);
  });

  it("keep clear of one another, of the slide's own number and of the slide's edge", () => {
    // (three small things one over another, each with two steps)
    const pictures = [picture(1, 0, 0, 1, 1), picture(2, 0, 1.4, 1, 1), picture(3, 0, 2.8, 1, 1)];
    const st = page([...pictures, ...pictures].map((p) => ({ things: [pic(p.id)] })), { pictures });
    expect(marks(st).length).toBe(6);
    expect(covered(st)).toEqual([]);
    // (two so near that the number over the one reaches over the other)
    const two = [picture(1, 0, 0, 0.5, 0.5), picture(2, 0.6, 0, 0.5, 0.5)];
    expect(covered(page(two.map((p) => ({ things: [pic(p.id)] })), { pictures: two }))).toEqual([]);
    // (at the slide's top: under it, not off the slide)
    const top = page([{ things: [pic(1)] }], { pictures: [picture(1, 0, 8, 2, 2)] });
    expect(boxed(marks(top)[0]).y1).toBeLessThan(7);
    const corner = page([{ things: [pic(1)] }], { pictures: [picture(1, -15.4, 6.5, 1.2, 2)] });
    expect(boxed(marks(corner, 2.4)[0]).y1).toBeLessThan(5.5);
  });

  it("stand on the corner of what fills its slide, beside the slide's own number; and beside what lies on it, as were it not there", () => {
    const st = page([{ things: [pic(1)] }, { things: [propane] }], { pictures: [picture(1, 0, 0, 32, 18)] });
    const [a, b] = marks(st);
    expect(boxed(a).x0).toBeGreaterThan(-16 + 0.2);
    expect(boxed(a).x0).toBeLessThan(-14.5);
    expect(boxed(a).y1).toBeLessThan(9);
    expect(boxed(b).x0).toBeCloseTo(boxOfThing(st, propane, ACS_1996)!.x0, 9);
    expect(spot(b).y).toBeGreaterThan(0);
    // (at the edge of what it lies on, not beyond it)
    const edge = page([{ things: [pic(2)] }], { pictures: [picture(1, 0, 0, 10, 6), picture(2, 4.3, 0, 1, 1)] });
    expect(boxed(marks(edge)[0]).x0).toBeCloseTo(3.8, 9);
    expect(boxed(marks(edge)[0]).y0).toBeGreaterThan(0.5);
    // (and of what is larger than its slide, on the slide)
    expect(spot(marks(page([{ things: [pic(1)] }], { pictures: [picture(1, 3, 2, 80, 60)] }))[0])).toEqual(spot(a));
  });

  it("go along with their thing, and are as they were beside it", () => {
    const [a] = marks(page([{ things: [pic(1)] }]));
    const [b] = marks(page([{ things: [pic(1)] }], { pictures: [picture(1, 3, 2)] }));
    expect([b.x - a.x, b.y - a.y]).toEqual([3, -3]);
    expect([b.dx, b.dy]).toEqual([expect.closeTo(a.dx, 9), expect.closeTo(a.dy, 9)]);
  });
});

describe("how wide a number is", () => {
  it("is a twenty-fifth of its slide's height, to be read where the slide fills the view; on a smaller slide, no less than it is", () => {
    expect(stepWide(25, 0.4)).toBe(1);
    expect(stepWide(5, 0.4)).toBe(0.4);
  });
});

describe("the lines from what becomes something else to what it becomes", () => {
  const slides = (more: object, second: object = {}): Partial<WorkspaceDocument> => ({
    slides: [{ id: 1, x: 0, y: 0, w: 32, h: 18, ...more }, { id: 2, x: 50, y: 0, w: 32, h: 9, ...second }],
    pictures: [picture(1, 5, 0), picture(2, 50, 0)],
  });
  const lines = (more: Partial<WorkspaceDocument>) => pairLines(page([], more), ACS_1996);
  const morph = (into: Thing): SlideStep => ({ id: 1, motion: "morph", things: [propane], into, start: "click", seconds: 1 });

  it("go from the edge of the one to the edge of the other, for a step and for a change of slide, as large as the smaller slide's number", () => {
    const got = lines(slides({ steps: [morph(pic(1))] }, { change: { pairs: [{ from: pic(1), into: pic(2) }] } }));
    expect(got.map((l) => [l.key, l.h, l.things])).toEqual([["step-1", 18, [propane, pic(1)]], ["change-2-0", 9, [pic(1), pic(2)]]]);
    // (a picture's box has the light round it: a little out from its own edge)
    expect(got[1].from).toEqual({ x: expect.closeTo(6, 0), y: 0 });
    expect(got[1].to).toEqual({ x: expect.closeTo(49, 0), y: 0 });
    expect(got[0].from.x).toBeGreaterThan(-6.1);
    expect(got[0].to.x).toBeCloseTo(4, 0);
  });

  it("are none between two that meet, nor for a pair the talk does not see", () => {
    expect(lines({ ...slides({ steps: [morph(pic(1))] }), pictures: [picture(1, -7, 0), picture(2, 50, 0)] })).toEqual([]);
    // (nor where the one lies within the other, off its middle)
    expect(lines({ ...slides({ steps: [morph(pic(1))] }), pictures: [picture(1, -5, 1, 14, 12), picture(2, 50, 0)] })).toEqual([]);
    expect(lines(slides({}, { change: { pairs: [{ from: pic(2), into: pic(1) }] } }))).toEqual([]);
  });
});
