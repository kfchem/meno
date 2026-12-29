/**
 * Arrows after a Clean-up (docs/EDITOR-2D.md, *Anchored*; docs/REFERENCES.md, *Move, turn, Clean-up*): a relation with an end on an atom
 * or a bond the Clean-up moved is laid again for the new drawing - an electron-pushing arrow's bend and an arrow between atoms' side let
 * go, Meno's rule laying it - and keeps what it means: its ends, a fishhook's one electron, where it leaves, its heads, dashes and
 * colour. One with no end moved stays the same object. So on every path - the key, a selection, each choice of each option, a part,
 * Draw as chair and Draw flat - and one Undo brings back the drawing and its arrows together. Known answers, measured: the arrows of an
 * E2, an SN2, an addition to a ketone and a fishhook pair, laid on the drawing Clean-up gives, clear of the labels and wedges. The
 * plugin that reads a SMILES stood in for as chem/cleanUpWith.test.ts stands in for it (testdata/flatSeed).
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { labelHulls, labelSetOf } from "../../../../lib/chem/layout2d";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { linkParts, pointAt, pushMeasures, pushStroke } from "../../../../lib/chem/pushArrow";
import { linkHeads, type Relation } from "../../../../lib/chem/relation";
import { linkMeasures } from "../../../../lib/chem/relationArrow";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { drawnFlatOn } from "../projections/flatBeside";
import { chairsOn } from "../projections/onRings";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { linkShapes } from "../utils/links";
import { pushShapes } from "../utils/pushes";
import { ringsOf } from "../utils/rings";
import { cleanUp } from "./cleanUp";
import { CleanUpRefused, NotAllAsAsked } from "./cleanUpSaid";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("./testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

type P = { x: number; y: number };
type Scene = { m: Model; relations: Relation[] };
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });

/** A canvas holding `m` and `relations`, as a workspace tab is put together. */
function canvas({ m, relations }: Scene) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10, relations, nextRelationId: relations.length + 1 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/**
 * An E2 on a bromocyclohexane, drawn awry by hand: C1 (1) to C6 (6) round the ring, C2's methyl (7) and C1's Br (8) hashed, C2's H (9)
 * drawn, a hydroxide (10) beside it; the hydroxide onto the H, the C-H bond's pair into C1-C2, the C-Br bond's onto the Br.
 */
function e2(): Scene {
  const ring = [1, 2, 3, 4, 5, 6].map((id, k) => {
    const t = ((30 + 60 * k) * Math.PI) / 180;
    const wob = 0.25 * Math.sin(id * 2.3);
    return { id, el: "C", x: 20 + (L + wob) * Math.cos(t), y: 20 + (L - wob) * Math.sin(t), r: 0.3 };
  });
  const [c1, c2] = ring;
  return {
    m: {
      atoms: [
        ...ring,
        { id: 7, el: "C", x: c2.x - 1.2, y: c2.y + 1.5, r: 0.3 },
        { id: 8, el: "Br", x: c1.x + 1.7, y: c1.y - 0.2, r: 0.3 },
        { id: 9, el: "H", x: c2.x + 0.9, y: c2.y + 1.3, r: 0.3 },
        { id: 10, el: "O", charge: -1, x: c2.x + 4.5, y: c2.y + 2.5, r: 0.3 },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 4, 5), bond(15, 5, 6), bond(16, 6, 1), bond(17, 2, 7, { stereo: "down", narrow: 2 }), bond(18, 1, 8, { stereo: "down", narrow: 1 }), bond(19, 2, 9)],
    },
    relations: [
      { id: 1, kind: "electrons", ends: [{ atom: 10 }, { atom: 9 }] },
      { id: 2, kind: "electrons", ends: [{ bond: 19 }, { bond: 11 }] },
      { id: 3, kind: "electrons", ends: [{ bond: 18 }, { atom: 8 }] },
    ],
  };
}

/** An SN2: bromoethane drawn awry - C1 (1), C2 (2), Br (3) - and a hydroxide (4) to its left: the hydroxide onto C2, the C-Br bond's pair onto the Br. */
function sn2(): Scene {
  return {
    m: {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "C", x: 1.5, y: 0.5, r: 0.3 },
        { id: 3, el: "Br", x: 2.3, y: -0.9, r: 0.3 },
        { id: 4, el: "O", charge: -1, x: -1.8, y: 1.9, r: 0.3 },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3)],
    },
    relations: [
      { id: 1, kind: "electrons", ends: [{ atom: 4 }, { atom: 2 }] },
      { id: 2, kind: "electrons", ends: [{ bond: 12 }, { atom: 3 }] },
    ],
  };
}

/** An addition to a ketone: butan-2-one drawn awry - C1 (1), C2 (2), O (3), C3 (4), C4 (5) - and a cyanide (6, 7) above it: the cyanide's C onto C2, the C=O's pair onto the O. */
function ketone(): Scene {
  return {
    m: {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "C", x: 1.4, y: 0.6, r: 0.3 },
        { id: 3, el: "O", x: 1.7, y: 2.1, r: 0.3 },
        { id: 4, el: "C", x: 2.9, y: -0.2, r: 0.3 },
        { id: 5, el: "C", x: 4.1, y: 0.7, r: 0.3 },
        { id: 6, el: "C", charge: -1, x: -0.6, y: 3.2, r: 0.3 },
        { id: 7, el: "N", x: -2.2, y: 3.6, r: 0.3 },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3, { order: 2 }), bond(13, 2, 4), bond(14, 4, 5), bond(15, 6, 7, { order: 3 })],
    },
    relations: [
      { id: 1, kind: "electrons", ends: [{ atom: 6 }, { atom: 2 }] },
      { id: 2, kind: "electrons", ends: [{ bond: 12 }, { atom: 3 }] },
    ],
  };
}

/** A fishhook pair: dimethyl peroxide drawn awry - C (1), O (2), O (3), C (4) - its O-O bond's two electrons one onto each O. */
function fishhooks(): Scene {
  return {
    m: {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "O", x: 1.2, y: 0.9, r: 0.3 },
        { id: 3, el: "O", x: 2.6, y: 0.4, r: 0.3 },
        { id: 4, el: "C", x: 3.5, y: 1.8, r: 0.3 },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4)],
    },
    relations: [
      { id: 1, kind: "electrons", ends: [{ bond: 12 }, { atom: 2 }], shape: { half: true } },
      { id: 2, kind: "electrons", ends: [{ bond: 12 }, { atom: 3 }], shape: { half: true } },
    ],
  };
}

/** Hexan-2-one drawn awry - C1 (1), C2 (2), O (3), C3 (4) to C6 (7) - and an arrow between C1 and C4 (5) set on its left by hand, one head, dashed, coloured. */
function linked(): Scene {
  return {
    m: {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
        { id: 2, el: "C", x: 1.3, y: 0.9, r: 0.3 },
        { id: 3, el: "O", x: 1.1, y: 2.4, r: 0.3 },
        { id: 4, el: "C", x: 2.7, y: 0.2, r: 0.3 },
        { id: 5, el: "C", x: 4.0, y: 1.1, r: 0.3 },
        { id: 6, el: "C", x: 5.6, y: 0.5, r: 0.3 },
        { id: 7, el: "C", x: 6.8, y: 1.6, r: 0.3 },
      ],
      bonds: [bond(11, 1, 2), bond(12, 2, 3, { order: 2 }), bond(13, 2, 4), bond(14, 4, 5), bond(15, 5, 6), bond(16, 6, 7)],
    },
    relations: [{ id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 5 }], shape: { side: 1, heads: [false, true], dash: true }, color: "#1f77b4" }],
  };
}

const segmentsCross = (a: P, b: P, c: P, d: P) => {
  const o = (p: P, q: P, r: P) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
const inPolygon = (p: P, poly: readonly P[]) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
};
const toSegment = (p: P, a: P, b: P) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
/** How far a point is from a polygon's ink: none inside it. */
const offPolygon = (p: P, poly: readonly P[]) => (inPolygon(p, poly) ? 0 : Math.min(...poly.map((q, i) => toSegment(p, q, poly[(i + 1) % poly.length]))));
const polygonsMeet = (a: readonly P[], b: readonly P[]) =>
  a.some((p) => inPolygon(p, b)) || b.some((p) => inPolygon(p, a)) || a.some((p, i) => b.some((q, j) => segmentsCross(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));

/**
 * Each arrow of the page as the canvas draws it: the bonds its line crosses, by id, a `w` after a wedge's or a hash's; the labels its
 * line runs over, its ink within half the line's width of a letter's; the labels its head lies on; and how far it stands off the line
 * between its ends, in bonds.
 */
function drawn(d: WorkspaceDocument) {
  const style = styleOf(d.style);
  const opts = editorLayoutOptions(style);
  const atoms = d.model.atoms.map((a) => layoutAtomOf(a));
  const layout = layoutByStructure(atoms, layoutBonds(d.model.bonds, new Map(atoms.map((a, i) => [a.id, i]))), opts, 1, structureLayouts());
  const set = labelSetOf(opts);
  const letters = layout.texts.map((t) => ({ text: t.text, hulls: labelHulls(t, opts.fontPx, set).map((h) => h.map((p) => ({ x: p.x + t.x, y: p.y + t.y }))) }));
  const at = new Map(d.model.atoms.map((a) => [a.id, a]));
  const pm = pushMeasures(style, L);
  const lm = linkMeasures(style, L);
  const one = (id: number, line: { start: P; c1: P; c2: P; end: P }, heads: readonly (readonly P[])[], width: number) => {
    const pts = Array.from({ length: 201 }, (_, i) => pointAt(line, i / 200));
    const way = { x: line.end.x - line.start.x, y: line.end.y - line.start.y };
    const chord = Math.hypot(way.x, way.y);
    return {
      id,
      crossed: d.model.bonds.filter((b) => pts.slice(1).some((p, i) => segmentsCross(pts[i], p, at.get(b.a)!, at.get(b.b)!))).map((b) => `${b.id}${b.stereo === "up" || b.stereo === "down" ? "w" : ""}`),
      overLabel: letters.filter((k) => pts.some((p) => k.hulls.some((h) => offPolygon(p, h) < width / 2))).map((k) => k.text),
      headOn: letters.filter((k) => heads.some((hd) => k.hulls.some((h) => polygonsMeet(hd, h)))).map((k) => k.text),
      rise: Math.max(...pts.map((p) => Math.abs((p.x - line.start.x) * way.y - (p.y - line.start.y) * way.x) / chord)) / L,
    };
  };
  const relations = d.relations ?? [];
  return [
    ...pushShapes(relations, atoms, d.model.bonds, layout, opts, opts.fontPx, pm).map(({ push, shape }) => {
      const s = pushStroke(shape, !!push.shape?.half, pm);
      return one(push.id, { start: s.curve[0], c1: s.curve[1], c2: s.curve[2], end: s.curve[3] }, [s.head], pm.thickness);
    }),
    ...linkShapes(relations, atoms, d.model.bonds, layout, opts, opts.fontPx, lm).map(({ push, shape }) => {
      const parts = linkParts(shape, linkHeads(push), push.shape?.head === "filled" ? "full" : "open", lm);
      return one(push.id, parts.line, parts.heads, lm.thickness);
    }),
  ].sort((a, b) => a.id - b.id);
}

/** An arrow clear of what it should keep clear of: no wedge or hash crossed, no label run over, no head on one. */
const clear = (a: ReturnType<typeof drawn>[number]) => ({ id: a.id, wedges: a.crossed.filter((c) => c.endsWith("w")), overLabel: a.overLabel, headOn: a.headOn });
const clearOf = (id: number) => ({ id, wedges: [], overLabel: [], headOn: [] });

describe("arrows after a Clean-up: laid again for the new drawing, clear of its labels and wedges", () => {
  it("an E2: three short arrows, none across a wedge or a label nor with its head on one; one Undo brings back the drawing and its arrows", async () => {
    const before = e2();
    const { doc, store } = canvas(before);
    await cleanUp(store, null);
    const after = drawn(doc.getState());
    expect(after.map(clear)).toEqual([clearOf(1), clearOf(2), clearOf(3)]);
    // (measured: the hydroxide's comes round the methyl 0.81 of a bond off the line between its ends, where it was a wide loop 1.21 off;
    //  the C-H bond's crosses the ring bond C2-C3 on its way into C1-C2, as it must - the methyl's hash, the other way, not)
    expect(after[0].crossed).toEqual([]);
    expect(after[0].rise).toBeLessThan(0.9);
    expect(after[1].crossed).toEqual(["12"]);
    expect(after[2].crossed).toEqual([]);
    expect(doc.getState().relations).toEqual(before.relations);
    doc.undo();
    expect(doc.getState().model).toEqual(before.m);
    expect(doc.getState().relations).toEqual(before.relations);
  });

  it("an SN2, an addition to a ketone and a fishhook pair: every arrow clear, none across a bond, each what it was - the fishhooks half", async () => {
    for (const make of [sn2, ketone, fishhooks]) {
      const before = make();
      const { doc, store } = canvas(before);
      await cleanUp(store, null);
      expect(doc.getState().model, make.name).not.toEqual(before.m);
      const after = drawn(doc.getState());
      expect(after.map(clear), make.name).toEqual(before.relations.map((r) => clearOf(r.id)));
      expect(after.flatMap((a) => a.crossed), make.name).toEqual([]);
      expect(doc.getState().relations, make.name).toEqual(before.relations);
      doc.undo();
      expect(doc.getState().model, make.name).toEqual(before.m);
      expect(doc.getState().relations, make.name).toEqual(before.relations);
    }
  });

  it("an arrow between atoms set on a side by hand takes Meno's side, its heads, dashes and colour kept; one Undo brings the side back", async () => {
    const before = linked();
    const { doc, store } = canvas(before);
    await cleanUp(store, null);
    expect(doc.getState().relations).toEqual([{ id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 5 }], shape: { heads: [false, true], dash: true }, color: "#1f77b4" }]);
    expect(drawn(doc.getState()).map(clear)).toEqual([clearOf(1)]);
    doc.undo();
    expect(doc.getState().relations).toEqual(before.relations);
  });

  it("by a part: an arrow on the part laid again, one wholly outside it the same object, untouched", async () => {
    // (hexan-2-one's chain, its C4-C5-C6 end drawn awry and cleaned up alone; an arrow bent by hand on that end, and one between C1 and
    //  the O, set on a side by hand)
    const m = linked().m;
    const part = { atoms: [5, 6, 7], bonds: [15, 16] };
    const awry = { ...m, atoms: m.atoms.map((a) => (part.atoms.includes(a.id) ? { ...a, y: a.y + 0.5 * Math.sin(a.id) } : a)) };
    const inside: Relation = { id: 1, kind: "electrons", ends: [{ bond: 16 }, { atom: 7 }], shape: { half: true, bend: { along: 0.5, out: 0.9 } } };
    const outside: Relation = { id: 2, kind: "link", ends: [{ atom: 1 }, { atom: 3 }], shape: { side: -1 } };
    const { doc, store } = canvas({ m: awry, relations: [inside, outside] });
    await cleanUp(store, part.atoms, CLEAN_UP_DEFAULTS, { part });
    const after = doc.getState();
    expect(after.model).not.toEqual(awry);
    for (const id of [1, 2, 3]) expect(after.model.atoms.find((a) => a.id === id)).toEqual(awry.atoms.find((a) => a.id === id));
    expect(after.relations![0]).toEqual({ id: 1, kind: "electrons", ends: [{ bond: 16 }, { atom: 7 }], shape: { half: true } });
    expect(after.relations![1]).toBe(outside);
    doc.undo();
    expect(doc.getState().model).toEqual(awry);
    expect(doc.getState().relations).toEqual([inside, outside]);
  });
});

describe("arrows after a Clean-up: the same on every path", () => {
  /** What every path should leave of `was`, on a drawing whose atoms moved or not as `now` has them: laid again where an end moved. */
  function expected(was: readonly Relation[], before: Model, now: Model): unknown[] {
    const ends = (r: Relation) => r.ends.flatMap((e) => ("atom" in e ? [e.atom] : "gap" in e ? [...e.gap] : "bond" in e ? before.bonds.filter((b) => b.id === e.bond).flatMap((b) => [b.a, b.b]) : []));
    const moved = (id: number) => {
      const [a, b] = [before.atoms.find((x) => x.id === id)!, now.atoms.find((x) => x.id === id)];
      return !b || a.x !== b.x || a.y !== b.y;
    };
    return was.map((r) => {
      if (!ends(r).some(moved)) return r;
      const { bend: _bend, side: _side, ...shape } = r.shape ?? {};
      const { shape: _shape, ...rest } = r;
      return Object.keys(shape).length ? { ...rest, shape } : rest;
    });
  }

  /** Cyclohexanol drawn awry, a methoxide beside it: an arrow from the methoxide onto C1 bent by hand from its lone pair, and one between C1 and C4 set on a side by hand, dashed, coloured. */
  async function cyclohexanol(): Promise<{ m: Model; relations: Relation[]; ring: number[] }> {
    const placed = withoutStereoOpen(await structureFromSmiles("OC1CCCCC1.C[O-]", styleOf(createWorkspaceDocument().getState().style))) as Model;
    const m = { ...placed, atoms: placed.atoms.map((a) => ({ ...a, x: a.x + (L / 4) * Math.sin(a.id * 1.7), y: a.y + (L / 4) * Math.cos(a.id * 2.3) })) };
    const ring = ringsOf(m)[0].ids;
    const o = m.atoms.find((a) => a.el === "O" && a.charge === -1)!.id;
    const c1 = ring.find((id) => m.bonds.some((b) => (b.a === id || b.b === id) && m.atoms.find((a) => a.id === (b.a === id ? b.b : b.a))?.el === "O"))!;
    const c4 = ring[(ring.indexOf(c1) + 3) % 6];
    return {
      m,
      ring: [...ring],
      relations: [
        { id: 1, kind: "electrons", ends: [{ atom: o }, { atom: c1 }], shape: { fromPair: true, bend: { along: 0.4, out: 1.1 } } },
        { id: 2, kind: "link", ends: [{ atom: c1 }, { atom: c4 }], shape: { side: -1, dash: true }, color: "#d62728" },
      ],
    };
  }

  it("the key, a selection and each choice of each option: each arrow on what moved laid again, the rest as it was; one Undo each", async () => {
    const { m, relations } = await cyclohexanol();
    const asks: [string, number[] | null, CleanUpOptions][] = [
      ["the key", null, CLEAN_UP_DEFAULTS],
      ["a selection", [relations[0].ends.flatMap((e) => ("atom" in e ? [e.atom] : []))[1]], CLEAN_UP_DEFAULTS],
      ...CLEAN_UP_ROWS.flatMap((row) => row.choices.filter((c) => !("bond" in c && c.bond)).map((c) => [`${row.field}: ${String(c.value)}`, null, { ...CLEAN_UP_DEFAULTS, [row.field]: c.value } as CleanUpOptions] as [string, null, CleanUpOptions])),
    ];
    expect(asks.length).toBeGreaterThanOrEqual(10);
    for (const [path, around, options] of asks) {
      const { doc, store } = canvas({ m, relations });
      const left = await cleanUp(store, around, options).then(
        () => [] as string[],
        (e: unknown) => {
          if (e instanceof CleanUpRefused) return e.refused.map((l) => l.formula);
          if (e instanceof NotAllAsAsked) return [`${e.atoms.length} atoms: ${e.message}`];
          throw e;
        },
      );
      const now = doc.getState().model;
      expect(now, path).not.toEqual(m);
      expect(doc.getState().relations, path).toEqual(expected(relations, m, now));
      // (what comes no nearer a shape is left as it lay: the ring with its one group square; nor does it fold any wider, said of it alone, never of the methoxide, one bond)
      expect(left, path).toEqual({ "shape: square": ["C6H12O"], "shape: wide": ["7 atoms: This structure does not fold to that shape."] }[path] ?? []);
      // (both arrows have an end on the ring, which every other path draws anew but the one that leaves the skeleton as it lies)
      if (!left.includes("C6H12O") && path !== "skeleton: asItLies") expect(doc.getState().relations!.map((r) => [r.shape?.bend, r.shape?.side]), path).toEqual([
        [undefined, undefined],
        [undefined, undefined],
      ]);
      doc.undo();
      expect(doc.getState().model, path).toEqual(m);
      expect(doc.getState().relations, path).toEqual(relations);
    }
  });

  it("Draw as chair and Draw flat: an arrow on the ring laid again, its lone pair, dashes and colour kept; one Undo each", async () => {
    const { m, relations, ring } = await cyclohexanol();
    const { doc, store } = canvas({ m, relations });
    const made = chairsOn(doc.getState().model, [ring]);
    if (!made || "refused" in made) throw new Error("no chair");
    store.getState().drawAsChair(made);
    const chair = doc.getState().model;
    expect(chair.atoms.filter((a) => a.z != null)).toHaveLength(6);
    expect(doc.getState().relations).toEqual(expected(relations, m, chair));
    expect(doc.getState().relations).toEqual([
      { id: 1, kind: "electrons", ends: relations[0].ends, shape: { fromPair: true } },
      { id: 2, kind: "link", ends: relations[1].ends, shape: { dash: true }, color: "#d62728" },
    ]);
    doc.undo();
    expect(doc.getState().relations).toEqual(relations);
    doc.redo();
    // (flat again: the bend given back by hand first, to be let go again)
    const bent = doc.getState().relations!.map((r) => (r.id === 1 ? { ...r, shape: { ...r.shape, bend: { along: 0.5, out: 0.7 } } } : r));
    doc.reset({ ...doc.getState(), relations: bent });
    expect(await drawnFlatOn(store, [ring])).toBeNull();
    expect(doc.getState().model.atoms.filter((a) => a.z != null)).toEqual([]);
    expect(doc.getState().relations![0]).toEqual({ id: 1, kind: "electrons", ends: relations[0].ends, shape: { fromPair: true } });
    doc.undo();
    expect(doc.getState().relations).toEqual(bent);
  });
});
