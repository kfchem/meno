import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { newOnTop } from "./newOnTop";

const empty = createWorkspaceDocument().getState();
const atom = (id: number, x: number, level?: number) => ({ id, el: "C", x, y: 0, r: 0.9, ...(level ? { level } : {}) });
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 });
const rect = (id: number, x: number, level?: number) => ({ id, kind: "rect", x0: x - 3, y0: -3, x1: x + 3, y1: 3, fill: "#ffe08a", ...(level ? { level } : {}) });
const words = (id: number, x: number, level?: number) => ({ id, x, y: 0, text: "ab", ...(level ? { level } : {}) });
const doc = (over: object): WorkspaceDocument => ({ ...empty, ...over }) as WorkspaceDocument;

/** A page with a filled box brought to the front at 0, on level 2, and one on 0 at 20; a structure at 40. */
const before = doc({ shapes: [rect(1, 0, 2), rect(2, 20)], model: { atoms: [atom(11, 40), atom(12, 41.5)], bonds: [bond(13, 11, 12)] } });

/** The levels of the page's captions once `more` are put on it at once. */
const put = (more: object[], on = before) => newOnTop(doc({ ...on, captions: more }), on).captions!.map((c) => c.level ?? 0);

describe("what an edit puts on the page", () => {
  it("lies on the highest thing it is put on, and is on 0 elsewhere", () => {
    expect(put([words(5, 0)])).toEqual([2]);
    expect(put([words(6, 20)])).toEqual([0]);
    expect(put([words(7, 90)])).toEqual([0]);
  });

  it("goes on together where several are put down at once, in the order they had", () => {
    expect(put([words(5, 0), words(6, 90)])).toEqual([2, 2]);
    // (copied from a page with levels of its own: they go on over the one under them)
    expect(put([words(5, 0), words(6, 1, 4)])).toEqual([2, 3]);
  });

  it("takes what lies on a structure on a level of its own along with it, over it or under it as it was", () => {
    const on = (id: number, level: number) => ({ id, kind: "orbital", ends: [{ atom: 51 }], shape: { form: "p", way: 90 }, level });
    const pasted = (x: number, lies: number | undefined, relations: object[]) => {
      const model = { atoms: [...before.model.atoms, atom(51, x, lies), atom(52, x + 1.5, lies)], bonds: [...before.model.bonds, bond(53, 51, 52)] };
      const out = newOnTop(doc({ ...before, model, relations }), before);
      return [out.model.atoms.find((a) => a.id === 51)!.level ?? 0, ...out.relations!.map((r) => r.level)];
    };
    // (on the box on 2: its orbital not left behind the box)
    expect(pasted(0, undefined, [on(60, 1)])).toEqual([2, 3]);
    expect(pasted(0, undefined, [on(60, -1)])).toEqual([3, 2]);
    // (on nothing: a structure that was sent to the back, its orbital told to stay)
    expect(pasted(90, -1, [on(60, 0)])).toEqual([0, 1]);
  });

  it("does not move what was there, nor make anything anew where nothing is put down", () => {
    const moved = doc({ ...before, shapes: [rect(1, 0, 2), rect(2, 1)] });
    expect(newOnTop(moved, before)).toBe(moved);
    expect(newOnTop(before, before)).toBe(before);
  });

  it("is an orbital put down free, or taken off its atom there; one on an atom lies as that does", () => {
    const orbital = (id: number, where: object) => ({ id, kind: "orbital", ends: [], shape: { form: "p", way: 90 }, ...where });
    const at = (x: number) => ({ at: { x, y: 0 } });
    const lies = (was: object[], now: object[]) => newOnTop(doc({ ...before, relations: now }), doc({ ...before, relations: was })).relations!.map((r) => r.level);
    expect(lies([], [orbital(5, at(0))])).toEqual([2]);
    expect(lies([], [orbital(5, at(90)), orbital(6, { ends: [{ atom: 11 }] })])).toEqual([undefined, undefined]);
    expect(lies([orbital(5, { ends: [{ atom: 11 }] })], [orbital(5, at(0))])).toEqual([2]);
    // (carried on, it keeps the level it has, as anything does; and its own, taken off its atom)
    expect(lies([orbital(5, at(90))], [orbital(5, at(0))])).toEqual([undefined]);
    expect(lies([orbital(5, { ends: [{ atom: 11 }], level: 3 })], [orbital(5, { ...at(0), level: 3 })])).toEqual([3]);
  });

  it("is on a molecule in 3D as far as that reaches from where it stands", () => {
    const page = doc({ molecules3d: [{ id: 1, at: { x: 30, y: 0 }, atoms: [], bonds: [], level: 1 }] });
    const on = (x: number) => newOnTop(doc({ ...page, captions: [words(5, x)] }), page, () => ({ x0: -8, y0: -2, x1: 8, y1: 2 })).captions![0].level ?? 0;
    expect([on(37), on(0), on(45)]).toEqual([1, 0, 0]);
  });

  it("has nothing to do on a page without levels, or on one all of which is new", () => {
    const flat = doc({ ...before, shapes: [rect(1, 0)] });
    const typed = doc({ ...flat, captions: [words(5, 0)] });
    expect(newOnTop(typed, flat)).toBe(typed);
    const opened = doc({ shapes: [rect(1, 0, 2)], captions: [words(5, 0)] });
    expect(newOnTop(opened, empty)).toBe(opened);
    expect(newOnTop(opened)).toBe(opened);
  });

  it("has a structure drawn on or joined all on one level: the highest that was there", () => {
    const atoms = [atom(11, 40, 1), atom(12, 41.5, 1), atom(21, 60)];
    const was = doc({ ...before, model: { atoms, bonds: [bond(13, 11, 12)] } });
    const levels = (next: object) => newOnTop(doc({ ...was, model: next }), was).model.atoms.map((a) => a.level ?? 0);
    expect(levels({ atoms: [...atoms, atom(22, 43)], bonds: [bond(13, 11, 12), bond(14, 12, 22)] })).toEqual([1, 1, 0, 1]);
    expect(levels({ atoms, bonds: [bond(13, 11, 12), bond(14, 12, 21)] })).toEqual([1, 1, 1]);
    // (a new one on the filled box: on the box's level)
    expect(levels({ atoms: [...atoms, atom(31, 0)], bonds: [bond(13, 11, 12)] })).toEqual([1, 1, 0, 2]);
  });
});
