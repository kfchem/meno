import { describe, expect, it, vi } from "vitest";
import { createDocument } from "../../../../lib/doc/document";
import { inCurrentForm, WORKSPACE } from "../../../../lib/fileForms";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { byShareWhy, byShareOffered, sharesOf, sharesWithheld } from "../utils/molecule3d";
import { copiesAmong, COPIES_WHY } from "./copies";
import { watchCopies } from "./copiesWatch";
import { tableRows } from "./setTable";

// Water, its O-H lengths told apart where it is another conformer; a copy is the same one moved.
const W = [0, 0, 0, 0.96, 0, 0, -0.24, 0.93, 0];
const other = (d: number) => W.map((v, i) => (i === 3 ? v + d : v));
const moved = (f: number[]) => f.map((v, i) => v + (i % 3) + 1);
const E = [-76, -75.9992];
const set = (frame: number[], more: Partial<Molecule3D> = {}): Molecule3D => ({
  id: 1,
  at: { x: 0, y: 0 },
  atoms: ["O", "H", "H"].map((el, i) => ({ el, x: W[3 * i], y: W[3 * i + 1], z: W[3 * i + 2] })),
  bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
  frames: [frame],
  energies: E,
  conformerSet: true,
  mayHoldCopies: "ask",
  ...more,
});
const page = (...ms: Molecule3D[]): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), molecules3d: ms });
const settled = () => new Promise((r) => setTimeout(r, 0));
const first = (d: WorkspaceDocument) => d.molecules3d![0];

describe("whether copies of one conformer are among a set's", () => {
  it("is so of two within 0.01 A over all atoms, wherever they lie, and of no others", () => {
    const g = (...frames: number[][]) => copiesAmong({ atoms: set(W).atoms, bonds: set(W).bonds, frames });
    expect(g(W, moved(W))).toBe(true);
    expect(g(W, other(0.1), other(0.2), moved(other(0.1)))).toBe(true);
    // (one O-H longer by 0.1 A: some 0.05 A apart over its three atoms)
    expect(g(W, other(0.1), other(0.2))).toBe(false);
    expect(g(W)).toBe(false);
  });
});

describe("a set whose geometries are new", () => {
  it("says no share and nothing of copies until it is measured; then its shares, or why there are none - no step, not changed, past states too", async () => {
    for (const [frame, copies] of [[other(0.1), false], [moved(W), true]] as const) {
      const doc = createDocument(page(set([...frame])));
      doc.edit("name", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m, name: "water" })) }));
      doc.markSaved();
      const { undoLabel } = doc.history();
      const off = watchCopies(doc);
      expect([sharesOf(first(doc.getState())), sharesWithheld(first(doc.getState()))]).toEqual([undefined, null]);
      await settled();
      const m = first(doc.getState());
      expect(m.mayHoldCopies).toBe(copies ? true : undefined);
      expect(sharesOf(m)?.length).toBe(copies ? undefined : 2);
      expect(sharesWithheld(m)).toBe(copies ? COPIES_WHY : null);
      expect([doc.history().undoLabel, doc.history().dirty]).toEqual([undoLabel, false]);
      doc.undo();
      expect([first(doc.getState()).name, first(doc.getState()).mayHoldCopies]).toEqual([undefined, copies ? true : undefined]);
      off();
    }
  });

  it("is asked of once by its frames, and anew where they are others", async () => {
    const ask = vi.fn(async () => ({ copies: false, symmetry: [1, 1] }));
    const doc = createDocument(page(set(other(0.1))));
    const off = watchCopies(doc, ask);
    doc.edit("name", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m, name: "water" })) }));
    await settled();
    expect(ask).toHaveBeenCalledTimes(1);
    doc.edit("other frames", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => ({ ...m, frames: [other(0.2)], mayHoldCopies: "ask" as const })) }));
    await settled();
    expect(ask).toHaveBeenCalledTimes(2);
    off();
  });

  it("with no mark, but with nothing said yet of in how many ways each lies on itself, is measured for that: its shares come with it, no step, not changed", async () => {
    // (the first's two O-H alike, two ways; the other's not, one)
    const [bare, known] = [set(other(0.1), { mayHoldCopies: undefined }), set(other(0.1), { mayHoldCopies: undefined, symmetryNumbers: [2, 1] })];
    const doc = createDocument(page(bare));
    doc.markSaved();
    const off = watchCopies(doc);
    expect([sharesOf(first(doc.getState())), sharesWithheld(first(doc.getState()))]).toEqual([undefined, null]);
    await settled();
    expect(first(doc.getState())).toMatchObject({ symmetryNumbers: [2, 1] });
    // (0.0008 Eh over RT, 0.000944186 Eh, is 0.84729; e to the minus that 0.428574: 0.5 to 0.428574)
    expect(sharesOf(first(doc.getState()))!.map((x) => +x.toFixed(4))).toEqual([0.5385, 0.4615]);
    expect(doc.history().dirty).toBe(false);
    off();
    // (one that says it is not asked of again)
    const ask = vi.fn(async () => ({ copies: false }));
    watchCopies(createDocument(page(known, set(other(0.2), { mayHoldCopies: undefined, countsFrom: "search", degeneracies: [1, 2] }), set(other(0.3), { mayHoldCopies: undefined, partsAlone: true }))), ask)();
    expect(ask).not.toHaveBeenCalled();
  });

  it("held by a set off the page is answered too", async () => {
    const { id: _id, at: _at, ...held } = set(moved(W));
    const doc = createDocument({ ...page(), sets: [{ id: 5, collection: [held] }] } as unknown as WorkspaceDocument);
    const off = watchCopies(doc);
    await settled();
    expect(doc.getState().sets![0].collection![0].mayHoldCopies).toBe(true);
    off();
  });
});

describe("where a set would have shares but for its copies", () => {
  it("its table keeps the column, empty, and its menu the item, saying why - neither says a word while it is asked", () => {
    const shares = [0.7, 0.3];
    const row = (mark: Molecule3D["mayHoldCopies"]) => tableRows([set(other(0.1), { shares, mayHoldCopies: mark })], "conformers").map((r) => [r.share, r.copies]);
    expect(row(true)).toEqual([[undefined, true], [undefined, true]]);
    expect(row("ask")).toEqual([[undefined, "ask"], [undefined, "ask"]]);
    // (a program's own ensemble with no copies: its populations to the digit)
    expect(row(undefined)).toEqual([[0.7, undefined], [0.3, undefined]]);
    const menu = (mark: Molecule3D["mayHoldCopies"], together = true) => { const m = set(other(0.1), { mayHoldCopies: mark, ...(mark ? {} : { symmetryNumbers: [2, 1] }) }); return [byShareOffered(m, together), byShareWhy(m, together)]; };
    expect([menu(true), menu("ask"), menu(undefined), menu(true, false)]).toEqual([[false, COPIES_WHY], [false, undefined], [true, undefined], [false, undefined]]);
  });
});

describe("a file of an older form", () => {
  it("has each set of conformers asked of - on the page, held by a set, given by a run - and no other molecule", () => {
    const { mayHoldCopies: _m, ...old } = set(moved(W));
    const { conformerSet: _c, ...frames } = old;
    const runs = [{ results: { molecules: [old], rest: [frames], more: { later: { holds: "conformers", molecules: [old] } } } }];
    const read = inCurrentForm({ format: WORKSPACE, version: 7, molecules3d: [old, frames], sets: [{ collection: [old] }], steps: [{ runs }] }, WORKSPACE);
    if ("problem" in read) throw new Error(read.problem);
    const d = JSON.parse(JSON.stringify(read.data));
    const mark = (m: { mayHoldCopies?: unknown }) => m.mayHoldCopies;
    expect(d.molecules3d.map(mark)).toEqual(["ask", undefined]);
    const r = d.steps[0].runs[0].results;
    expect([d.sets[0].collection[0], r.molecules[0], r.rest[0], r.more.later.molecules[0]].map(mark)).toEqual(["ask", "ask", undefined, "ask"]);
  });

  it("has a count that was its search's own said to be so - one of a mirror image counted in, which left the atoms it swaps, not", () => {
    const from = (more: Partial<Molecule3D>) => {
      const read = inCurrentForm({ format: WORKSPACE, version: 7, molecules3d: [set(other(0.1), { mayHoldCopies: undefined, ...more })] }, WORKSPACE);
      if ("problem" in read) throw new Error(read.problem);
      return (JSON.parse(JSON.stringify(read.data)).molecules3d[0] as Molecule3D).countsFrom;
    };
    expect(from({ degeneracies: [1, 2] })).toBe("search");
    expect(from({ degeneracies: [1, 6], mirrors: [null, [0, 2, 1]] })).toBe("search");
    expect(from({ degeneracies: [1, 2], mirrors: [null, [0, 2, 1]] })).toBeUndefined();
    expect(from({})).toBeUndefined();
  });
});
