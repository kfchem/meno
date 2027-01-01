/**
 * A reaction arrow beside a structure Clean up lays out wider than it stood (./arrowsClear): its end is drawn back off the structure's
 * bonds, labels and lone pairs - as far as it stood off before, up to a bond - and nothing else on the page changes for it.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { arrowLines, arrowOfLines } from "../../../../lib/chem/arrowBranches";
import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import { styleOf } from "../../../../lib/chem/style";
import { cleanUp } from "../chem/cleanUp";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, EditorState, Model } from "../store/types";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { pushMeasures } from "../../../../lib/chem/pushArrow";
import { arrowsCleared, LEFT_LEAST, TOUCH } from "./arrowsClear";
import { labelBoxes } from "./labelBoxes";
import { pushShapes } from "./pushes";

/** Ethanol drawn as a straight column about (`x`, 0), its O at the top: Clean up lays it level, a bond wider to either side and more. `el`, what stands in its O's place. */
const column = (x: number, id0: number, el = "O"): Model => ({
  atoms: ["C", "C", el].map((e, i) => ({ id: id0 + i, el: e, x, y: (i - 1) * L, r: 0.3 })) as Model["atoms"],
  bonds: [{ id: id0 + 3, a: id0, b: id0 + 1, order: 1 }, { id: id0 + 4, a: id0 + 1, b: id0 + 2, order: 1 }],
});

/** A page of `models` and an arrow from `from` to `to`, level, its corners `corners`. */
function page(models: Model[], from: number, to: number, more: Partial<Arrow> = {}) {
  const doc = createWorkspaceDocument();
  const arrow = { id: 1, x: (from + to) / 2, y: 0, angle: 0, length: to - from, ...more } as Arrow;
  doc.reset({ ...doc.getState(), model: { atoms: models.flatMap((m) => m.atoms), bonds: models.flatMap((m) => m.bonds) }, arrows: [arrow], nextId: 1000, nextArrowId: 2 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  return { doc, store, st, arrow: () => st().arrows[0], ends: () => arrowEnds(st().arrows[0]) };
}

/** The right side of the labels and atoms of a page's structures left of `x`, and the left side of those right of it. */
const sides = (st: EditorState, x: number) => {
  const style = styleOf(st.docStyle);
  const xs = [...st.model.atoms.map((a) => [a.x, a.x]), ...labelBoxes(st.model as Model, style).map((b) => [b.x0, b.x1])];
  return { left: Math.max(...xs.filter(([p]) => p < x).map(([, q]) => q)), right: Math.min(...xs.filter(([p]) => p > x).map(([p]) => p)) };
};

/** The dots of the page's electron arrows' lone pairs. */
function dots(st: EditorState) {
  const style = styleOf(st.docStyle);
  const opts = editorLayoutOptions(style);
  const atoms = st.model.atoms.map((a) => layoutAtomOf(a));
  const layout = layoutByStructure(atoms, layoutBonds(st.model.bonds, new Map(atoms.map((a, i) => [a.id, i]))), opts, 1, structureLayouts());
  return pushShapes(st.relations, atoms, st.model.bonds, layout, opts, opts.fontPx, pushMeasures(style, L)).flatMap((p) => p.shape.dots);
}

describe("an arrow beside what Clean up lays out", () => {
  it("starts a bond clear of an OH that came over its tail, its point where it was, its words over its middle; a second Clean up changes nothing, one undo brings all back", async () => {
    const p = page([column(0, 1)], L, 8 * L);
    p.st().addCaption("PCC", 4.5 * L, 0.6 * L, 1);
    const before = p.arrow();
    const words = p.st().captions[0];
    expect(sides(p.st(), 3 * L).left).toBeLessThan(L);
    await cleanUp(p.store, null);
    const { left } = sides(p.st(), 3 * L);
    expect(left).toBeGreaterThan(L);
    // (a bond off it - from its bonds, its label's box -, or less than that by how much lower than the arrow it lies)
    expect(p.ends().from.x - left).toBeGreaterThan(0.5 * L);
    expect(p.ends().from.x - left).toBeLessThanOrEqual(L + 1e-6);
    expect([p.ends().to.x, p.ends().to.y, p.ends().from.y].map((v) => v / L)).toEqual([expect.closeTo(8, 6), expect.closeTo(0, 6), expect.closeTo(0, 6)]);
    expect(p.st().captions[0].x - words.x).toBeCloseTo(p.arrow().x - before.x, 9);
    const once = p.arrow();
    await cleanUp(p.store, null);
    expect(p.arrow()).toBe(once);
    p.doc.undo();
    expect([p.arrow(), p.st().model.atoms[0].x]).toEqual([before, 0]);
  });

  it("keeps clear of an electron arrow's lone pair, as of a label", async () => {
    // (acetaldehyde's O, its pair drawn to the bond beside it, past its letter: the arrow a quarter of a bond over the pair, clear of the letter)
    const aldehyde = column(0, 1);
    aldehyde.bonds[1] = { ...aldehyde.bonds[1], order: 2 };
    const cleaned = async (more: Partial<Arrow>) => {
      const p = page([aldehyde], 0, 8 * L, more);
      p.st().addPush({ atom: 3 }, { bond: 5 }, false);
      await cleanUp(p.store, null);
      return p;
    };
    const far = dots((await cleaned({ y: 50 * L })).st()).sort((a, b) => b.c.x - a.c.x);
    expect(far.length).toBe(2);
    const [{ c: at }] = far;
    const y = at.y + L / 4;
    const p = await cleaned({ x: at.x + 4 * L, y, length: 8 * L });
    const { from } = p.ends();
    expect(y - Math.max(...labelBoxes(p.st().model as Model, styleOf(p.st().docStyle)).map((b) => b.y1))).toBeGreaterThan(TOUCH);
    for (const { c, r } of dots(p.st())) expect(Math.hypot(from.x - c.x, from.y - c.y) - r).toBeGreaterThan(0.7 * L);
  });

  it("at its point too; and stays as far off as it stood, where that was less than a bond", async () => {
    // (the arrow's line half a bond off a column of plain carbons, which comes over it)
    const p = page([column(9 * L, 1, "C")], L, 8.5 * L);
    await cleanUp(p.store, null);
    const { right } = sides(p.st(), 5 * L);
    expect(right).toBeLessThan(8.5 * L);
    expect(p.ends().from.x).toBeCloseTo(L, 6);
    const ink = p.st().model.atoms.map((a) => Math.hypot(a.x - p.ends().to.x, a.y));
    expect(Math.min(...ink)).toBeGreaterThan(0.5 * L - 1e-6);
    expect(right - p.ends().to.x).toBeLessThan(0.5 * L + 1e-6);
  });

  it("is the very arrow it was where nothing touches it: well off, under a reagent, and beside a structure left as it is", async () => {
    const far = page([column(0, 1)], 3 * L, 8 * L);
    const under = page([{ ...column(4.5 * L, 1), atoms: column(4.5 * L, 1).atoms.map((a) => ({ ...a, y: a.y + 0.5 * L })) }], L, 8 * L);
    for (const p of [far, under]) {
      const was = p.arrow();
      await cleanUp(p.store, null);
      expect(p.doc.history().undoLabel).toBe("clean up");
      expect(p.arrow()).toBe(was);
    }
    // (an arrow that starts under an OH beside a structure nobody cleaned up stays the chemist's)
    const p = page([column(0, 1), column(20 * L, 11)], 0.1 * L, 8 * L);
    const [was, there] = [p.arrow(), p.doc.getState()];
    const now = { ...there, model: { ...there.model, atoms: there.model.atoms.map((a) => (a.id > 10 ? { ...a, x: a.x + L } : a)) } };
    expect(arrowsCleared(there, now)).toBe(now);
    expect(p.arrow()).toBe(was);
  });

  it("is drawn back no shorter than a bond and a half; one a structure lies right across stays as it is", async () => {
    const both = page([column(0, 1), column(4.6 * L, 11)], 1.2 * L, 3.8 * L);
    await cleanUp(both.store, null);
    expect(both.arrow().length).toBeCloseTo(LEFT_LEAST, 6);
    const across = page([column(0, 1)], 0.5 * L, 2.1 * L);
    const was = across.arrow();
    await cleanUp(across.store, null);
    expect(across.arrow()).toBe(was);
  });

  it("with a corner or several heads, at each of its ends along the stretch it is on, the rest of its lines where they were", async () => {
    // (from the structure, along and then down; and, of the other, a branch up to a second head, leaving the line a bond and a half from its tail)
    const line = [{ x: L, y: 0 }, { x: 8 * L, y: 0 }, { x: 8 * L, y: -4 * L }];
    const branch = [{ x: 4 * L, y: 0 }, { x: 4 * L, y: 4 * L }];
    for (const lines of [{ line, branches: [] }, { line, branches: [branch] }]) {
      const p = page([column(0, 1)], L, 8 * L, arrowOfLines(lines, true) as Partial<Arrow>);
      const pts = arrowLines(p.arrow());
      await cleanUp(p.store, null);
      const now = arrowLines(p.arrow());
      expect(now.line[0].x).toBeGreaterThan(pts.line[0].x + TOUCH);
      expect(now.line[0].y).toBeCloseTo(0, 6);
      const rest = (l: typeof pts) => [...l.line.slice(1), ...l.branches.flat()].flatMap((q) => [q.x, q.y]);
      expect(rest(now)).toEqual(rest(pts).map((v) => expect.closeTo(v, 6)));
    }
  });
});
