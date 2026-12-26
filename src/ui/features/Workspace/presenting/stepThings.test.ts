/** What a slide's steps name, on the page (presenting/stepThings): the selection as a step names it, the slides it lies on, and the marks by each thing. */
import { describe, expect, it } from "vitest";
import { ACS_1996 } from "../../../../lib/chem/style";
import { addFallbackGlyphs } from "../../../../lib/chem/labelFonts";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { SlideStep, Thing } from "../store/types";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { selectedBox } from "../utils/extent";
import { smallPicture, thingName } from "./stepPicture";
import { boxOfThing, groupOfThings, pairsLit, slideUnder, stepsLit, stepTargets, thingsOnPage, thingsSelected, thingUnderPointer } from "./stepThings";

const C = (id: number, x: number, y = 0) => ({ id, el: "C", x, y, r: 0.3 });
const picture = (id: number, x: number, y: number) => ({ id, name: `${id}.png`, sha256: "a".repeat(64), media: "image/png" as const, px: [10, 10] as [number, number], x, y, w: 2, h: 2 });
const pic = (id: number): Thing => ({ thing: "picture", id });

/** A slide of 32 by 18 round the middle, another beside it, and a print frame below: on the first a propane (3-1-2 from its left), an ethane and pictures 1 and 2. */
function page(steps: (Partial<SlideStep> & { things: readonly Thing[] })[] = [], more: Partial<WorkspaceDocument> = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [C(3, -8), C(1, -7), C(2, -6), C(11, 4), C(12, 5)], bonds: [{ id: 21, a: 3, b: 1, order: 1 as const }, { id: 22, a: 1, b: 2, order: 1 as const }, { id: 23, a: 11, b: 12, order: 1 as const }] },
    nextId: 30,
    pictures: [picture(1, 0, 5), picture(2, 50, 0), picture(3, 0, 60)],
    slides: [
      { id: 1, x: 0, y: 0, w: 32, h: 18, ...(steps.length ? { steps: steps.map((s, i) => ({ id: i + 1, motion: "in" as const, start: "click" as const, seconds: 0.5, ...s })) } : {}) },
      { id: 2, x: 50, y: 0, w: 32, h: 18 },
      { id: 3, x: 0, y: 60, w: 21, h: 29.7, paper: { size: "a4" as const } },
    ],
    ...more,
  }));
  return () => store.getState();
}

describe("what is selected, as a step names it", () => {
  it("is each structure by its lowest atom, one atom or bond of it selected or all, and each other thing by itself", () => {
    const st = page();
    st().setSel({ atoms: new Set([2]), bonds: new Set([23]) });
    st().selectPictures([2, 1], true);
    expect(thingsSelected(st())).toEqual([{ structure: 1 }, { structure: 11 }, pic(1), pic(2)]);
    st().clearSel();
    expect(thingsSelected(st())).toEqual([]);
  });

  it("goes to the slide each thing's middle lies on, the slides in the talk's order; to none, on a print frame or off them all", () => {
    const st = page();
    st().selectPictures([3]);
    expect(stepTargets(st(), null)).toEqual([]);
    st().selectAll();
    expect(stepTargets(st(), null)).toEqual([
      { slide: 1, things: [{ structure: 1 }, { structure: 11 }, pic(1)] },
      { slide: 2, things: [pic(2)] },
    ]);
  });

  it("a thing across a slide's edge is on the slide its middle is on", () => {
    const slides = [{ id: 1, x: 0, y: 0, w: 32, h: 18 }];
    const at = (x: number) => slideUnder(slides, { x0: x - 1, x1: x + 1, y0: 0, y1: 1 }, null)?.id ?? null;
    expect([at(15.9), at(16.1)]).toEqual([1, null]);
  });
});

describe("what is lit under the pointer, as a step names it", () => {
  const st = page()();
  const lit = (more: Partial<typeof st>) => thingUnderPointer({ ...st, ...more });

  it("is the structure on an atom, a bond or a mark of it, by its lowest atom, whatever lies behind it", () => {
    expect(lit({})).toBeNull();
    expect(lit({ hovered: { atomId: 2, bondId: null }, hoveredPicture: 1 })).toEqual({ structure: 1 });
    expect(lit({ hovered: { atomId: null, bondId: 23 }, hoveredShape: 1 })).toEqual({ structure: 11 });
    expect(lit({ hoveredMark: { atom: 12, kind: "charge" } })).toEqual({ structure: 11 });
    expect(lit({ hoveredMark: { bond: 21 } })).toEqual({ structure: 1 });
  });

  it("is each other thing by its kind, a molecule in 3D before the drawing under it, words before the shape they lie on", () => {
    const each = { picture: "hoveredPicture", pdf: "hoveredPdf", text: "hoveredText", arrow: "hoveredArrow", plus: "hoveredPlus", caption: "hoveredCaption", shape: "hoveredShape", ink: "hoveredInk", cycle: "hoveredCycle", relation: "hoveredPush" } as const;
    for (const [thing, field] of Object.entries(each)) expect(lit({ [field]: 7 })).toEqual({ thing, id: 7 });
    expect(lit({ hovered3d: { id: 7 }, hovered: { atomId: 2, bondId: null } })).toEqual({ thing: "molecule", id: 7 });
    expect(lit({ hoveredShape: 1, hoveredCaption: 2, hoveredPicture: 3 })).toEqual({ thing: "caption", id: 2 });
  });
});

describe("what a step names, on the page", () => {
  it("is selected whole: every atom and bond of its structures, and its other things", () => {
    const g = groupOfThings(page()(), [{ structure: 2 }, pic(1)]);
    expect([[...g.atoms].sort((a, b) => a - b), [...g.bonds].sort((a, b) => a - b), g.pictures]).toEqual([[1, 2, 3], [21, 22], [1]]);
  });

  it("a structure's box follows its atoms, its labels and its style, and is not worked out again for another's", () => {
    const st = page()();
    const of = (atoms: typeof st.model.atoms, bonds = st.model.bonds) => ({ ...st, model: { atoms, bonds } });
    const box = (s: typeof st, structure: number, style = ACS_1996) => boxOfThing(s, { structure }, style)!;
    const [propane, ethane] = [box(st, 1), box(st, 11)];
    expect(box(st, 2)).toBe(propane);
    // (the ethane moved up: the propane's as it was)
    const moved = of(st.model.atoms.map((x) => (x.id > 10 ? { ...x, y: x.y + 3 } : x)));
    expect(box(moved, 1)).toBe(propane);
    expect([box(moved, 11).y0 - ethane.y0, box(moved, 11).y1 - ethane.y1].map((d) => Math.round(d * 1e6) / 1e6)).toEqual([3, 3]);
    // (its last atom alone, moved or made an oxygen; a bond more, to the ethane)
    expect(box(of(st.model.atoms.map((x) => (x.id === 2 ? { ...x, x: x.x + 1 } : x))), 1).x1).toBeCloseTo(propane.x1 + 1, 6);
    expect(box(of(st.model.atoms.map((x) => (x.id === 2 ? { ...x, el: "O" } : x))), 1).x1).toBeGreaterThan(propane.x1);
    expect(box(of(st.model.atoms, [...st.model.bonds, { id: 24, a: 2, b: 11, order: 1 as const }]), 1).x1).toBeCloseTo(ethane.x1, 6);
    // (in larger letters)
    const oxygen = of(st.model.atoms.map((x) => (x.id === 2 ? { ...x, el: "O" } : x)));
    expect(box(oxygen, 1, { ...ACS_1996, fontSize: { ...ACS_1996.fontSize, value: 2 * ACS_1996.fontSize.value } }).x1).toBeGreaterThan(box(oxygen, 1).x1);
    // (its hydroxyl a carbonyl: a bond of it changed, no atom)
    const hydroxyl = box(oxygen, 1).x1;
    expect(box({ ...oxygen, model: { ...oxygen.model, bonds: oxygen.model.bonds.map((b) => (b.id === 22 ? { ...b, order: 2 as const } : b)) } }, 1).x1).toBeLessThan(hydroxyl);
    // (words that lie among its atoms are not of it)
    expect(box({ ...st, captions: [{ id: 1, x: -7, y: 0, text: "among its atoms" }] as unknown as typeof st.captions }, 1)).toEqual(propane);
  });

  it("the box of words follows them, an arrow's goes out with its own, and neither is worked out again for others", () => {
    const st = page([], { arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 4 }], captions: [{ id: 1, x: 0, y: 1, text: "reflux", arrow: 1 }, { id: 2, x: 0, y: 9, text: "\u2603" }], model: { atoms: [], bonds: [] }, pictures: [] })();
    const box = (s: typeof st, thing: "arrow" | "caption", id: number) => boxOfThing(s, { thing, id }, ACS_1996)!;
    const [arrow, words, other] = [box(st, "arrow", 1), box(st, "caption", 1), box(st, "caption", 2)];
    const set = (id: number, more: object) => ({ ...st, captions: st.captions.map((c) => (c.id === id ? { ...c, ...more } : c)) });
    const moved = set(2, { x: 3 });
    expect([box(moved, "arrow", 1) === arrow, box(moved, "caption", 1) === words, box(moved, "caption", 2).x1 > other.x1]).toEqual([true, true, true]);
    const longer = set(1, { text: "reflux for a long while" });
    const out = box(longer, "arrow", 1);
    expect([out.x1 > arrow.x1, out.y0, out.y1, box(longer, "caption", 1).x1 > words.x1]).toEqual([true, arrow.y0, arrow.y1, true]);
    expect(out.x0).toBeCloseTo(-out.x1, 9);
    // (a letter no typeface had, come since)
    addFallbackGlyphs({ has: (ch) => ch === "\u2603", advance: () => 9, hull: () => [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 1 }], capHeight: 0.7 });
    expect(box(st, "caption", 2).x1).toBeGreaterThan(other.x1);
  });

  it("lights its steps where any part of it is selected, and no others", () => {
    const st = page([{ things: [{ structure: 1 }] }, { things: [{ structure: 11 }, pic(1)] }, { things: [pic(1)], motion: "morph", into: { structure: 3 } }]);
    const lit = () => stepsLit(st());
    expect(lit()).toEqual([]);
    st().setSel({ atoms: new Set([2]), bonds: new Set() });
    expect(lit()).toEqual([1, 3]);
    st().setSel({ atoms: new Set(), bonds: new Set([23]) });
    expect(lit()).toEqual([2]);
    st().clearSel();
    st().selectPictures([1]);
    expect(lit()).toEqual([2, 3]);
    st().selectPictures([2]);
    expect(lit()).toEqual([]);
  });

  it("lights a pair of a change of slide with either of its two selected, by the slide it comes to and its place there", () => {
    const st = page([], { slides: [{ id: 1, x: 0, y: 0, w: 32, h: 18 }, { id: 2, x: 50, y: 0, w: 32, h: 18, change: { pairs: [{ from: pic(1), into: pic(2) }, { from: { structure: 1 }, into: pic(2) }] } }] });
    const lit = () => pairsLit(st());
    expect(lit()).toEqual([]);
    st().selectPictures([1]);
    expect(lit()).toEqual(["2-0"]);
    st().selectPictures([2]);
    expect(lit()).toEqual(["2-0", "2-1"]);
  });

  it("has a box where it is on the page - a picture's its own, whatever else is selected - and none where it is not", () => {
    const st = page();
    st().selectAll();
    expect(boxOfThing(st(), pic(1), ACS_1996)).toEqual({ x0: -1, x1: 1, y0: 4, y1: 6 });
    expect(boxOfThing(st(), pic(9), ACS_1996)).toBeNull();
    const propane = boxOfThing(st(), { structure: 1 }, ACS_1996)!;
    expect(propane.x0).toBeLessThanOrEqual(-8);
    expect(propane.x1).toBeGreaterThanOrEqual(-6);
    expect(propane.x1).toBeLessThan(4);
  });

  it("an arrow's box is as long as it is drawn, and its words' goes round their lines on both sides of it, as something comes near", () => {
    const long = { arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 4 }], captions: [{ id: 1, x: 0, y: 1, text: "reflux for a long while", arrow: 1 }] };
    const arrow = (c: Partial<WorkspaceDocument>) => boxOfThing(page([], c)(), { thing: "arrow", id: 1 }, ACS_1996)!;
    expect(arrow({ ...long, captions: [] })).toMatchObject({ x0: -2, x1: 2 });
    // (on this page its neighbours leave it a little more; with nothing beside it, past its words)
    const said = boxOfThing(page([], { ...long, model: { atoms: [], bonds: [] }, pictures: [] })(), { thing: "caption", id: 1 }, ACS_1996)!;
    const free = arrow({ ...long, model: { atoms: [], bonds: [] }, pictures: [] });
    expect([arrow(long).x0 < -2, arrow(long).x1 < free.x1, free.x1 > said.x1, free.x0 < said.x0]).toEqual([true, true, true, true]);
    const st = page([], { ...long, model: { atoms: [], bonds: [] }, pictures: [] })();
    const words = (s: typeof st) => boxOfThing(s, { thing: "caption", id: 1 }, ACS_1996)!;
    const typed = words(st);
    expect(typed.y0).toBeGreaterThan(0);
    // (a "+" put at either end of the arrow, the words' own object the same)
    const near = words({ ...st, pluses: [{ id: 1, x: -3, y: 1 }, { id: 2, x: 3, y: 1 }] });
    expect([near.x1 < typed.x1, near.x0 > typed.x0, near.y0 < 0, near.y1 > 0]).toEqual([true, true, true, true]);
    expect(words(st)).toEqual(typed);
    // (chosen, the box round them is the same)
    const chosen = { ...st, pluses: [{ id: 1, x: -3, y: 1 }, { id: 2, x: 3, y: 1 }], selCaptions: new Set([1]) };
    expect(selectedBox(chosen, ACS_1996)).toEqual(near);
  });
});

describe("everything on the page", () => {
  it("is each structure once, by its lowest atom, and each other thing: what a number beside one of them is to be clear of", () => {
    const st = page([], { arrows: [{ id: 4, x: 0, y: 0, angle: 0, length: 4 }], captions: [{ id: 5, x: 0, y: 0, text: "heat" }] });
    expect(thingsOnPage(st())).toEqual([{ structure: 1 }, { structure: 11 }, pic(1), pic(2), pic(3), { thing: "arrow", id: 4 }, { thing: "caption", id: 5 }]);
  });
});

describe("the small picture of a thing", () => {
  it("is all of it, made to fit; a picture and what is gone have none, and go by their names", () => {
    const st = page([], { captions: [{ id: 1, x: 0, y: 0, text: "H2SO4 (cat.)" }] });
    const small = (t: Thing) => smallPicture(st(), t, ACS_1996);
    expect(small({ thing: "caption", id: 1 })).toMatch(/^<svg [^>]*viewBox="[^"]+"[^>]*style="max-width:100%;max-height:100%[^>]*>.*cat/s);
    // (the propane whole, by any atom of it: two bonds)
    expect(small({ structure: 2 })).toBe(small({ structure: 1 }));
    expect(small({ structure: 2 })).not.toBe(small({ structure: 11 }));
    expect([small(pic(1)), small({ thing: "caption", id: 9 }), small({ structure: 99 })]).toEqual([null, null, null]);
    expect([thingName(st(), pic(1)), thingName(st(), { thing: "caption", id: 9 })]).toEqual(["1.png", "Words"]);
  });
});
