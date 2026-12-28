import { describe, expect, it } from "vitest";
import type { WorkspaceDocument } from "../document";
import { anyLevel, atomLevels, orderedThings, relationLevel, reordered, thingsOrdered, underneath } from "./pageOrder";

type Page = Pick<WorkspaceDocument, "model" | "relations" | "shapes" | "captions" | "arrows" | "pluses" | "cycles" | "inks" | "pictures" | "pdfs" | "texts" | "molecules3d">;

const atom = (id: number, level?: number) => ({ id, el: "C", x: id, y: 0, r: 0.9, ...(level ? { level } : {}) });
/** Two structures of two atoms, 1-2 and 3-4; two shapes, a caption, a picture and an arrow. */
function page(over: Partial<Record<keyof Page, unknown>> = {}): Page {
  return {
    model: { atoms: [atom(1), atom(2), atom(3), atom(4)], bonds: [{ id: 11, a: 1, b: 2, order: 1 }, { id: 12, a: 3, b: 4, order: 1 }] },
    relations: [],
    shapes: [{ id: 21 }, { id: 22 }, { id: 23 }],
    captions: [{ id: 31, x: 0, y: 0, text: "a" }],
    arrows: [{ id: 41 }],
    pluses: [{ id: 51, x: 0, y: 0 }],
    cycles: [],
    inks: [{ id: 61, pen: "marker" }, { id: 62, pen: "pen" }],
    pictures: [{ id: 71 }],
    pdfs: [],
    texts: [],
    molecules3d: [],
    ...over,
  } as unknown as Page;
}
/** What is on the page, from the back: each by its kind and id. */
const fromBack = (p: Page) => [...thingsOrdered(p)].sort(underneath).map((t) => `${t.kind} ${t.id}`);

const USUAL = ["picture 71", "shape 21", "shape 22", "shape 23", "marker 61", "structure 1", "structure 3", "arrow 41", "plus 51", "caption 31", "pen 62"];

describe("the order of the page's things", () => {
  it("is by kind and list where nothing was moved", () => {
    expect(anyLevel(page())).toBe(false);
    expect(fromBack(page())).toEqual(USUAL);
  });

  it("puts a shape over everything, and says one level alone", () => {
    const p = orderedThings(page(), { shapes: [21] }, true);
    expect(fromBack(p)).toEqual([...USUAL.filter((x) => x !== "shape 21"), "shape 21"]);
    expect(p.shapes!.map((s) => [s.id, s.level])).toEqual([[22, undefined], [23, undefined], [21, 1]]);
    expect(anyLevel(p)).toBe(true);
  });

  it("puts a structure under everything by any atom of it, all its atoms on one level", () => {
    const p = orderedThings(page(), { atoms: [4] }, false);
    expect(fromBack(p)).toEqual(["structure 3", ...USUAL.filter((x) => x !== "structure 3")]);
    expect(p.model.atoms.map((a) => a.level)).toEqual([undefined, undefined, -1, -1]);
  });

  it("keeps several chosen in the order they were among themselves, over the rest or under it", () => {
    const chosen = { shapes: [23, 21], captions: [31], atoms: [1] };
    const names = ["shape 21", "shape 23", "structure 1", "caption 31"];
    const rest = USUAL.filter((x) => !names.includes(x));
    expect(fromBack(orderedThings(page(), chosen, true))).toEqual([...rest, ...names]);
    expect(fromBack(orderedThings(page(), chosen, false))).toEqual([...names, ...rest]);
  });

  it("is the same page where the things chosen are there already, and where nothing is chosen", () => {
    const p = page();
    expect(orderedThings(p, { inks: [62] }, true)).toBe(p);
    expect(orderedThings(p, { pictures: [71] }, false)).toBe(p);
    expect(orderedThings(p, {}, true)).toBe(p);
    expect(orderedThings(p, { shapes: [999] }, true)).toBe(p);
  });

  it("says no level where kind and list alone give the order: shapes among shapes, and what is put back", () => {
    const only = page({ captions: [], arrows: [], pluses: [], inks: [], pictures: [], model: { atoms: [], bonds: [] } });
    const p = orderedThings(only, { shapes: [21] }, true);
    expect(p.shapes!.map((s) => s.id)).toEqual([22, 23, 21]);
    expect(anyLevel(p)).toBe(false);
    // (the caption back over the shape that was brought over it: as the page was, but the shape on the level above the drawing)
    const up = orderedThings(page(), { captions: [31] }, false);
    expect(fromBack(up)[0]).toBe("caption 31");
    const back = orderedThings(orderedThings(up, { captions: [31] }, true), { inks: [62] }, true);
    expect(fromBack(back)).toEqual(USUAL);
    expect(anyLevel(back)).toBe(false);
  });

  it("does not run up levels however often things are brought to the front", () => {
    let p = page();
    for (let i = 0; i < 20; i++) p = orderedThings(p, { shapes: [21 + (i % 3)] }, true);
    expect(Math.max(...thingsOrdered(p).map((t) => t.level))).toBe(1);
    for (let i = 0; i < 20; i++) p = orderedThings(p, i % 2 ? { shapes: [21] } : { captions: [31] }, true);
    expect(Math.max(...thingsOrdered(p).map((t) => t.level))).toBeLessThanOrEqual(3);
  });
});

describe("what is drawn on a structure", () => {
  const push = (id: number, from: number, to: number, level?: number) => ({ id, kind: "electrons", ends: [{ atom: from }, { atom: to }], ...(level !== undefined ? { level } : {}) });

  it("goes with its structure: on the highest level of those its ends are on", () => {
    const relations = [push(81, 1, 3), push(82, 1, 2)] as unknown as Page["relations"];
    const p = orderedThings(page({ relations }), { atoms: [3] }, true);
    const levels = atomLevels(p.model);
    expect(p.relations).toBe(relations);
    expect(levels.get(3)).toBe(1);
    expect(relationLevel(p.relations![0], levels, p.model)).toBe(1);
    expect(relationLevel(p.relations![1], levels, p.model)).toBe(0);
  });

  it("goes over another structure with its own, whichever of the two is listed first", () => {
    const over = (more: object) => atomLevels(orderedThings(page(more as never), { atoms: [3] }, true).model).get(3) ?? 0;
    const bare = { shapes: [], inks: [], arrows: [], pluses: [], captions: [], pictures: [] };
    // (nothing drawn on either: it is over the other as they are listed)
    expect(over(bare)).toBe(0);
    // (the other's arrow would lie over it, its own highlight, ring's fill or orbital under the other)
    expect(over({ ...bare, relations: [push(81, 1, 2)] })).toBe(1);
    expect(over({ ...bare, relations: [{ id: 81, kind: "orbital", ends: [{ atom: 3 }], shape: { form: "p" } }] })).toBe(1);
    expect(over({ ...bare, ringFills: { "3-4": "#ffe08a" } })).toBe(1);
    const lit = page().model.atoms.map((a) => (a.id === 3 ? { ...a, highlight: "#ffe08a" } : a));
    expect(over({ ...bare, model: { ...page().model, atoms: lit } })).toBe(1);
    // (what is its own to lie over: its own arrow, and the other's highlight)
    expect(over({ ...bare, relations: [push(81, 3, 4)] })).toBe(0);
    // (an arrow brought to the front, over the other's, listed after it)
    expect(orderedThings(page({ ...bare, relations: [push(82, 3, 4), push(81, 1, 2)] } as never), { relations: [82] }, true).relations!.map((r) => r.level)).toEqual([1, undefined]);
    expect(orderedThings(page({ ...bare, relations: [push(82, 3, 4)] } as never), { relations: [82] }, true).relations!.map((r) => r.level ?? 0)).toEqual([0]);
    // (there already: nothing changes)
    const p = orderedThings(page({ ...bare, relations: [push(81, 1, 2)] } as never), { atoms: [3] }, true);
    expect(orderedThings(p, { atoms: [3] }, true)).toBe(p);
  });

  it("has a level of its own once chosen by itself, 0 among them", () => {
    const relations = [push(81, 1, 2)] as unknown as Page["relations"];
    const under = orderedThings(page({ relations }), { relations: [81] }, false);
    expect(under.relations![0].level).toBe(-1);
    expect(under.model.atoms.every((a) => a.level === undefined)).toBe(true);
    // (its structure sent under: the arrow, on none of its own, goes along; one told to stay on 0 does not)
    const own = orderedThings(page({ relations: [push(81, 1, 2, 0)] }), { atoms: [1] }, false);
    expect(relationLevel(own.relations![0], atomLevels(own.model), own.model)).toBe(0);
    expect(atomLevels(own.model).get(1)).toBe(-1);
  });
});

describe("an orbital", () => {
  const EMPTY = { model: { atoms: [], bonds: [] }, captions: [], arrows: [], pluses: [], inks: [] };
  const free = (id: number, level?: number) => ({ id, kind: "orbital", ends: [], at: { x: 0, y: 0 }, shape: { form: "p", way: 90 }, ...(level !== undefined ? { level } : {}) });
  const held = (id: number, on: number, level?: number) => ({ id, kind: "orbital", ends: [{ atom: on }], shape: { form: "p" }, ...(level !== undefined ? { level } : {}) });

  it("free on the page is a thing by itself: over the shapes and under the drawing, till it is moved", () => {
    const p = page({ relations: [free(81), free(82)] });
    const usual = USUAL.flatMap((x) => (x === "marker 61" ? ["orbital 81", "orbital 82", x] : [x]));
    expect(anyLevel(p)).toBe(false);
    expect(fromBack(p)).toEqual(usual);
    const over = orderedThings(p, { relations: [81] }, true);
    expect(fromBack(over)).toEqual([...usual.filter((x) => x !== "orbital 81"), "orbital 81"]);
    expect(over.relations!.map((r) => r.level)).toEqual([1, undefined]);
    const under = orderedThings(over, { relations: [81] }, false);
    expect(fromBack(under)).toEqual(["orbital 81", ...usual.filter((x) => x !== "orbital 81")]);
    // (over what lies over it already, and nothing else moved: no level is said)
    expect(orderedThings(page({ relations: [free(81), free(82)], shapes: [], pictures: [], ...EMPTY }), { relations: [82] }, true).relations!.map((r) => r.level)).toEqual([undefined, undefined]);
  });

  it("on an atom goes with its structure, till it is brought over it by itself", () => {
    const relations = [held(81, 1), held(82, 1)] as unknown as Page["relations"];
    const whole = orderedThings(page({ relations }), { atoms: [1] }, true);
    expect(whole.relations).toBe(relations);
    expect(relationLevel(whole.relations![0], atomLevels(whole.model), whole.model)).toBe(1);
    const near = orderedThings(page({ relations }), { relations: [81] }, true);
    expect(near.relations!.map((r) => r.level)).toEqual([1, undefined]);
    expect(fromBack(near)).toEqual([...USUAL, "orbital 81"]);
    // (and sent under it again)
    const far = orderedThings(near, { relations: [81] }, false);
    expect(fromBack(far)[0]).toBe("orbital 81");
  });
});

describe("whether a change of the page changed what lies over what", () => {
  it("is so where something went to the front or the back, a shape over a shape too, and as that is undone", () => {
    const p = page();
    for (const chosen of [{ shapes: [21] }, { atoms: [3] }, { captions: [31] }]) {
      const q = orderedThings(p, chosen, !chosen.captions);
      expect(reordered(p, q)).toBe(true);
      expect(reordered(q, p)).toBe(true);
    }
    const relations = [{ id: 81, kind: "electrons", ends: [{ atom: 1 }, { atom: 2 }] }] as unknown as Page["relations"];
    const r = page({ relations });
    expect(reordered(r, orderedThings(r, { relations: [81] }, false))).toBe(true);
  });

  it("is not where things were moved, put there or taken away", () => {
    for (const p of [page(), orderedThings(page(), { shapes: [21], atoms: [1] }, true)]) {
      expect(reordered(p, p)).toBe(false);
      expect(reordered(p, { ...p, shapes: p.shapes!.map((s) => ({ ...s, x0: 5 })) as Page["shapes"] })).toBe(false);
      expect(reordered(p, { ...p, shapes: p.shapes!.slice(1) })).toBe(false);
      expect(reordered(p, { ...p, captions: [...p.captions!, { id: 99, x: 0, y: 0, text: "b", level: 4 }] as Page["captions"] })).toBe(false);
      const atoms = p.model.atoms.map((a) => ({ ...a, x: a.x + 1 }));
      expect(reordered(p, { ...p, model: { ...p.model, atoms } })).toBe(false);
    }
  });
});
