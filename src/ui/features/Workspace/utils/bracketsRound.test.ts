import { describe, expect, it } from "vitest";
import * as ops from "../document";
import type { Model, Shape } from "../store/types";
import { boxRound, bracketsFor, bracketsSaid, unitRound } from "./bracketsRound";

/** Atoms as given, numbered from 1 where they stand on a line a bond apart; bonds as [from, to, order]. */
type A = { el: string; charge?: number; x?: number; y?: number; radical?: number };
const model = (atoms: A[], bonds: [number, number, number?][]): Model => ({
  atoms: atoms.map((a, i) => ({ id: i + 1, el: a.el, x: a.x ?? 1.8 * i, y: a.y ?? 0, ...(a.charge ? { charge: a.charge } : {}) })),
  bonds: bonds.map(([a, b, order = 1], i) => ({ id: i + 1, a, b, order })),
}) as unknown as Model;

const docOf = (m: Model): ops.WorkspaceDocument => ({ ...ops.emptyWorkspaceDocument(), model: m, nextId: 100 });
const round = (m: Model, ids: number[], more: Partial<Shape> = {}): ops.WorkspaceDocument => ops.addShape(docOf(m), { kind: "brackets", ...boxRound(m, new Set(ids))!, around: ids, ...more });
const said = (d: ops.WorkspaceDocument) => bracketsSaid(d.shapes, d.model);

const ammonium = model([{ el: "N", charge: 1 }], []);
const propane = model([{ el: "C" }, { el: "C" }, { el: "C" }], [[1, 2], [2, 3]]);

describe("what brackets round whole structures say", () => {
  it("is the charge inside, which then stands at no atom: ammonium's +", () => {
    const s = said(round(ammonium, [1]));
    expect([...s.words.values()]).toEqual(["+"]);
    expect([...s.aside]).toEqual([1]);
    expect(s.wrong.size).toBe(0);
  });

  it("is the total of several: an iron(II) ion and six cyanides, 4-", () => {
    const atoms: A[] = [{ el: "Fe", charge: 2 }];
    const bonds: [number, number, number][] = [];
    for (let i = 0; i < 6; i++) {
      atoms.push({ el: "C", charge: -1, x: 4 + 4 * i, y: 5 }, { el: "N", x: 5.8 + 4 * i, y: 5 });
      bonds.push([2 * i + 2, 2 * i + 3, 3]);
    }
    const m = model(atoms, bonds);
    const s = said(round(m, m.atoms.map((a) => a.id)));
    expect([...s.words.values()]).toEqual(["4\u2212"]);
    expect(s.aside.size).toBe(7);
  });

  it("is nothing where there is no charge, or the charges come to none", () => {
    expect(said(round(propane, [1, 2, 3])).words.size).toBe(0);
    const zwitterion = model([{ el: "N", charge: 1 }, { el: "C" }, { el: "O", charge: -1 }], [[1, 2], [2, 3]]);
    const s = said(round(zwitterion, [1, 2, 3]));
    expect(s.words.size).toBe(0);
    expect(s.aside.size).toBe(0);
  });

  it("is nothing round a part of a structure, whose atoms keep their charges", () => {
    const m = model([{ el: "N", charge: 1 }, { el: "C" }, { el: "C" }], [[1, 2], [2, 3]]);
    const s = said(round(m, [1, 2]));
    expect(s.words.size).toBe(0);
    expect(s.aside.size).toBe(0);
  });

  it("counts a repeat unit's charge as often as its count says, and shows none where that is a letter", () => {
    // (an ionene's unit: one ammonium N between carbons)
    const chain = model([{ el: "C" }, { el: "N", charge: 1 }, { el: "C" }, { el: "C" }], [[1, 2], [2, 3], [3, 4]]);
    const inside = (count: string) => {
      const d = ops.bracketUnit(docOf(chain), new Set([2, 3]));
      const id = d.model.atoms[1].sgroups![0].id;
      const m = ops.updateUnit(d, id, { count }).model;
      return said(round(m, [1, 2, 3, 4]));
    };
    expect([...inside("3").words.values()]).toEqual(["3+"]);
    const letter = inside("n");
    expect(letter.words.size).toBe(0);
    expect(letter.aside.size).toBe(0);
  });

  it("is what is typed; a charge typed that is not the one inside is marked, with the reason, and changes nothing", () => {
    const right = said(round(ammonium, [1], { word: "+" }));
    expect(right.wrong.size).toBe(0);
    expect([...right.aside]).toEqual([1]);
    const wrong = said(round(ammonium, [1], { word: "2+" }));
    expect([...wrong.wrong.values()]).toEqual(["2+ is written, but what is inside has the charge +"]);
    expect([...wrong.words.values()]).toEqual(["2+"]);
    // (the atom's own charge stands at the atom then: nothing else says it)
    expect(wrong.aside.size).toBe(0);
    expect([...said(round(propane, [1, 2, 3], { word: "-" })).wrong.values()]).toEqual(["\u2212 is written, but what is inside has no charge"]);
  });

  it("is a double dagger, the atoms' charges where they are; with the charge after it, that charge shown there", () => {
    const dagger = said(round(ammonium, [1], { word: "\u2021" }));
    expect([...dagger.words.values()]).toEqual(["\u2021"]);
    expect(dagger.aside.size).toBe(0);
    expect(dagger.wrong.size).toBe(0);
    expect([...said(round(ammonium, [1], { word: "\u2021+" })).aside]).toEqual([1]);
  });
});

describe("a repeat unit's brackets", () => {
  const hexane = model([{ el: "C" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "C" }, { el: "C" }], [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]);

  it("go round one piece of a chain with two single bonds out of it, and nothing else", () => {
    expect(bracketsFor(hexane, new Set([3, 4]))).toBe("unit");
    expect(bracketsFor(hexane, new Set([3]))).toBe("unit");
    // (an end of the chain; two pieces of it; the whole of it)
    expect(bracketsFor(hexane, new Set([1, 2]))).toBe("round");
    expect(bracketsFor(hexane, new Set([1, 6]))).toBe("round");
    expect(bracketsFor(hexane, new Set([1, 2, 3, 4, 5, 6]))).toBe("round");
    // (a double bond out)
    expect(bracketsFor(model([{ el: "C" }, { el: "C" }, { el: "C" }], [[1, 2, 2], [2, 3]]), new Set([2]))).toBe("round");
  });

  it("are put once, with n; their count written, round or square; taken away without the atoms", () => {
    const d = ops.bracketUnit(docOf(hexane), new Set([3, 4]));
    const id = unitRound(d.model, new Set([3, 4]))!;
    expect(id).toBe(100);
    expect(d.nextId).toBe(101);
    expect(d.model.atoms[2].sgroups).toEqual([{ id: 100, type: "SRU", label: "n" }]);
    expect(ops.bracketUnit(d, new Set([3, 4]))).toBe(d);
    const of = (x: ops.WorkspaceDocument) => x.model.atoms[3].sgroups![0];
    expect(of(ops.updateUnit(d, id, { count: " 12 " })).label).toBe("12");
    expect(of(ops.updateUnit(ops.updateUnit(d, id, { count: "12" }), id, { count: "" })).label).toBe("n");
    const paren = ops.updateUnit(d, id, { round: true });
    expect(of(paren).bracketStyle).toBe("paren");
    expect(of(ops.updateUnit(paren, id, { count: "3" })).bracketStyle).toBe("paren");
    expect(of(ops.updateUnit(paren, id, { round: false })).bracketStyle).toBeUndefined();
    const gone = ops.putMark(d, { unit: id }, null);
    expect(gone.model.atoms).toHaveLength(6);
    expect(gone.model.atoms.some((a) => a.sgroups)).toBe(false);
  });

  it("of one within another: the inner one within none, once the outer is taken away", () => {
    const m: Model = { ...hexane, atoms: hexane.atoms.map((a) => ({ ...a, ...([2, 3, 4, 5].includes(a.id) ? { sgroups: [{ id: 8, type: "SRU" as const, label: "m" }, ...([3, 4].includes(a.id) ? [{ id: 9, type: "SRU" as const, label: "n", parent: 8 }] : [])] } : {}) })) };
    const d = ops.putMark(docOf(m), { unit: 8 }, null);
    expect(d.model.atoms[2].sgroups).toEqual([{ id: 9, type: "SRU", label: "n" }]);
    expect(d.model.atoms[1].sgroups).toBeUndefined();
  });
});
