import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../src/lib/chem/acs";
import { layoutByStructure, structureLayouts } from "../../../src/lib/chem/layoutStructures";
import { withLinkGroups } from "../../../src/lib/chem/linkSgroups";
import { writeMolfile } from "../../../src/lib/chem/molWriter";
import { linkStrokes, pushMeasures, pushStroke } from "../../../src/lib/chem/pushArrow";
import { linkHeads, type Relation } from "../../../src/lib/chem/relation";
import { linkMeasures } from "../../../src/lib/chem/relationArrow";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../src/lib/chem/style";
import { hydrogensSaidAsked } from "../../../src/ui/features/Workspace/chem/cipRun";
import { laidOut } from "../../../src/ui/features/Workspace/chem/cleanUp";
import { addLink, addPush, emptyWorkspaceDocument, replaceModel, updateLink, type WorkspaceDocument } from "../../../src/ui/features/Workspace/document";
import { exportPxPerWorld } from "../../../src/ui/features/Workspace/fileActions";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../../../src/ui/features/Workspace/layoutOptions";
import type { Model } from "../../../src/ui/features/Workspace/store/types";
import { drawnOf, processFileContent } from "../../../src/ui/features/Workspace/utils/io";
import { drawnHydrogenEnds, linkShapes, linkWords } from "../../../src/ui/features/Workspace/utils/links";
import { pushShapes } from "../../../src/ui/features/Workspace/utils/pushes";
import { drawFigures, FigureError, type ItemSpec } from "./figures";
import { chain, ethanol, HYDROXIDE_AND_FORMALDEHYDE, PROPANOL_H } from "./fixtures";

// Arrows tied to atoms in a figure, each end by its number in the file. "The canvas's arrow" is the one the page lays for the same
// file opened in Meno and the same arrow drawn on it by hand: the file read by the app's reader, laid out by Meno unless kept, the
// arrow added by the call the page's gesture makes (`addLink`, `addPush`, on the ids the reader gave the file's atoms), and laid by the
// canvas's code over the canvas's layout (components/DrawnLayout, PushArrows2D). The figure is read from its SVG: its curves (paths
// filled with nothing) and its heads (filled paths), the SVG's y running down.

const style = styleOf(DEFAULT_STYLE_CHOICE);
const B = NOMINAL_BOND_LENGTH;
const files: Record<string, string> = {
  "a.mol": chain("a", 3),
  "propanol.mol": PROPANOL_H,
  "ethanol-wh.mol": ethanol(1, 6),
  "ethanol-hw.mol": ethanol(6, 1),
  "ethanol-flat.mol": ethanol(0, 0),
  "addition.mol": HYDROXIDE_AND_FORMALDEHYDE,
};
const read = (path: string) => {
  if (!(path in files)) throw new Error("no such file");
  return files[path];
};
const draw = async (items: ItemSpec[]) => (await drawFigures({ figures: [{ name: "f", items }] }, read))[0];

type P = { x: number; y: number };
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);
const pairs = (ns: number[]): P[] => ns.flatMap((_, i) => (i % 2 ? [] : [{ x: ns[i], y: -ns[i + 1] }]));
/** The SVG's curves, each its points (y up again): an arrow's line. */
const curvesOf = (svg: string): P[][] => [...svg.matchAll(/<path d="(M[^"]*C[^"]*)" fill="none"/g)].map((m) => pairs(numbers(m[1])));
/** The SVG's filled paths of one colour, each its corners (y up again): an arrow's heads among them. */
const filledOf = (svg: string, color: string): P[][] => [...svg.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)].filter((m) => m[2] === color).map((m) => pairs(numbers(m[1])));
const near = (p: P, q: P, tol = 1e-6) => Math.abs(p.x - q.x) < tol && Math.abs(p.y - q.y) < tol;
const sameLine = (a: readonly P[], b: readonly P[], shift: P) => a.length === b.length && a.every((p, i) => near(p, { x: b[i].x + shift.x, y: b[i].y + shift.y }));

/** The page holding `file` opened: read as the app reads it, laid out by Meno unless `keep`, with `add`'s arrows drawn on it. */
async function canvasOf(file: string, keep: boolean, add: (doc: WorkspaceDocument, id: (n: number) => number, bond: (n: number) => number) => WorkspaceDocument) {
  const given = drawnOf(await processFileContent("given.mol", files[file]));
  const model: Model = keep ? { atoms: given.atoms, bonds: given.bonds } : await laidOut({ atoms: given.atoms, bonds: given.bonds }, style);
  // (the file's nth atom and bond: the reader's, in the file's order)
  const doc = add(replaceModel(emptyWorkspaceDocument(), model), (n) => given.atoms[n - 1].id, (n) => given.bonds[n - 1].id);
  const atoms = doc.model.atoms.map((a) => layoutAtomOf(a));
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const opts = editorLayoutOptions(style, { aromaticCircle: false });
  const layout = layoutByStructure(atoms, layoutBonds(doc.model.bonds, index), opts, exportPxPerWorld(style), structureLayouts());
  return { doc, atoms, layout, opts };
}

/** The canvas's arrows between atoms of a page: each one's line pieces and heads, as the canvas draws them. */
function canvasLinks(c: Awaited<ReturnType<typeof canvasOf>>) {
  const lm = linkMeasures(style, B);
  return linkShapes(c.doc.relations ?? [], c.atoms, c.doc.model.bonds, c.layout, c.opts, c.opts.fontPx, lm).map(({ push, shape }) =>
    linkStrokes(shape, linkHeads(push), push.shape?.head === "filled" ? "full" : "open", !!push.shape?.dash, lm),
  );
}

/** How far the figure moved a page's atoms: the same for every one of them (`offset`: where the item's atoms start in the figure's). */
function shiftOf(figureAtoms: readonly P[], page: readonly P[], offset = 0): P {
  const shift = { x: figureAtoms[offset].x - page[0].x, y: figureAtoms[offset].y - page[0].y };
  page.forEach((p, i) => expect(near(figureAtoms[offset + i], { x: p.x + shift.x, y: p.y + shift.y }, 1e-9)).toBe(true));
  return shift;
}

describe("an arrow between atoms in a figure, by the file's numbers", () => {
  for (const keep of [true, false])
    it(`is the canvas's arrow for the same file${keep ? ", its layout kept" : ", laid out by Meno"}: to a drawn H, a bare carbon and the H of OH`, async () => {
      // propan-1-ol, second in its row (its ids raised past the first item's): from the drawn H (5) to C3 (3), and from the H written
      // in O4's label to C1 (1), laid in that order, each clear of the one before
      const links = [{ from: 5, to: 3 }, { from: { atom: 4, h: true }, to: 1 }];
      const { svg, drawn, ties } = await draw([{ file: "a.mol" }, { file: "propanol.mol", keepLayout: keep, links }]);
      const page = await canvasOf("propanol.mol", keep, (doc, id) => addLink(addLink(doc, { atom: id(5) }, { atom: id(3) }), { atom: id(4), h: true }, { atom: id(1) }));
      expect(page.doc.relations).toHaveLength(2);
      // what the run says each ties: the page's tip words, numbered within propan-1-ol though it stands second in the figure
      const rel = page.doc.relations as Relation[];
      const said = await hydrogensSaidAsked(page.doc.model, drawnHydrogenEnds(rel, page.doc.model.atoms));
      expect(ties).toEqual([
        { item: 2, words: "H on C1 - C3" },
        { item: 2, words: "H on O4 - C1" },
      ]);
      expect(ties.map((t) => t.words)).toEqual(rel.map((r) => linkWords(r, page.atoms, page.doc.model.bonds, said)));
      const shift = shiftOf(drawn.atoms, page.doc.model.atoms, 3);
      const want = canvasLinks(page);
      expect(want).toHaveLength(2);
      const curves = curvesOf(svg);
      expect(curves).toHaveLength(2);
      want.forEach((w, k) => expect(sameLine(curves[k], w.curves[0], shift)).toBe(true));
      // its heads, in the bonds' ink (no style sets these arrows a colour of their own): every one of the canvas's is in the SVG
      const heads = want.flatMap((w) => w.heads);
      expect(heads.length).toBeGreaterThanOrEqual(4);
      const ink = filledOf(svg, "#141414");
      for (const h of heads) expect(ink.some((f) => sameLine(f, h, shift))).toBe(true);
      // By hand: the first arrow's tips stand by the file's atoms 5 and 3 - the item's fifth and third atoms in the figure (after
      // the first item's three) - nearer each than any other atom, and within a bond of it.
      const at = drawn.atoms.slice(3);
      const tip = (p: P) => at.map((a, i) => ({ i: i + 1, d: Math.hypot(a.x - p.x, a.y - p.y) })).sort((u, v) => u.d - v.d)[0];
      const c = curves[0];
      expect(tip(c[0]).i).toBe(5);
      expect(tip(c[c.length - 1]).i).toBe(3);
      expect(tip(c[0]).d).toBeLessThan(B);
      expect(tip(c[c.length - 1]).d).toBeLessThan(B);
    });

  it("keeps its heads, its head's shape, its line, its side and its colour as given, as the page keeps them", async () => {
    const red = "#cc0000";
    const { svg, drawn } = await draw([{ file: "propanol.mol", keepLayout: true, links: [{ from: 5, to: 3, heads: "to", head: "filled", dash: true, side: "right", color: red }] }]);
    expect(drawn.relations).toEqual([{ id: 1, kind: "link", ends: [{ atom: drawn.atoms[4].id }, { atom: drawn.atoms[2].id }], shape: { heads: [false, true], head: "filled", dash: true, side: -1 }, color: red }]);
    const page = await canvasOf("propanol.mol", true, (doc, id) => {
      const d = updateLink(addLink(doc, { atom: id(5) }, { atom: id(3) }), 1, { heads: [false, true], head: "filled", dash: true, side: -1 });
      return { ...d, relations: d.relations!.map((r) => ({ ...r, color: red })) };
    });
    const shift = shiftOf(drawn.atoms, page.doc.model.atoms);
    const [want] = canvasLinks(page);
    // dashed: its line in pieces, each the canvas's; one head, filled, in its colour
    const curves = curvesOf(svg);
    expect(want.curves.length).toBeGreaterThan(1);
    expect(curves).toHaveLength(want.curves.length);
    want.curves.forEach((w, k) => expect(sameLine(curves[k], w, shift)).toBe(true));
    expect(svg).toContain(`stroke="${red}"`);
    const heads = filledOf(svg, red);
    expect(heads).toHaveLength(want.heads.length);
    want.heads.forEach((h) => expect(heads.some((f) => sameLine(f, h, shift))).toBe(true));
  });

  it("stands on the side asked: left or right of the line from its first end to its second", async () => {
    // By hand: the arc's middle (a cubic's, at t = 1/2: (p0 + 3 p1 + 3 p2 + p3) / 8) lies left of the line from H5 to C3 where the
    // cross product of that line and the way to the middle is positive (y up), right where it is negative.
    const sideOf = async (side: "left" | "right") => {
      const { svg, drawn } = await draw([{ file: "propanol.mol", keepLayout: true, links: [{ from: 5, to: 3, side }] }]);
      const [p0, p1, p2, p3] = curvesOf(svg)[0];
      const m = { x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8, y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8 };
      const [h, c] = [drawn.atoms[4], drawn.atoms[2]];
      return Math.sign((c.x - h.x) * (m.y - h.y) - (c.y - h.y) * (m.x - h.x));
    };
    expect([await sideOf("left"), await sideOf("right")]).toEqual([1, -1]);
  });
});

describe("which H an arrow ends on", () => {
  // Known answers worked by hand (as Workspace/chem/hydrogensSaid.test.ts works them on the same drawing): with H 4 raised to
  // deuterium, C1's groups rank O > methyl > D > H; O at -30 degrees, the methyl at 210, D at 90 run clockwise, and with H 5 on its
  // hash, away from the viewer, the centre is R: H 4 is pro-R. H 5 raised: O, the methyl, D at 30 run clockwise again, but H 4, now the
  // lowest, is on its wedge toward the viewer, so the centre is S: H 5 is pro-S. Wedge and hash swapped, each answer swaps.
  const tieOf = async (file: string) => {
    const figure = await draw([{ file, keepLayout: true, links: [{ from: 4, to: 3 }, { from: 5, to: 3 }] }]);
    const page = await canvasOf(file, true, (doc, id) => addLink(addLink(doc, { atom: id(4) }, { atom: id(3) }), { atom: id(5) }, { atom: id(3) }));
    const rel = page.doc.relations as Relation[];
    const said = await hydrogensSaidAsked(page.doc.model, drawnHydrogenEnds(rel, page.doc.model.atoms));
    return { figure: figure.ties, canvas: rel.map((r) => linkWords(r, page.atoms, page.doc.model.bonds, said)) };
  };
  it("is said as the canvas's tip says it: pro-R or pro-S of one of two drawn H's", async () => {
    const wh = await tieOf("ethanol-wh.mol");
    expect(wh.figure).toEqual([
      { item: 1, words: "pro-R H on C1 - O3" },
      { item: 1, words: "pro-S H on C1 - O3" },
    ]);
    expect(wh.figure.map((t) => t.words)).toEqual(wh.canvas);
    const hw = await tieOf("ethanol-hw.mol");
    expect(hw.figure.map((t) => t.words)).toEqual(["pro-S H on C1 - O3", "pro-R H on C1 - O3"]);
    expect(hw.figure.map((t) => t.words)).toEqual(hw.canvas);
  });
  it("is not said where both H's are drawn flat, as the canvas says nothing", async () => {
    const flat = await tieOf("ethanol-flat.mol");
    expect(flat.figure.map((t) => t.words)).toEqual(["H on C1 - O3", "H on C1 - O3"]);
    expect(flat.figure.map((t) => t.words)).toEqual(flat.canvas);
  });
});

describe("an electron-pushing arrow in a figure, by the file's numbers", () => {
  it("is the canvas's arrow for the same file: from an atom's lone pair to a gap, and from a bond to an atom", async () => {
    const { svg, drawn } = await draw([{ file: "addition.mol", keepLayout: true, electrons: [{ from: 1, to: { gap: [1, 2] } }, { from: { bond: 1 }, to: 3, half: true }] }]);
    const page = await canvasOf("addition.mol", true, (doc, id, bond) => addPush(addPush(doc, { atom: id(1) }, { gap: [id(1), id(2)] }, false), { bond: bond(1) }, { atom: id(3) }, true));
    expect(page.doc.relations).toHaveLength(2);
    const shift = shiftOf(drawn.atoms, page.doc.model.atoms);
    const pm = pushMeasures(style, B);
    const want = pushShapes(page.doc.relations ?? [], page.atoms, page.doc.model.bonds, page.layout, page.opts, page.opts.fontPx, pm).map(({ push, shape }) => pushStroke(shape, !!push.shape?.half, pm));
    expect(want).toHaveLength(2);
    const curves = curvesOf(svg);
    expect(curves).toHaveLength(2);
    want.forEach((w, k) => expect(sameLine(curves[k], w.curve, shift)).toBe(true));
    const ink = filledOf(svg, "#141414");
    want.forEach((w) => expect(ink.some((f) => sameLine(f, w.head, shift))).toBe(true));
    // By hand: the first leaves the hydroxide's O (atom 1) - its line starts nearer it than any other atom - and the second is a half head
    expect(drawn.relations!.map((r) => [r.kind, r.shape?.half ?? false])).toEqual([["electrons", false], ["electrons", true]]);
    const start = curves[0][0];
    const d = drawn.atoms.map((a) => Math.hypot(a.x - start.x, a.y - start.y));
    expect(d.indexOf(Math.min(...d))).toBe(0);
  });
});

describe("a file's own arrows between atoms", () => {
  it("are drawn as opening the file on the page draws them: a MOL file Meno wrote with one", async () => {
    // propan-1-ol written by Meno with an arrow from its drawn H (5) to C3 (3) on the file: no arrow in the manifest
    const given = drawnOf(await processFileContent("given.mol", PROPANOL_H));
    const link: Relation = { id: 1, kind: "link", ends: [{ atom: given.atoms[4].id }, { atom: given.atoms[2].id }] };
    files["written.mol"] = writeMolfile(withLinkGroups({ atoms: given.atoms, bonds: given.bonds }, [link]));
    const { svg, drawn, ties } = await draw([{ file: "written.mol", keepLayout: true }]);
    expect(drawn.relations).toHaveLength(1);
    expect(ties).toEqual([{ item: 1, words: "H on C1 - C3" }]);
    const page = await canvasOf("written.mol", true, (doc) => doc);
    expect(page.doc.relations).toHaveLength(1);
    const shift = shiftOf(drawn.atoms, page.doc.model.atoms);
    const [want] = canvasLinks(page);
    const curves = curvesOf(svg);
    expect(curves).toHaveLength(1);
    expect(sameLine(curves[0], want.curves[0], shift)).toBe(true);
  });
});

describe("a mistake in an arrow", () => {
  const fails = async (item: Partial<ItemSpec>) => {
    try {
      await drawFigures({ figures: [{ name: "table", items: [{ file: "a.mol" }, { file: "propanol.mol", id: "2", keepLayout: true, ...item }] }] }, read);
    } catch (e) {
      expect(e).toBeInstanceOf(FigureError);
      return (e as Error).message;
    }
    throw new Error("it was drawn");
  };
  it("an atom the file does not have is refused, naming the figure, the item, the arrow and its end", async () => {
    const m = await fails({ links: [{ from: 5, to: 3 }, { from: 1, to: 9 }] });
    expect(m).toBe('figure "table", item 2 ("2"): arrow 2 of "links", its "to": atom 9 is not in the file, which has 5 (numbered from 1).');
    expect(await fails({ links: [{ from: 0, to: 3 }] })).toContain('"from" of arrow 1 of "links" takes a whole number from 1, not 0.');
    expect(await fails({ links: [{ from: 1.5, to: 3 }] })).toContain('"from" of arrow 1 of "links" takes an atom\'s number, {"atom": n}, or {"atom": n, "h": true} for the H\'s written in its label, not 1.5.');
    expect(await fails({ links: [{ from: { atom: "1" } as unknown as number, to: 3 }] })).toContain('"atom" of "from" of arrow 1 of "links" takes a whole number from 1, not "1".');
  });
  it("a bond or a gap's atom the file does not have, likewise", async () => {
    expect(await fails({ electrons: [{ from: { bond: 5 }, to: 4 }] })).toContain('arrow 1 of "electrons", its "from": bond 5 is not in the file, which has 4 (numbered from 1).');
    expect(await fails({ electrons: [{ from: 4, to: { gap: [4, 6] } }] })).toContain('its "to": atom 6 is not in the file, which has 5');
  });
  it("an end its kind cannot take is refused, saying what it takes", async () => {
    expect(await fails({ links: [{ from: { bond: 1 }, to: 3 }] })).toContain('"from" of arrow 1 of "links" takes an atom\'s number, {"atom": n}, or {"atom": n, "h": true} for the H\'s written in its label, not {"bond":1}.');
    expect(await fails({ links: [{ from: 1, to: { gap: [1, 3] } }] })).toContain('"to" of arrow 1 of "links" takes an atom\'s number, {"atom": n}, or {"atom": n, "h": true} for the H\'s written in its label, not {"gap":[1,3]}.');
    expect(await fails({ electrons: [{ from: { atom: 4, h: true }, to: 3 }] })).toContain('"h" of "from" of arrow 1 of "electrons" takes false, not true.');
    expect(await fails({ links: [{ from: { atm: 1 } as unknown as number, to: 3 }] })).toContain('"from" of arrow 1 of "links" takes an atom\'s number, {"atom": n}, or {"atom": n, "h": true} for the H\'s written in its label, not {"atm":1}.');
    expect(await fails({ links: [{ from: 4, to: { atom: 4, h: true } }] })).toContain('arrow 1 of "links": its two ends are on one atom; it ties two.');
    expect(await fails({ electrons: [{ from: { gap: [1, 2] }, to: { gap: [2, 1] } }] })).toContain("its two ends are the same");
  });
  it("an end on the H's written in a label that writes none is refused", async () => {
    // C2 of propan-1-ol is a bare vertex: no label, no H written
    expect(await fails({ links: [{ from: 5, to: { atom: 2, h: true } }] })).toContain('arrow 1 of "links", its "to": atom 2 (C) is drawn with no H written in its label.');
  });
  it("a field it does not have, or a value it does not take, is refused before any file is read", async () => {
    expect(await fails({ links: [{ from: 5, to: 3, heds: "to" } as unknown as { from: number; to: number }] })).toContain('"heds" is not a field of arrow 1 of "links"; the fields are from, to, heads, head, dash, side, color.');
    expect(await fails({ links: [{ from: 5, to: 3, heads: "up" as "to" }] })).toContain('"heads" of arrow 1 of "links" takes "both", "from", "to" or "none", not "up".');
    expect(await fails({ links: [{ from: 5, to: 3, side: "above" as "left" }] })).toContain('"side" of arrow 1 of "links" takes "left" or "right", not "above".');
    expect(await fails({ links: [{ from: 5, to: 3, color: "red" }] })).toContain('"color" of arrow 1 of "links" takes a colour written #rrggbb, not "red".');
    expect(await fails({ electrons: [{ from: 4, to: 3, half: "yes" as unknown as boolean }] })).toContain('"half" of arrow 1 of "electrons" takes true or false, not "yes".');
    expect(await fails({ links: [{ from: 5 } as { from: number; to: number }] })).toContain('"to" of arrow 1 of "links" is missing; it takes');
    expect(await fails({ links: {} as unknown as [] })).toContain('"links" takes a list of arrows, not {}.');
    // (found before the file is read: a manifest naming a missing file with a bad arrow says the arrow)
    expect(await fails({ file: "nowhere.mol", links: [{ from: 5, to: 3, head: "round" as "open" }] })).toContain('"head" of arrow 1 of "links" takes "open" or "filled", not "round".');
  });
});
