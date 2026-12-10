import { describe, expect, it } from "vitest";
import { addLink, appendModel, deleteParts, emptyWorkspaceDocument, relayout, removePush, replaceModel, turnPushesOver, updateLink, type WorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { partToCopy, readRecord, recordText } from "./copyPaste";
import { linkShapes, linkTargetAt, linkWords } from "./links";
import { linkFromMenu } from "./menuTarget";
import { labelSetOf, layoutMolecule } from "../../../../lib/chem/layout2d";
import { linkOutlines, pointAt } from "../../../../lib/chem/pushArrow";
import { linkMeasures, fromOutside, crossingsOf, laidOf, writtenH, TIP_LABEL_CLEAR } from "../../../../lib/chem/relationArrow";
import { styleOf, DEFAULT_STYLE_CHOICE } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { withLinkGroups, LINK_FIELD } from "../../../../lib/chem/linkSgroups";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { editorModelOf } from "./io";
import type { Relation, RelationShape } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";

const B = NOMINAL_BOND_LENGTH;
// propan-1-ol as a zigzag, C2 at the top, its OH at C3's end, and a drawn H on C1:
// C1(1) - C2(2) - C3(3) - O(4), H(5) on C1
const model: Model = {
  atoms: [
    { id: 1, el: "C", x: 0, y: 0, r: 0.9 },
    { id: 2, el: "C", x: 0.866 * B, y: 0.5 * B, r: 0.9 },
    { id: 3, el: "C", x: 1.732 * B, y: 0, r: 0.9 },
    { id: 4, el: "O", x: 2.598 * B, y: 0.5 * B, r: 0.9 },
    { id: 5, el: "H", x: -0.866 * B, y: 0.5 * B, r: 0.9 },
  ],
  bonds: [
    { id: 10, a: 1, b: 2, order: 1 },
    { id: 11, a: 2, b: 3, order: 1 },
    { id: 12, a: 3, b: 4, order: 1 },
    { id: 13, a: 1, b: 5, order: 1 },
  ],
};
const start = (): WorkspaceDocument => ({ ...emptyWorkspaceDocument(), model, nextId: 20 });
/** An arrow between atoms as the page holds it. */
const link = (id: number, from: Ref, to: Ref, shape?: RelationShape): Relation => ({ id, kind: "link", ends: [from, to], ...(shape ? { shape } : {}) });

describe("arrows between atoms in the document", () => {
  it("are added between two atoms, or an atom's written H, and never from an atom to itself or onto a bond", () => {
    const d = addLink(addLink(start(), { atom: 5 }, { atom: 3 }), { atom: 4, h: true }, { atom: 1 });
    expect(d.relations).toEqual([link(1, { atom: 5 }, { atom: 3 }), link(2, { atom: 4, h: true }, { atom: 1 })]);
    expect(addLink(start(), { atom: 1 }, { atom: 1 })).toEqual(start());
    expect(addLink(start(), { atom: 4, h: true }, { atom: 4 })).toEqual(start());
    expect(addLink(start(), { atom: 1 }, { atom: 99 })).toEqual(start());
    expect(addLink(start(), { atom: 1 }, { bond: 10 } as Ref)).toEqual(start());
  });

  it("change their heads, their head's shape, their line and their side, and go", () => {
    let d = addLink(start(), { atom: 5 }, { atom: 3 });
    d = updateLink(d, 1, { heads: [false, true], head: "filled", dash: true, side: -1 });
    expect(d.relations![0]).toEqual(link(1, { atom: 5 }, { atom: 3 }, { heads: [false, true], head: "filled", dash: true, side: -1 }));
    d = updateLink(d, 1, { heads: [true, true], head: "open", dash: false, side: null, to: { atom: 4, h: true } });
    expect(d.relations![0]).toEqual(link(1, { atom: 5 }, { atom: 4, h: true }));
    // (a change that changes nothing is no step; ends that would not be two atoms are not taken)
    expect(updateLink(d, 1, { heads: [true, true] })).toBe(d);
    expect(updateLink(d, 1, { to: { atom: 5 } })).toBe(d);
    expect(removePush(d, 1).relations).toEqual([]);
  });

  it("go with an end's atom in the same step, and a written H's end with its atom", () => {
    const d = addLink(addLink(start(), { atom: 5 }, { atom: 3 }), { atom: 4, h: true }, { atom: 2 });
    expect(deleteParts(d, [5], []).relations).toEqual([link(2, { atom: 4, h: true }, { atom: 2 })]);
    expect(deleteParts(d, [4], []).relations).toEqual([link(1, { atom: 5 }, { atom: 3 })]);
    // (a bond deleted takes no arrow between atoms: its atoms stay)
    expect(deleteParts(d, [], [10]).relations).toHaveLength(2);
  });

  it("keep the side they were set on through a Clean-up, and are set on the other by a turn over of both ends", () => {
    const d = updateLink(addLink(start(), { atom: 5 }, { atom: 3 }), 1, { side: 1 });
    expect(turnPushesOver(d, new Set([1, 2, 3, 5])).relations![0].shape?.side).toBe(-1);
    expect(turnPushesOver(d, new Set([5])).relations![0].shape?.side).toBe(1);
    const cleaned = relayout(d, { atoms: [{ id: 5, x: -1, y: 1 }, { id: 3, x: 2, y: 0 }], bonds: [] });
    expect(cleaned.relations![0].shape?.side).toBe(1);
  });

  it("are pasted with their atoms, on their new ids, and copied only with both ends", () => {
    const drawn = { ...model, relations: [link(7, { atom: 5 }, { atom: 3 }, { heads: [false, true] }), link(8, { atom: 4, h: true }, { atom: 1 })] };
    const d = appendModel({ ...start(), nextId: 100, nextRelationId: 5 }, drawn);
    const ids = d.model.atoms.slice(5).map((a) => a.id);
    expect(d.relations).toEqual([link(5, { atom: ids[4] }, { atom: ids[2] }, { heads: [false, true] }), link(6, { atom: ids[3], h: true }, { atom: ids[0] })]);
    const part = partToCopy(drawn, { atoms: new Set([1, 2, 3, 5]), bonds: new Set([10, 11, 13]) }, null)!;
    expect(part.relations).toEqual([link(7, { atom: 5 }, { atom: 3 }, { heads: [false, true] })]);
    expect(readRecord(recordText(part))!.relations).toEqual(part.relations);
  });
});

describe("arrows between atoms in a MOL file", () => {
  it("are written as a data Sgroup over their two atoms and read back as the arrows they were", () => {
    const relations = [link(1, { atom: 5 }, { atom: 3 }, { heads: [false, true], head: "filled", side: -1 }), { ...link(2, { atom: 4, h: true }, { atom: 2 }, { dash: true }), color: "#cc0000" }];
    const text = writeMolfile(withLinkGroups(model, relations));
    expect(text).toContain(LINK_FIELD);
    expect(text.match(/M {2}STY/g)?.length).toBeGreaterThan(0);
    const read = editorModelOf(moleculesToEditorModel(readMoleculesFromText(text, "mol")).model);
    const d = replaceModel(emptyWorkspaceDocument(), read);
    // (the file's atoms numbered in its order: H5 is its fifth, C3 its third)
    expect(d.relations).toEqual([link(1, { atom: 5 }, { atom: 3 }, { heads: [false, true], head: "filled", side: -1 }), { ...link(2, { atom: 4, h: true }, { atom: 2 }, { dash: true }), color: "#cc0000" }]);
    // (and the atoms keep no group of it)
    expect(d.model.atoms.some((a) => a.sgroups?.length)).toBe(false);
    // (added beside a drawing, on its new ids)
    const added = appendModel({ ...start(), nextId: 100 }, read);
    expect(added.relations).toHaveLength(2);
  });
});

describe("arrows between atoms as the drawing lays them", () => {
  const style = styleOf(DEFAULT_STYLE_CHOICE);
  const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const layout = layoutMolecule(model.atoms, layoutBonds(model.bonds, index), opts, (style.bondLengthPt * 96) / 72 / B);
  const lm = linkMeasures(style, B);
  const atoms = model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el }));

  it("R8: comes to the H written in OH, past its ink, from outside, crossing no bond", () => {
    const [one] = linkShapes([link(1, { atom: 5 }, { atom: 4, h: true })], atoms, model.bonds, layout, opts, opts.fontPx, lm);
    expect(one).toBeTruthy();
    const label = layout.texts.find((t) => t.atom === index.get(4))!;
    expect(label.text).toMatch(/OH|HO/);
    // (the tip near the H of the label, not its O: nearer the H's side of the label's middle)
    const o = model.atoms[3];
    // (an arrow between atoms ends only on atoms)
    const atOf = (e: typeof one.to) => {
      if (!("atom" in e)) throw new Error("an end not on an atom");
      return e.atom;
    };
    const h = atOf(one.to);
    expect(Math.hypot(h.x - o.x, h.y - o.y)).toBeGreaterThan(0.3 * opts.fontPx);
    const laid = laidOf(one.shape, [atOf(one.from), h]);
    expect(crossingsOf(laid.pts, model.bonds.map((b) => [model.atoms[index.get(b.a)!], model.atoms[index.get(b.b)!]] as const))).toHaveLength(0);
    // (R1: the tip stands TIP_LABEL_CLEAR em past the H's ink, never in it; R2: its last tenth comes from outside, not across the O)
    const w = writtenH(label, opts.fontPx, labelSetOf(opts))!;
    const d = { x: one.shape.end.x - w.at.x, y: one.shape.end.y - w.at.y };
    const pad = (TIP_LABEL_CLEAR - 0.01) * opts.fontPx;
    expect(d.x > w.box.right + pad || d.x < -w.box.left - pad || d.y > w.box.top + pad || d.y < -w.box.bottom - pad).toBe(true);
    const c3 = model.atoms[2];
    const toC3 = { x: c3.x - o.x, y: c3.y - o.y };
    const l = Math.hypot(toC3.x, toC3.y);
    expect(fromOutside(one.shape, { at: w.at, away: [...w.away, { x: toC3.x / l, y: toC3.y / l }] }, 1)).toBe(true);
  });

  it("is drawn the same from the same drawing: the canvas's outlines and a picture's from one laying", () => {
    const one = linkShapes([link(1, { atom: 5 }, { atom: 3 })], atoms, model.bonds, layout, opts, opts.fontPx, lm)[0];
    const two = linkShapes([link(1, { atom: 5 }, { atom: 3 })], atoms, model.bonds, layout, opts, opts.fontPx, lm)[0];
    expect(two.shape).toEqual(one.shape);
    expect(linkOutlines(one.shape, [true, true], "open", false, lm).length).toBe(3);
    expect(pointAt(one.shape, 0.5).y).toBeGreaterThan(Math.max(...model.atoms.map((a) => a.y)) - B);
  });

  it("ends where the pointer is let go: an atom, or the H written in its label where the pointer is nearer it", () => {
    const label = layout.texts.find((t) => t.atom === index.get(4))!;
    expect(linkTargetAt({ x: model.atoms[2].x, y: model.atoms[2].y }, { atomId: null }, atoms, layout, opts, opts.fontPx, B)).toEqual({ atom: 3 });
    expect(linkTargetAt({ x: 99, y: 99 }, { atomId: null }, atoms, layout, opts, opts.fontPx, B)).toBeNull();
    // (on OH's H: the H, on its O: the O)
    const hx = label.text.startsWith("O") ? model.atoms[3].x + 0.7 * opts.fontPx : model.atoms[3].x - 0.7 * opts.fontPx;
    expect(linkTargetAt({ x: hx, y: model.atoms[3].y }, { atomId: 4 }, atoms, layout, opts, opts.fontPx, B)).toEqual({ atom: 4, h: true });
    expect(linkTargetAt({ x: model.atoms[3].x, y: model.atoms[3].y }, { atomId: 4 }, atoms, layout, opts, opts.fontPx, B)).toEqual({ atom: 4 });
  });

  it("says what it ties: each end by its element and its place in its structure, an H by the atom it is on", () => {
    expect(linkWords(link(1, { atom: 5 }, { atom: 3 }), atoms, model.bonds)).toBe("H on C1 - C3");
    expect(linkWords(link(1, { atom: 4, h: true }, { atom: 2 }), atoms, model.bonds)).toBe("H on O4 - C2");
  });

  it("is begun from an atom's menu at the atom, and from a bond's at its drawn H, else at its atom nearer the click", () => {
    expect(linkFromMenu({ kind: "atom", id: 3, at: { x: 0, y: 0 } }, model)).toEqual({ atom: 3 });
    expect(linkFromMenu({ kind: "bond", id: 13, at: { x: 0, y: 0 } }, model)).toEqual({ atom: 5 });
    expect(linkFromMenu({ kind: "bond", id: 11, at: { x: 1.6 * B, y: 0 } }, model)).toEqual({ atom: 3 });
    expect(linkFromMenu({ kind: "push", id: 1, at: { x: 0, y: 0 } }, model)).toBeNull();
  });
});
