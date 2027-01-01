import { describe, expect, it } from "vitest";
import { addLink, appendModel, createWorkspaceDocument, deleteParts, emptyWorkspaceDocument, expandAbbreviation, moveAtom, relayout, removePush, replaceModel, setAtomChemistry, turnPushesOver, updateBond, updateLink, type WorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { partToCopy, readRecord, recordText } from "./copyPaste";
import { drawnHydrogenEnds, linkShapes, linkTargetAt, linkWords } from "./links";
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

  it("go with the H a label wrote, once an edit leaves none written there - in that edit's step, and undo brings both back", () => {
    // (propan-1-ol's OH: an arrow from its H, and one from its O)
    const doc = createWorkspaceDocument();
    const onH = link(1, { atom: 4, h: true }, { atom: 2 });
    const onO = link(2, { atom: 4 }, { atom: 1 });
    doc.reset({ ...start(), relations: [onH, onO], nextRelationId: 3 });
    const after = (edit: (d: WorkspaceDocument) => WorkspaceDocument) => {
      doc.edit("edit", edit);
      const { relations } = doc.getState();
      doc.undo();
      expect(doc.getState().relations).toEqual([onH, onO]);
      return relations;
    };
    // (C=O; a methyl drawn on the O; the O made a chloride, or an alkoxide)
    expect(after((d) => updateBond(d, 12, { order: 2 }))).toEqual([onO]);
    expect(after((d) => ({ ...d, model: { atoms: [...d.model.atoms, { id: 6, el: "C", x: 3.464 * B, y: 0, r: 0.9 }], bonds: [...d.model.bonds, { id: 14, a: 4, b: 6, order: 1 }] } }))).toEqual([onO]);
    expect(after((d) => setAtomChemistry(d, 4, { el: "Cl", charge: 0 }))).toEqual([onO]);
    expect(after((d) => setAtomChemistry(d, 4, { el: "O", charge: -1 }))).toEqual([onO]);
    // (still written, or not touched: NH2, OH2+, another atom's, a move - each arrow the same object)
    for (const edit of [(d: WorkspaceDocument) => setAtomChemistry(d, 4, { el: "N", charge: 0 }), (d: WorkspaceDocument) => setAtomChemistry(d, 4, { el: "O", charge: 1 }), (d: WorkspaceDocument) => setAtomChemistry(d, 1, { el: "F", charge: 0 }), (d: WorkspaceDocument) => moveAtom(d, 4, 3 * B, B)]) {
      const kept = after(edit)!;
      expect(kept[0]).toBe(onH);
      expect(kept[1]).toBe(onO);
    }
    // (a group's label, as it is read: the H of NHt-Bu is the N's, the H of OTHP and of OCH2Ph is none of the O's)
    for (const el of ["NHBoc", "NHt-Bu", "NHSO2CF3"]) expect(after((d) => setAtomChemistry(d, 4, { el, charge: 0 }))![0]).toBe(onH);
    for (const el of ["OTHP", "OCH2Ph", "OMe"]) expect(after((d) => setAtomChemistry(d, 4, { el, charge: 0 }))).toEqual([onO]);
    // (CO2H made CO2Me)
    doc.reset({ ...start(), model: { ...model, atoms: model.atoms.map((a) => (a.id === 4 ? { ...a, el: "CO2H" } : a)) }, relations: [onH, onO], nextRelationId: 3 });
    expect(after((d) => setAtomChemistry(d, 4, { el: "CO2Me", charge: 0 }))).toEqual([onO]);
  });

  it("are on the H an edit draws out: as an atom of its own, or in the atoms a group's label stood for", () => {
    const doc = createWorkspaceDocument();
    const onH = link(1, { atom: 4, h: true }, { atom: 2 });
    const labelled = (el: string) => doc.reset({ ...start(), nextId: 20, model: { ...model, atoms: model.atoms.map((a) => (a.id === 4 ? { ...a, el } : a)) }, relations: [onH], nextRelationId: 2 });
    const end = () => {
      const { model: now, relations } = doc.getState();
      const e = relations?.[0]?.ends[0];
      if (!e || !("atom" in e)) return null;
      const el = (id: number) => now.atoms.find((a) => a.id === id)!.el;
      const to = now.bonds.filter((b) => b.a === e.atom || b.b === e.atom).map((b) => `${el(b.a === e.atom ? b.b : b.a)}${b.order}`);
      return `${el(e.atom)}${e.h ? "/h" : ""} on ${to.sort().join(" ")}`;
    };
    labelled("O");
    doc.edit("draw H", (d) => ({ ...d, nextId: 22, model: { atoms: [...d.model.atoms, { id: 20, el: "H", x: 3.464 * B, y: 0, r: 0.9 }], bonds: [...d.model.bonds, { id: 21, a: 4, b: 20, order: 1 }] } }));
    expect(end()).toBe("H on O1");
    // (the acid's O with the H, never its C=O; the amide's N; the N the carbamate is bonded by, its atom still)
    for (const [el, on] of [["CO2H", "O/h on C1"], ["SO3H", "O/h on S1"], ["CONH2", "N/h on C1"], ["B(OH)2", "O/h on B1"], ["NHBoc", "N/h on C1 C1"]]) {
      labelled(el);
      doc.edit("expand abbreviation", (d) => expandAbbreviation(d, 4));
      expect([el, end()]).toEqual([el, on]);
      doc.undo();
      expect(doc.getState().relations).toEqual([onH]);
    }
  });

  it("are as a file opened over the page has them, whatever the page's atoms of the same ids wrote", () => {
    const doc = createWorkspaceDocument();
    doc.reset(start());
    const onO = link(1, { atom: 4, h: true }, { atom: 2 });
    const over = (el: string) => {
      doc.edit("open structure", (d) => replaceModel(d, { ...model, atoms: model.atoms.map((a) => (a.id === 4 ? { ...a, el } : a)), relations: [onO] }));
      return doc.getState().relations;
    };
    expect(over("NHt-Bu")).toEqual([onO]);
    expect(over("Cl")).toEqual([onO]);
  });

  it("are set on the other side by a turn over of both ends, and laid on Meno's side by a Clean-up that moves an end, the rest kept", () => {
    const d = updateLink(addLink(start(), { atom: 5 }, { atom: 3 }), 1, { side: 1, dash: true });
    expect(turnPushesOver(d, new Set([1, 2, 3, 5])).relations![0].shape?.side).toBe(-1);
    expect(turnPushesOver(d, new Set([5])).relations![0].shape?.side).toBe(1);
    // (an end moved: the side let go, its dashes kept - docs/REFERENCES.md, *Through an edit*)
    const cleaned = relayout(d, { atoms: [{ id: 5, x: -1, y: 1 }, { id: 3, x: 2, y: 0 }], bonds: [] });
    expect(cleaned.relations![0].shape).toEqual({ dash: true });
    // (neither end moved: the same arrow)
    const at = (id: number) => d.model.atoms.find((a) => a.id === id)!;
    const still = relayout(d, { atoms: [{ id: 5, x: at(5).x, y: at(5).y }, { id: 3, x: at(3).x, y: at(3).y }], bonds: [] });
    expect(still.relations![0]).toBe(d.relations![0]);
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

  it("says of a drawn H which of the two on its atom it is, where that is said, and of no other end", () => {
    const said = new Map([[5, "pro-R" as const]]);
    expect(linkWords(link(1, { atom: 5 }, { atom: 3 }), atoms, model.bonds, said)).toBe("pro-R H on C1 - C3");
    expect(linkWords(link(1, { atom: 3 }, { atom: 5 }), atoms, model.bonds, new Map([[5, "pro-s" as const]]))).toBe("C3 - pro-s H on C1");
    expect(linkWords(link(1, { atom: 5 }, { atom: 3 }), atoms, model.bonds, new Map())).toBe("H on C1 - C3");
    expect(linkWords(link(1, { atom: 4, h: true }, { atom: 2 }), atoms, model.bonds, new Map([[4, "pro-R" as const]]))).toBe("H on O4 - C2");
  });

  it("finds the drawn H's arrows between atoms end on - never an H written in a label, nor an electron-pushing arrow's end", () => {
    const relations: Relation[] = [link(1, { atom: 5 }, { atom: 3 }), link(2, { atom: 4, h: true }, { atom: 5 }), { id: 3, kind: "electrons", ends: [{ atom: 1 }, { atom: 5 }] }];
    expect(drawnHydrogenEnds(relations, model.atoms)).toEqual([5]);
    expect(drawnHydrogenEnds([link(1, { atom: 4, h: true }, { atom: 2 })], model.atoms)).toEqual([]);
    expect(drawnHydrogenEnds([], model.atoms)).toEqual([]);
  });

  it("is begun from an atom's menu at the atom, and from a bond's at its drawn H, else at its atom nearer the click", () => {
    expect(linkFromMenu({ kind: "atom", id: 3, at: { x: 0, y: 0 } }, model)).toEqual({ atom: 3 });
    expect(linkFromMenu({ kind: "bond", id: 13, at: { x: 0, y: 0 } }, model)).toEqual({ atom: 5 });
    expect(linkFromMenu({ kind: "bond", id: 11, at: { x: 1.6 * B, y: 0 } }, model)).toEqual({ atom: 3 });
    expect(linkFromMenu({ kind: "push", id: 1, at: { x: 0, y: 0 } }, model)).toBeNull();
  });
});

describe("arrows between atoms on a chair", () => {
  // A chair as Meno draws one, its left end up, with an equatorial methyl (7, 9) and an axial H (8, 10) on its atoms 1
  // and 3, both H's up; worked out on the drawing's grid, a bond 212 of its units long, y up.
  const u = (x: number, y: number) => ({ x: (x / 212) * B, y: (-y / 212) * B });
  const at: Record<number, { x: number; y: number }> = {
    1: u(295, 459), 2: u(497, 513), 3: u(700, 459), 4: u(808, 642), 5: u(602, 587), 6: u(400, 640),
    7: u(93, 513), 8: u(295, 255), 9: u(902, 513), 10: u(700, 255),
  };
  const chair: Model = {
    atoms: Object.entries(at).map(([id, p]) => ({ id: Number(id), el: id === "8" || id === "10" ? "H" : "C", x: p.x, y: p.y, r: 0.9 })),
    bonds: [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 1], [1, 7], [1, 8], [3, 9], [3, 10]].map(([a, b], i) => ({ id: 100 + i, a, b, order: 1 as const })),
  };
  const atoms = chair.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el }));
  const segments = chair.bonds.map((b) => [at[b.a], at[b.b]] as const);
  const index = new Map(chair.atoms.map((a, i) => [a.id, i]));
  // (in Meno's own style or another's, its labels larger or smaller against its bonds)
  const laidFor = (from: Ref, to: Ref, preset = DEFAULT_STYLE_CHOICE.preset) => {
    const style = styleOf({ preset, changes: {} });
    const opts = editorLayoutOptions(style, { minLinePx: 0, paddingPx: 4 });
    const layout = layoutMolecule(chair.atoms, layoutBonds(chair.bonds, index), opts, (style.bondLengthPt * 96) / 72 / B);
    return linkShapes([link(1, from, to)], atoms, chair.bonds, layout, opts, opts.fontPx, linkMeasures(style, B))[0];
  };
  const angle = (p: { x: number; y: number }, q: { x: number; y: number }) => (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
  // (how evenly it bends: its mean radius of bending over its tightest - 1 for an arc of a circle)
  const unevenness = (shape: Parameters<typeof pointAt>[0]) => {
    const pts = Array.from({ length: 33 }, (_, i) => pointAt(shape, i / 32));
    let length = 0;
    let turned = 0;
    let tightest = Infinity;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    for (let i = 2; i < pts.length; i++) {
      const a = Math.atan2(pts[i - 1].y - pts[i - 2].y, pts[i - 1].x - pts[i - 2].x);
      const b = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
      const t = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
      turned += t;
      if (t > 1e-9) tightest = Math.min(tightest, Math.hypot(pts[i].x - pts[i - 2].x, pts[i].y - pts[i - 2].y) / 2 / t);
    }
    return length / turned / tightest;
  };

  it.each(["meno", "acs1996"])("ties the two axial H's over their face, an even arc crossing nothing, standing well clear (R2, R3, R5) - %s", (preset) => {
    const one = laidFor({ atom: 8 }, { atom: 10 }, preset);
    const pts = laidOf(one.shape, [at[8], at[10]]).pts;
    expect(crossingsOf(pts, segments)).toHaveLength(0);
    // (above both H's, rising near the middle of R5's span - a third of the way between them - not at its foot)
    const mid = pointAt(one.shape, 0.5);
    const d = at[10].x - at[8].x;
    expect(mid.y - at[8].y).toBeGreaterThan(0.28 * d);
    expect(mid.y - at[8].y).toBeLessThan(0.4 * d);
    expect(unevenness(one.shape)).toBeLessThan(1.3);
  });

  it("comes to a methyl's tip from beside it, never from behind its bond, and to the chair's middle atom from the open side below (R2)", () => {
    const one = laidFor({ atom: 7 }, { atom: 5 });
    const pts = laidOf(one.shape, [at[7], at[5]]).pts;
    expect(crossingsOf(pts, segments)).toHaveLength(0);
    // (it leaves C7 50 degrees or more off its bond to C1 - not round the back of it, as an H's arrow must)
    const off = Math.abs(angle(at[7], one.shape.start) - angle(at[7], at[1]));
    expect(Math.min(off, 360 - off)).toBeGreaterThanOrEqual(49.9);
    expect(one.shape.start.y).toBeLessThan(at[7].y);
    // (C5's bonds leave a gap of some 150 degrees below it: the arc comes up into it, under the ring)
    expect(one.shape.end.y).toBeLessThan(at[5].y);
    expect(pointAt(one.shape, 0.5).y).toBeLessThan(at[6].y);
    expect(unevenness(one.shape)).toBeLessThan(1.6);
  });

  it("keeps an H's own rule: an H drawn up is reached from above, never from beside or below (R2)", () => {
    const one = laidFor({ atom: 8 }, { atom: 5 });
    expect(one.shape.start.y).toBeGreaterThan(at[8].y);
  });
});
