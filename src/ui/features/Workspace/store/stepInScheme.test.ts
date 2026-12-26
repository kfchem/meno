import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { useNotices } from "../../../notices";
import { createWorkspaceDocument } from "../document";
import { headSides } from "../chem/atomMap";
import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import { arrowLines, headsOf } from "../../../../lib/chem/arrowBranches";
import { arrowDrop } from "../utils/arrowDrop";
import { selectionMover } from "../utils/dragSelection";
import { addStep, movedOn, stepDropped, stepPlace } from "../utils/stepPutIn";
import { readWorkspace } from "../utils/workspace";
import type { Arrow, EditorState } from "./types";

/** A step put in at every arrow of whole schemes (utils/stepPutIn; docs/EDITOR-2D.md, *A step put in*): each arrow has on its sides after it what it had before. */

type At = [x: number, y: number];
const line = (from: At, to: At, more: object = {}) => ({ x: (from[0] + to[0]) / 2, y: (from[1] + to[1]) / 2, angle: Math.atan2(to[1] - from[1], to[0] - from[0]), length: Math.hypot(to[0] - from[0], to[1] - from[1]), ...more });
/** A chain of `n` + 3 atoms, the last of its own kind, its middle at `at`. */
const LAST = ["O", "N", "S", "F", "Cl", "Br", "I", "P", "Si", "B", "Se", "O", "N"];
const chain = ([x, y]: At, k: number, n = 0) => Array.from({ length: 3 + n }, (_, i) => ({ x: x + (i - (2 + n) / 2) * 1.56, y: y + (i % 2 ? 0.45 : -0.45), r: 0.9, el: i === 2 + n ? LAST[k] : "C" }));

/** A page of compounds with their middles where they are given, a number under each; arrows with words over them, plus signs. */
function page(compounds: At[], arrows: object[], pluses: At[] = [], bare: number[] = []) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const atoms = compounds.flatMap((at, k) => (bare.includes(k) ? [{ x: at[0], y: at[1], r: 0.9, el: LAST[k] }] : chain(at, k)));
  const first = compounds.map((_, k) => compounds.slice(0, k).reduce((n, _at, j) => n + (bare.includes(j) ? 1 : 3), 0));
  const bonds = compounds.flatMap((_, k) => (bare.includes(k) ? [] : [0, 1].map((i) => ({ id: 500 + 2 * k + i, a: first[k] + i, b: first[k] + i + 1, order: 1 }))));
  st().putRead({ atoms: atoms.map((a, id) => ({ id, ...a })), bonds } as never, { arrows, pluses: pluses.map(([x, y]) => ({ x, y })), captions: [] } as never);
  const ids = st().model.atoms.map((a) => a.id);
  doc.edit("words", (d) => ({
    ...d,
    nextCaptionId: 100,
    captions: [
      ...compounds.map(([x, y], k) => ({ id: k + 1, x, y: y - 1.8, text: `${k + 1}`, of: { atom: ids[first[k]] }, number: true })),
      ...d.arrows.map((a, k) => ({ id: 50 + k, x: a.x, y: a.y + 0.9, text: `w${k}`, arrow: a.id })),
    ],
  }) as never);
  st().clearSel();
  return { doc, store, st };
}
const opened = (name: string) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(readFileSync(`${__dirname}/fixtures/${name}.json`, "utf8"))!, true);
  return { doc, store, st: () => store.getState() };
};

const down = (across: number, leaves = 0.4) => ({ leaves, corners: [{ along: leaves, across }], to: { along: 1, across } });
const SCHEMES: Record<string, () => ReturnType<typeof page>> = {
  "three rows, an equilibrium and an arrow with two heads": () => opened("threeRowScheme"),
  "an arrow with three heads, one of what it gives going on in a row of its own": () =>
    page(
      [[0, 0], [11, 0], [22, 0], [22, -9], [22, -18], [33, -9], [29, -18]],
      [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0], { branches: [down(-9), down(-18)] }), line([25.5, -9], [29.5, -9])],
      [[25.5, -18]],
    ),
  "a cycle an arrow leads to, in another row": () => {
    const p = page([[0, 0], [11, 0], [22, 0], [22, -14], [30, -22]], [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0], { branches: [down(-14)] })]);
    p.doc.edit("cycle", (d) => ({ ...d, cycles: [{ id: 1, x: 30, y: -14, r: 8, clockwise: true }] }) as never);
    return p;
  },
  "heads that part upward": () => page([[0, 0], [11, 0], [22, 0], [22, 10], [33, 10]], [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0], { branches: [down(10)] }), line([25.5, 10], [29.5, 10])]),
  "two arrows that part and meet again": () =>
    page([[0, 0], [11, 0], [22, 9], [22, -9], [33, 0], [44, 0]], [line([3.5, 0], [7.5, 0]), line([14, 2], [18.5, 7]), line([14, -2], [18.5, -7]), line([25.5, 7], [30, 2]), line([25.5, -7], [30, -2]), line([36.5, 0], [40.5, 0])]),
  "an arrow with two heads whose compounds meet again": () =>
    page([[0, 0], [11, 0], [11, -11], [22, 0]], [line([3.5, 0], [7.5, 0], { branches: [down(-11)] }), line([14.5, 0], [18.5, 0]), line([14, -8], [18.5, -3])]),
  "a row that goes on down the page and back": () => page([[0, 0], [11, 0], [22, 0], [22, -11], [11, -11], [0, -11]], [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0]), line([22, -3], [22, -8]), line([18.5, -11], [14.5, -11]), line([7.5, -11], [3.5, -11])]),
  "a sum, a salt, a reagent over the arrow, and a row that goes on from the row above": () =>
    page([[0, 0], [7, 0], [18, 0], [29, 0], [22, 5.4], [11, -14], [30.9, -1.5]], [line([10.5, 0], [14.5, 0]), line([21.5, 0], [25.5, 0]), line([2, -14], [6, -14])], [[3.5, 0]], [6]),
  "a retrosynthesis whose last compound is made of two": () => page([[0, 0], [11, 0], [22, 0], [29, 0], [22, -10]], [line([3.5, 0], [7.5, 0], { kind: "retrosynthetic" }), line([14.5, 0], [18.5, 0], { kind: "retrosynthetic" }), line([22, -7.5], [22, -3], {})], [[25.5, 0]]),
};

const key = (side: number[][]) => side.map((ids) => [...ids].sort((p, q) => p - q).join()).sort();
const readAt = (s: EditorState, a: Arrow) => {
  const r = headSides(s.model, a, s.pluses, s.arrows, s.cycles);
  return { tail: key(r.reactants), heads: r.heads.map((h) => ({ head: h.head, of: key(h.products) })), left: key(r.left) };
};
const readAll = (s: EditorState) => new Map(s.arrows.map((a) => [a.id, readAt(s, a)]));
/** Where a step is asked at an arrow, by each of its heads: a little before the head's point. */
const pointsAt = (a: Arrow): At[] => {
  if (headsOf(a) === 1) return [[a.x + Math.cos(a.angle) * 0.2, a.y + Math.sin(a.angle) * 0.2]];
  const { line: main, branches } = arrowLines(a);
  return [main, ...branches].map((pts) => [pts[pts.length - 1].x - 0.4 * Math.cos(a.angle), pts[pts.length - 1].y - 0.4 * Math.sin(a.angle)]);
};

afterEach(() => useNotices.setState({ notices: [] }));

describe("a step put in at every arrow of a scheme", () => {
  for (const [name, make] of Object.entries(SCHEMES))
    it(`leaves each arrow what it had on its sides: ${name}`, () => {
      const arrows = make().st().arrows.length;
      let put = 0;
      const said: string[] = [];
      for (let k = 0; k < arrows; k++) {
        const heads = pointsAt(make().st().arrows[k]).length;
        for (let h = 0; h < heads; h++) {
          const { doc, store, st } = make();
          const arrow = st().arrows[k];
          const [x, y] = pointsAt(arrow)[h];
          const place = stepPlace(st(), arrow.id, { x, y });
          if (!place) continue;
          const before = readAll(st());
          const was = doc.getState();
          const { parted } = movedOn(st(), place);
          const there = new Set(st().model.atoms.map((a) => a.id));
          if (place.tail.length) addStep(store, arrow.id, { x, y });
          else if (!stepDropped(store, { atoms: chain([x, y], 0).map((a, id) => ({ id: 9000 + id, ...a })), bonds: [0, 1].map((i) => ({ id: 9100 + i, a: 9000 + i, b: 9001 + i, order: 1 })) } as never, { x, y })) continue;
          put++;
          const at = `${name}: arrow ${k}, head ${place.head}`;
          const after = readAll(st());
          const [made] = st().arrows.filter((a) => !before.has(a.id));
          const step = key([st().model.atoms.flatMap((a) => (there.has(a.id) ? [] : [a.id]))]);
          for (const [id, sides] of before) if (id !== arrow.id && !parted.some((p) => p.arrow === id)) expect(after.get(id), `${at}, read at ${id}`).toEqual(sides);
          const [mine, now] = [before.get(arrow.id)!, after.get(arrow.id)!];
          expect(now, at).toEqual({ ...mine, heads: mine.heads.map((q) => (q.head === place.head ? { ...q, of: step } : q)) });
          expect(after.get(made.id), at).toEqual({ tail: step, heads: [{ head: 0, of: mine.heads.find((q) => q.head === place.head)!.of }], left: [] });
          // (what could not go along is said, and only then)
          expect(useNotices.getState().notices.map((n) => n.id), at).toEqual(parted.length ? ["step-put-in"] : []);
          useNotices.setState({ notices: [] });
          if (parted.length) said.push(`${k}`);
          // (each number under the compound it was under, as far from it)
          const off = (s: EditorState) => s.captions.flatMap((c) => (c.of && "atom" in c.of && there.has(c.of.atom) ? [[c.text, c.x - s.model.atoms.find((a) => a.id === (c.of as { atom: number }).atom)!.x]] : [])) as [string, number][];
          const wereOff = new Map(off(was as never as EditorState & { model: EditorState["model"] }));
          for (const [text, dx] of off(st())) expect(dx, `${at}, ${text}`).toBeCloseTo(wereOff.get(text)!, 6);
          expect(arrowEnds(made).to.x - arrowEnds(made).from.x).not.toBeNaN();
          doc.undo();
          expect(doc.getState().model).toEqual(was.model);
        }
      }
      expect(put).toBeGreaterThanOrEqual(arrows - 1);
      // (only at the arrows of a way round - at a head whose line turns, none is put in: whichever of them the step is put in at, the way along the others is as long as it was)
      expect(said).toEqual(name.startsWith("two arrows that part") ? ["1", "2", "3", "4"] : name.endsWith("whose compounds meet again") ? ["0", "1", "2"] : []);
    });
});

describe("a structure let go over an arrow of a scheme", () => {
  it("is said to have parted two compounds that stand on the way round, as a step added from the menu is", () => {
    const { doc, store, st } = page(
      [[0, 0], [11, 0], [22, 9], [22, -9], [33, 0], [44, 0], [0, -30]],
      [line([3.5, 0], [7.5, 0]), line([14, 2], [18.5, 7]), line([14, -2], [18.5, -7]), line([25.5, 7], [30, 2]), line([25.5, -7], [30, -2]), line([36.5, 0], [40.5, 0])],
    );
    const atoms = new Set(st().model.atoms.slice(18, 21).map((a) => a.id));
    store.setState({ sel: { atoms, bonds: new Set() } });
    const [mover, drop] = [selectionMover(store, "drag-1"), arrowDrop(store)];
    const p = { x: 5.8, y: 0 };
    mover.to(p.x, p.y + 30);
    drop.step("drag-1", p, atoms);
    expect(drop.drop("drag-1", atoms)).toBe(true);
    expect(useNotices.getState().notices).toEqual([]);
    doc.undo();
    // (over the arrow to the upper one of the two)
    store.setState({ sel: { atoms, bonds: new Set() } });
    const [again, there] = [selectionMover(store, "drag-2"), arrowDrop(store)];
    const q = { x: 16.6, y: 4.9 };
    again.to(q.x, q.y + 30);
    there.step("drag-2", q, atoms);
    expect(useNotices.getState().notices).toEqual([]);
    expect(there.drop("drag-2", atoms)).toBe(true);
    expect(useNotices.getState().notices).toMatchObject([{ id: "step-put-in", text: "C2H5Cl went on with the row, and C2H5F stayed. Drag the arrow between them so that it reaches both again." }]);
  });
});

describe("what goes with a compound that goes on in another row", () => {
  // (1 to 2, 2 to 3 and, by a second head, to 4 far under it; from 4 on to 5, with 6 written over that arrow; 7 over 5, by no arrow, and 8 by nothing)
  const make = () => {
    const p = page([[0, 0], [11, 0], [22, 0], [22, -14], [33, -14], [27.5, -11], [33, -4.9], [0, -30]], [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0], { branches: [down(-14)] }), line([25.5, -14], [29.5, -14])]);
    const words = (id: number, x: number, y: number, text: string) => ({ id, x, y, text });
    p.doc.edit("more", (d) => ({
      ...d,
      nextCaptionId: 200,
      captions: [...(d.captions ?? []), words(150, 24, -16.6, "21%"), words(151, 22, -21, "a footnote"), words(152, 2, -14, "beside nothing")],
      shapes: [{ id: 1, kind: "rect", x0: 18.8, x1: 25.2, y0: -17.4, y1: -12 }, { id: 2, kind: "rect", x0: -4, x1: 37, y0: -23, y1: 4 }, { id: 3, kind: "rect", x0: -4, x1: 25, y0: -33, y1: -11 }],
    }) as never);
    return p;
  };
  const placed = (s: EditorState) => new Map<string, number>([
    ...s.captions.map((c) => [c.text, c.x] as const),
    ...s.arrows.map((a, k) => [`arrow ${k}`, a.x] as const),
    ...s.shapes.map((q) => [`shape ${q.id}`, (q as unknown as { x0: number }).x0] as const),
    ...s.model.atoms.map((a) => [`atom ${a.el}${s.model.atoms.filter((b) => b.el === a.el).indexOf(a)}`, a.x] as const),
  ]);

  it("is its number, the words and the frame by it, and what is written over its arrows; nothing else", () => {
    const { store, st } = make();
    const was = placed(st());
    addStep(store, st().arrows[0].id, { x: 5.6, y: 0 });
    const now = placed(st());
    const by = now.get("2")! - was.get("2")!;
    expect(by).toBeGreaterThan(7);
    const stood = [...was].filter(([k, x]) => Math.abs(now.get(k)! - x) < 1e-6).map(([k]) => k);
    const went = [...was].filter(([k, x]) => Math.abs(now.get(k)! - x - by) < 1e-6).map(([k]) => k);
    expect(stood.length + went.length).toBe(was.size);
    expect(stood.filter((k) => !k.startsWith("atom"))).toEqual(["1", "7", "8", "w0", "a footnote", "beside nothing", "arrow 0", "shape 2", "shape 3"]);
    expect(stood.filter((k) => k.startsWith("atom") && !k.startsWith("atom C"))).toEqual(["atom O0", "atom I0", "atom P0"]);
  });

  it("is the plus sign that joins two of them", () => {
    const { store, st } = SCHEMES["an arrow with three heads, one of what it gives going on in a row of its own"]();
    const x = () => st().model.atoms.find((a) => a.el === "N")!.x;
    const was = x();
    addStep(store, st().arrows[0].id, { x: 5.6, y: 0 });
    expect(st().pluses[0].x - 25.5).toBeCloseTo(x() - was, 6);
  });

  it("is not the row under it, though that goes on from its last compound", () => {
    const { store, st } = SCHEMES["three rows, an equilibrium and an arrow with two heads"]();
    const was = st().arrows.map((a) => a.x);
    addStep(store, st().arrows[1].id, { x: st().arrows[1].x + 0.2, y: st().arrows[1].y });
    expect(st().arrows.slice(0, 8).map((a, k) => Math.abs(a.x - was[k]) > 1)).toEqual([false, false, true, false, false, false, false, false]);
  });

  it("is the whole of the catalytic cycle it is on", () => {
    const { store, st } = SCHEMES["a cycle an arrow leads to, in another row"]();
    const x = (el: string) => st().model.atoms.find((a) => a.el === el)!.x;
    const [second, fifth] = [x("N"), x("Cl")];
    addStep(store, st().arrows[0].id, { x: 5.6, y: 0 });
    const by = x("N") - second;
    expect(by).toBeGreaterThan(7);
    expect([st().cycles[0].x - 30, x("Cl") - fifth]).toEqual([expect.closeTo(by, 6), expect.closeTo(by, 6)]);
  });

  it("goes over with the arrow where the new compound comes before it: what is written over the arrow with its words", () => {
    const { st } = page([[0, 0], [11, 0], [5.5, 4]], [line([3.5, 0], [7.5, 0])]);
    const { arrow, on } = movedOn(st(), stepPlace(st(), st().arrows[0].id, { x: 5.6, y: 0 })!);
    const el = (ids: ReadonlySet<number>) => st().model.atoms.filter((a) => ids.has(a.id) && a.el !== "C").map((a) => a.el);
    expect([el(arrow.atoms), el(on.atoms)]).toEqual([["S"], ["N"]]);
  });

  it("is not what stands on another slide: said, and left there", () => {
    const { doc, store, st } = make();
    doc.edit("slides", (d) => ({ ...d, slides: [{ id: 1, x: 16, y: 0, w: 46, h: 14 }, { id: 2, x: 16, y: -16, w: 46, h: 14 }] }) as never);
    const was = placed(st());
    addStep(store, st().arrows[0].id, { x: 5.6, y: 0 });
    const now = placed(st());
    expect([now.get("4"), now.get("5"), now.get("arrow 2")]).toEqual([was.get("4"), was.get("5"), was.get("arrow 2")]);
    expect(now.get("3")).toBeGreaterThan(was.get("3")!);
    expect(useNotices.getState().notices.map((n) => n.text)).toEqual(["C2H7N went on with the row, and C2H5F stayed. Drag the arrow between them so that it reaches both again."]);
  });
});
