import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { arrowLines, headsOf } from "../../../../lib/chem/arrowBranches";
import { readRxnfile } from "../../../../lib/chem/ctfile";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { mapStanding } from "../chem/atomMap";
import { notOneReaction, reactionFileText, reactionForSmiles } from "../chem/reactionFile";
import { drawnOf } from "../fileActions";
import { compoundNumbers } from "../utils/compoundNumbers";
import { centredAt, partToCopy, readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { lyingIn, type Frame } from "../workflow/entries";
import { schemeRoles } from "../workflow/schemeRoles";
import { drawnOutForWords } from "../../../../lib/chem/captions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { ArrowAtomMap } from "./types";

// An arrow given more heads (docs/EDITOR-2D.md, *Several heads*), on a page: cyclohexanone reduced to cyclohexanol with sodium
// borohydride, or taken to 1-methylcyclohexanol with a methyl Grignard reagent - one compound, two reactions - and what each thing
// that reads a drawn reaction makes of it.

type Sub = { el: string; order: 1 | 2; way: number };
/** A six-membered ring about (x, y), its first atom at the top with `subs` on it: 7 atoms or more, C1 first. */
function ring(id: number, x: number, y: number, subs: Sub[]) {
  const atoms = [0, 1, 2, 3, 4, 5].map((i) => ({ id: id + i, el: "C", r: 0.3, x: x + L * Math.cos(Math.PI / 2 + (i * Math.PI) / 3), y: y + L * Math.sin(Math.PI / 2 + (i * Math.PI) / 3) }));
  const bonds = atoms.map((a, i) => ({ id: 1000 + a.id, a: a.id, b: atoms[(i + 1) % 6].id, order: 1 as 1 | 2 }));
  subs.forEach(({ el, order, way }, i) => {
    atoms.push({ id: id + 6 + i, el, r: 0.3, x: x + L * Math.cos((way * Math.PI) / 180), y: y + L + L * Math.sin((way * Math.PI) / 180) });
    bonds.push({ id: 1000 + id + 6 + i, a: id, b: id + 6 + i, order });
  });
  return { atoms, bonds };
}

/** The scheme: the ketone at the arrow's tail, a product past its point (`one`), another past where a second head is put (`two`); the arrow; words over it and by it. */
function scheme(which: { one?: boolean; two?: boolean } = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const parts = [
    ring(1, -10, -1.8, [{ el: "O", order: 2, way: 90 }]),
    ...(which.one === false ? [] : [ring(11, 10, -1.8, [{ el: "O", order: 1, way: 90 }])]),
    ...(which.two === false ? [] : [ring(21, 10, -9, [{ el: "O", order: 1, way: 45 }, { el: "C", order: 1, way: 135 }])]),
  ];
  st().putRead({ atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) } as never, { arrows: [{ x: 0, y: 0, angle: 0, length: 12 }], pluses: [], captions: [] });
  st().clearSel();
  const arrow = st().arrows[0].id;
  const own = () => st().arrows.find((a) => a.id === arrow)!;
  const ids = st().model.atoms.map((a) => a.id);
  const n = [7, ...(which.one === false ? [] : [7]), ...(which.two === false ? [] : [8])];
  const structures = n.map((_, i) => ids.slice(n.slice(0, i).reduce((s, v) => s + v, 0), n.slice(0, i + 1).reduce((s, v) => s + v, 0)));
  return { doc, st, arrow, own, structures };
}
const undoes = (e: ReturnType<typeof scheme>) => e.doc.history().undoDepth;
const FRAME: Frame = { x0: -100, y0: -100, x1: 100, y1: 100 };

describe("an arrow given another head, and one taken away", () => {
  it("is one step each way: its branch made and undone, taken away and back", () => {
    const e = scheme();
    const was = e.own();
    const depth = undoes(e);
    e.st().addArrowHead(e.arrow);
    expect(headsOf(e.own())).toBe(2);
    expect(e.own()).toMatchObject({ x: was.x, y: was.y, angle: was.angle, length: was.length });
    expect(undoes(e)).toBe(depth + 1);
    e.st().addArrowHead(e.arrow);
    expect(headsOf(e.own())).toBe(3);
    e.st().removeArrowHead(e.arrow, 2);
    e.st().removeArrowHead(e.arrow, 1);
    // (the last branch gone: the arrow it was, with nothing left on it of having had more)
    expect(e.own()).toEqual(was);
    expect(undoes(e)).toBe(depth + 4);
    e.doc.undo();
    expect(headsOf(e.own())).toBe(2);
    for (let i = 0; i < 3; i++) e.doc.undo();
    expect(e.own()).toEqual(was);
    e.doc.redo();
    expect(headsOf(e.own())).toBe(2);
  });

  it("moves no words, neither given nor taken away: those by the line that goes are over it no more, those by the rest still are", () => {
    const e = scheme();
    const over = e.st().addCaption("NaBH4", 2, 1, e.arrow);
    e.st().addArrowHead(e.arrow);
    const { x, y } = arrowLines(e.own()).branches[0][1];
    const below = e.st().addCaption("MeMgBr", (x + 6) / 2, y + 1, e.arrow);
    const words = () => e.st().captions.map((c) => ({ id: c.id, x: c.x, y: c.y, text: c.text }));
    const stood = words();
    e.st().removeArrowHead(e.arrow, 1);
    expect(words()).toEqual(stood);
    expect(e.st().captions.find((c) => c.id === over)?.arrow).toBe(e.arrow);
    expect(e.st().captions.find((c) => c.id === below)?.arrow).toBeUndefined();
    e.doc.undo();
    expect(e.st().captions.find((c) => c.id === below)?.arrow).toBe(e.arrow);
  });

  it("is for a reaction's arrow with one head at its point: no head given a crossed-out, a retrosynthetic, an equilibrium, a dipole or a two-headed arrow", () => {
    for (const form of [{ kind: "noReaction" }, { kind: "retrosynthetic" }, { kind: "equilibrium" }, { kind: "dipole" }, { heads: 2 }] as const) {
      const e = scheme();
      e.st().setArrowForm([e.arrow], form);
      const was = e.own();
      e.st().addArrowHead(e.arrow);
      expect(e.own()).toBe(was);
    }
  });

  it("keeps its kind and its heads while it has branches; dashed, thick and coloured it can be, and straightened", () => {
    const e = scheme();
    e.st().addArrowHead(e.arrow);
    e.st().setArrowForm([e.arrow], { kind: "equilibrium" });
    e.st().setArrowForm([e.arrow], { heads: 2 });
    expect(e.own().kind).toBeUndefined();
    expect(e.own().heads).toBeUndefined();
    e.st().setArrowForm([e.arrow], { dash: true, weight: "thick", color: "#2255aa" });
    expect(e.own()).toMatchObject({ dash: true, weight: "thick", color: "#2255aa" });
    expect(headsOf(e.own())).toBe(2);
    const [, , to] = arrowLines(e.own()).branches[0];
    e.st().setArrowForm([e.arrow], { corners: null });
    const straight = arrowLines(e.own()).branches[0];
    expect(straight.length).toBe(2);
    expect(straight[1].x).toBeCloseTo(to.x, 9);
    expect(straight[1].y).toBeCloseTo(to.y, 9);
  });
});

describe("a branched arrow's words, as a head of it is dragged", () => {
  it("go with the line they are by alone: the other head's, and the shaft's, stay", () => {
    const e = scheme();
    const over = e.st().addCaption("NaBH4", 2, 1, e.arrow);
    e.st().addArrowHead(e.arrow);
    const [, corner, to] = arrowLines(e.own()).branches[0];
    const below = e.st().addCaption("MeMgBr", (corner.x + to.x) / 2, corner.y + 1, e.arrow);
    const at = (id: number) => e.st().captions.find((c) => c.id === id)!;
    const [a, b] = [at(over), at(below)];
    // (the lower head two units down: its branch's corner and point with it)
    const branches = e.own().branches!.map((x) => ({ ...x, corners: x.corners!.map((c) => ({ ...c, across: c.across - 2 })), to: { ...x.to, across: x.to.across - 2 } }));
    const depth = undoes(e);
    e.st().updateArrow(e.arrow, { branches }, "reshape-1");
    expect(at(over)).toEqual(a);
    expect(at(below).x).toBeCloseTo(b.x, 9);
    expect(at(below).y).toBeCloseTo(b.y - 2, 9);
    expect(undoes(e)).toBe(depth + 1);
  });

  it("have room on their own branch: long words draw both heads out alike, and move no other line off its place", () => {
    const e = scheme();
    e.st().addArrowHead(e.arrow);
    const [, corner, to] = arrowLines(e.own()).branches[0];
    const [x, y, font] = [(corner.x + to.x) / 2, corner.y - 1, editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)).fontPx];
    // (words twelve units wide, by the lower head's stretch of eight)
    const [drawn] = drawnOutForWords([e.own()], [{ arrow: e.arrow, x, y, halfW: 6, halfH: 0.5 } as never], font);
    const lines = arrowLines(drawn);
    expect(lines.branches[0][2].x).toBeGreaterThan(to.x + 1);
    expect(lines.branches[0][2].x).toBeCloseTo(lines.line[lines.line.length - 1].x, 6);
    expect(lines.branches[0][2].y).toBeCloseTo(to.y, 6);
  });
});

describe("what a branched arrow says to each thing that reads a reaction", () => {
  const both = () => {
    const e = scheme();
    e.st().addArrowHead(e.arrow);
    return e;
  };

  it("SMILES and an RXN file hold one reaction: two products, by two heads, are refused in words, never written as products of one", () => {
    const e = both();
    expect(reactionForSmiles(drawnOf(e.st()))).toEqual({ why: expect.stringMatching(/each head of this arrow is one of its own: copy one product at a time/) });
    expect(notOneReaction(drawnOf(e.st()))).toMatch(/each head of this arrow is one of its own: select one product/);
    expect(() => reactionFileText(drawnOf(e.st()))).toThrow(/each head of this arrow/);
  });

  it("one product selected, with the arrow and the starting compound, is that reaction - as the refusal says to", () => {
    const e = both();
    const [ketone, alcohol, tertiary] = e.structures;
    const taken = (product: number[]) => {
      e.st().setSel({ atoms: new Set([...ketone, ...product]), bonds: new Set() });
      e.st().selectArrows([e.arrow], true);
      return reactionForSmiles(partTaken(e.st())!.part);
    };
    expect(taken(alcohol)).toEqual({ smiles: "C1(CCCCC1)=O>>C1(CCCCC1)O" });
    expect(taken(tertiary)).toEqual({ smiles: "C1(CCCCC1)=O>>C1(CCCCC1)(O)C" });
  });

  it("and the one reaction where one head alone has a product: the same text as with a plain arrow", () => {
    const [a, b] = [scheme({ two: false }), scheme({ two: false })];
    b.st().addArrowHead(b.arrow);
    const plain = reactionForSmiles(drawnOf(a.st()));
    expect(plain).toEqual({ smiles: "C1(CCCCC1)=O>>C1(CCCCC1)O" });
    expect(reactionForSmiles(drawnOf(b.st()))).toEqual(plain);
    expect(readRxnfile(reactionFileText(drawnOf(b.st())))).toEqual(readRxnfile(reactionFileText(drawnOf(a.st()))));
    // (the product past the second head: that reaction)
    const c = scheme({ one: false });
    c.st().addArrowHead(c.arrow);
    expect(reactionForSmiles(drawnOf(c.st()))).toEqual({ smiles: "C1(CCCCC1)=O>>C1(CCCCC1)(O)C" });
  });

  it("a set's roles: each product of a reaction of its own number, and the starting compound, in both, of neither - said", () => {
    const e = both();
    const { structures } = lyingIn(e.doc.getState(), FRAME);
    const read = schemeRoles(e.doc.getState(), FRAME, structures)!;
    const role = (ids: number[]) => read.roles[structures.findIndex((s) => s.includes(ids[0]))];
    const [ketone, alcohol, tertiary] = e.structures;
    expect(role(alcohol)).toMatchObject({ role: "product", reaction: 1 });
    expect(role(tertiary)).toMatchObject({ role: "product", reaction: 2 });
    expect(role(ketone)).toBeNull();
    expect(read.said.join(" ")).toMatch(/1 branched arrow: each head a reaction of its own/);
    expect(read.said.join(" ")).toMatch(/1 structure before several heads: draw it once for each/);
  });

  it("numbers: the starting compound 1, then the product at each head, top to bottom", () => {
    const e = both();
    const [ketone, alcohol, tertiary] = e.structures;
    const numbers = compoundNumbers(e.st(), [e.arrow]);
    const of = (ids: number[]) => numbers.find((n) => n.ids.includes(ids[0]))?.number;
    expect([of(ketone), of(alcohol), of(tertiary)]).toEqual([1, 2, 3]);
  });

  it("an atom map: not of an arrow with several heads - one made before is kept, not shown, and is there again with one head", () => {
    const e = scheme();
    const map = { reactant: { drawnFrom: [] }, product: { drawnFrom: [] }, drawnAs: "", complete: true } as unknown as ArrowAtomMap;
    const with1 = { ...e.own(), atomMap: map };
    expect(mapStanding(with1, e.st().model)).not.toBe("refused");
    e.st().addArrowHead(e.arrow);
    expect(mapStanding({ ...e.own(), atomMap: map }, e.st().model)).toBe("refused");
  });
});

describe("how many heads", () => {
  it("twelve at the most: asked for more, the arrow is as it is, and nothing to undo", () => {
    const e = scheme({ one: false, two: false });
    for (let i = 0; i < 11; i++) e.st().addArrowHead(e.arrow);
    expect(headsOf(e.own())).toBe(12);
    const depth = undoes(e);
    e.st().addArrowHead(e.arrow);
    expect(headsOf(e.own())).toBe(12);
    expect(undoes(e)).toBe(depth);
  });
});

describe("a branched arrow kept, copied and turned", () => {
  it("is saved and opened with its branches, and pasted with them, its words by it", () => {
    const e = scheme();
    e.st().addArrowHead(e.arrow);
    const over = e.st().addCaption("NaBH4", 2, 1, e.arrow);
    const opened = readWorkspace(workspaceText(e.st()))!;
    expect(opened.drawn.arrows![0]).toEqual(e.own());
    const part = partToCopy(drawnOf(e.st()), { atoms: new Set(e.structures.flat()), bonds: new Set() }, null)!;
    expect(part.captions!.map((c) => c.id)).toEqual([over]);
    e.st().pasteModel(centredAt(readRecord(recordText(part))!, { x: 40, y: 40 }));
    const pasted = e.st().arrows[1];
    expect(pasted.branches).toEqual(e.own().branches);
    expect(e.st().captions.filter((c) => c.arrow === pasted.id).length).toBe(1);
  });

  it("reads only branches that are ones: a place along the line, and a point to go to", () => {
    const e = scheme();
    e.st().addArrowHead(e.arrow);
    const spoilt = workspaceText({ ...e.st(), arrows: [{ ...e.own(), branches: [{ leaves: "x" }, { leaves: 1.4, to: { along: 1, across: -7 } }, { leaves: 0.4, to: { along: 1, across: -7 } }, null] as never }] });
    expect(readWorkspace(spoilt)!.drawn.arrows![0].branches).toEqual([{ leaves: 0.4, to: { along: 1, across: -7 } }]);
  });

  it("turned over with its scheme has its branch on its other side", () => {
    const e = scheme();
    e.st().addArrowHead(e.arrow);
    const before = arrowLines(e.own()).branches[0];
    e.st().setSel({ atoms: new Set(e.st().model.atoms.map((a) => a.id)), bonds: new Set() });
    e.st().turnSelectionOver("vertical");
    const after = arrowLines(e.own());
    // (left for right about the scheme's middle: the line still level, the branch still under it, running the other way)
    expect(after.line[0].x).toBeGreaterThan(after.line[1].x);
    expect(after.branches[0][2].y - after.line[1].y).toBeCloseTo(before[2].y - 0, 6);
  });
});
