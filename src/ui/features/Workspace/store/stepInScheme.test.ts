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
import { movedOn, stepPlace } from "../utils/stepGoing";
import { addStep, stepDropped } from "../utils/stepPutIn";
import { readWorkspace } from "../utils/workspace";
import { drawnStructureBox } from "../utils/tiedCaptions";
import { thingBoxes } from "../utils/thingBoxes";
import { columnAt, frameOfPaper } from "../presenting/printFrames";
import { pointOfStyle } from "../restyle";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { pageAsLaid } from "../utils/arrowWords";
import type { Arrow, EditorState } from "./types";
import { measured } from "../../../../testing/timeouts";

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

/** The numbers after a step at each arrow in turn, by hand from the reading order of *Number compounds*: rows top to bottom by the arrows' middles, each left to right (its last scheme, three rows' third, has no number and gets none). */
const NUMBERS: Record<string, string[]> = {
  "three rows, an equilibrium and an arrow with two heads": ["1 3 4 5 A 6a 6b: 2", "1 2 4 5 A 6a 6b: 3", "1 2 3 5 A 6a 6b: 4", "1 2 3 4 A 6a 6b: 5", "1 2 3 4 A 6a 6b: 5", "1 2 3 4 A 6a 6b: 5", "1 2 3 4 A 6a 6b: 5", "1 2 3 4 A: "],
  "an arrow with three heads, one of what it gives going on in a row of its own": ["1 3 4 5 6 8 7: 2", "1 2 7 4 5 8 6: 3", "1 2 3 4 5 8 6: 7"],
  "a cycle an arrow leads to, in another row": ["1 3 4 5 5: 2", "1 2 5 4 5: 3"],
  "heads that part upward": ["3 5 6 1 2: 4", "3 4 6 1 2: 5", "4 5 6 1 3: 2"],
  "two arrows that part and meet again": ["4 1 2 7 3 6: 5", "6 5 2 7 3 4: 1", "3 1 2 7 5 6: 4", "4 1 2 7 5 6: 3", "6 5 1 7 2 3: 4", "4 1 2 7 3 6: 5"],
  "an arrow with two heads whose compounds meet again": ["1 4 3 5: 2", "1 2 3 5: 4", "3 4 5 2: 1"],
  "a row that goes on down the page and back": ["1 3 4 5 6 7: 2", "1 2 4 5 6 7: 3", "1 2 3 5 6 7: 4", "1 2 3 4 5 6: 7", "1 2 3 4 7 6: 5"],
  "a sum, a salt, a reagent over the arrow, and a row that goes on from the row above": ["1 2 4 5 5 6 7: 3", "1 2 3 5 5 6 7: 4", "1 2 3 4 5 5 7: 1"],
  "a retrosynthesis whose last compound is made of two": ["1 3 4 5 6: 2", "1 2 4 5 6: 3", "1 2 3 4 6: 5"],
};

const key = (side: number[][]) => side.map((ids) => [...ids].sort((p, q) => p - q).join()).sort();
const readAt = (s: EditorState, a: Arrow) => {
  const r = headSides(s.model, a, s.pluses, s.arrows, s.cycles);
  return { tail: key(r.reactants), heads: r.heads.map((h) => ({ head: h.head, of: key(h.products) })), left: key(r.left) };
};
const readAll = (s: EditorState) => new Map(s.arrows.map((a) => [a.id, readAt(s, a)]));
/** The numbers as they read: those there were, in the order of the compounds they stand under, and after a colon the one of the compound put in (its atoms `made`). */
const numbersNow = (s: EditorState, made: string): string => {
  const mine = new Set(made.split(",").map(Number));
  const of = (put: boolean) => s.captions.filter((c) => c.number && c.of && "atom" in c.of && mine.has(c.of.atom) === put).sort((p, q) => p.id - q.id).map((c) => c.text);
  return `${of(false).join(" ")}: ${of(true).join(" ")}`;
};
/** Where a step is asked at an arrow, by each of its heads: a little before the head's point. */
const pointsAt = (a: Arrow): At[] => {
  if (headsOf(a) === 1) return [[a.x + Math.cos(a.angle) * 0.2, a.y + Math.sin(a.angle) * 0.2]];
  const { line: main, branches } = arrowLines(a);
  return [main, ...branches].map((pts) => [pts[pts.length - 1].x - 0.4 * Math.cos(a.angle), pts[pts.length - 1].y - 0.4 * Math.sin(a.angle)]);
};

/** The box of a thing on the page, as it is drawn. */
const boxOf = (s: EditorState, kind: string, id: number) => thingBoxes({ ...s, style: s.docStyle } as never, (k, n) => k === kind && n === id)[0].box;

afterEach(() => useNotices.setState({ notices: [] }));

describe("a step put in at every arrow of a scheme", () => {
  for (const [name, make] of Object.entries(SCHEMES))
    it(`leaves each arrow what it had on its sides: ${name}`, () => {
      const arrows = make().st().arrows.length;
      let put = 0;
      const ran: string[] = [];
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
          // (what could not go along is said, and a row that runs past its print frame - the three rows' second before its branched arrow, and their third - and only then)
          const past = name.startsWith("three rows") && (k === 4 || k === 7);
          expect(useNotices.getState().notices.map((n) => n.id), at).toEqual(parted.length || past ? ["step-put-in"] : []);
          useNotices.setState({ notices: [] });
          if (parted.length) said.push(`${k}`);
          // (each number under the compound it was under, as far from it)
          const off = (s: EditorState) => s.captions.flatMap((c) => (c.of && "atom" in c.of && there.has(c.of.atom) ? [[c.id, c.x - s.model.atoms.find((a) => a.id === (c.of as { atom: number }).atom)!.x]] : [])) as [number, number][];
          const wereOff = new Map(off(was as never as EditorState & { model: EditorState["model"] }));
          for (const [id, dx] of off(st())) expect(dx, `${at}, number ${id}`).toBeCloseTo(wereOff.get(id)!, 6);
          ran.push(numbersNow(st(), step[0]));
          expect(arrowEnds(made).to.x - arrowEnds(made).from.x).not.toBeNaN();
          doc.undo();
          expect(doc.getState().model).toEqual(was.model);
        }
      }
      expect(put).toBeGreaterThanOrEqual(arrows - 1);
      expect(ran).toEqual(NUMBERS[name]);
      // (only at the arrows of a way round - at a head whose line turns, none is put in: whichever of them the step is put in at, the way along the others is as long as it was)
      expect(said).toEqual(name.startsWith("two arrows that part") ? ["1", "2", "3", "4"] : name.endsWith("whose compounds meet again") ? ["0", "1", "2"] : []);
    }, measured(2_300));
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
    // (a number by what it was: it reads otherwise once the scheme is numbered again)
    ...s.captions.map((c) => [c.number ? `${c.id}` : c.text, c.x] as const),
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

describe("the numbers of a scheme a step is put into", () => {
  // (1 to 2 to 3; free words that name 2 by its number, tied, and 3 by letters alone)
  const make = (numbers: readonly (string | null)[]) => {
    const p = page([[0, 0], [11, 0], [22, 0]], [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0])]);
    p.doc.edit("numbers", (d) => {
      const captions = d.captions!.flatMap((c) => (c.number ? (numbers[c.id - 1] == null ? [] : [{ ...c, text: numbers[c.id - 1]! }]) : [c]));
      const second = d.captions!.find((c) => c.id === 2)!.of as { atom: number };
      return { ...d, nextCaptionId: 200, captions: [...captions, { id: 150, x: 0, y: -9, text: `from ${numbers[1]}`, marks: [{ from: 5, to: 5 + (numbers[1] ?? "").length, of: second.atom }] }] };
    });
    return p;
  };
  const words = (s: EditorState) => s.captions.find((c) => c.id === 150)!.text;
  const under = (s: EditorState) => [...s.captions].filter((c) => c.of && "atom" in c.of).sort((p, q) => p.x - q.x).map((c) => c.text);
  const part = (el: string) => ({ atoms: [0, 1, 2].map((id) => ({ id: 9000 + id, x: id * 1.3, y: 30 + (id % 2) * 0.75, r: 0.9, el: id === 2 ? el : "C" })), bonds: [0, 1].map((i) => ({ id: 9100 + i, a: 9000 + i, b: 9001 + i, order: 1 })) }) as never;
  /** A step put in at the first arrow, each of the three ways: from its menu, put down over it (a paste, Space twice), and dropped on it. */
  const WAYS: Record<string, (p: ReturnType<typeof make>, el?: string) => void> = {
    "from the menu": ({ store, st }) => addStep(store, st().arrows[0].id, { x: 5.7, y: 0 }),
    "put down over the arrow": ({ store }, el = "I") => expect(stepDropped(store, part(el), { x: 5.7, y: 0 })).toBe(true),
    "dropped on the arrow": ({ doc, store, st }, el = "I") => {
      const had = new Set(st().model.atoms.map((a) => a.id));
      st().pasteModel(part(el));
      expect(doc.getState().model.atoms.length).toBe(had.size + 3);
      const atoms = new Set(st().model.atoms.flatMap((a) => (had.has(a.id) ? [] : [a.id])));
      store.setState({ sel: { atoms, bonds: new Set() } });
      const [mover, drop] = [selectionMover(store, "drag-n"), arrowDrop(store)];
      const p = { x: 5.7, y: 0 };
      mover.to(p.x, p.y - 30);
      drop.step("drag-n", p, atoms);
      expect(drop.drop("drag-n", atoms)).toBe(true);
    },
  };
  for (const [way, put] of Object.entries(WAYS)) {
    it(`run on again from the first, and the words that name them follow, in the one undo: ${way}`, () => {
      const p = make(["1", "2", "3"]);
      const was = p.doc.getState();
      put(p);
      expect([under(p.st()), words(p.st())]).toEqual([["1", "2", "3", "4"], "from 3"]);
      expect(useNotices.getState().notices).toEqual([]);
      p.doc.undo();
      expect(p.doc.getState().captions).toEqual(was.captions);
    });
    it(`stay as they are where one compound has none, or none has: ${way}`, () => {
      for (const [numbers, now] of [[["1", null, "3"], ["1", "3"]], [[null, null, null], []]] as const) {
        const p = make(numbers);
        put(p);
        expect(under(p.st())).toEqual(now);
      }
    });
  }
  it("are one for a compound put in that the scheme has already, drawn twice", () => {
    const p = make(["1", "2", "3"]);
    WAYS["put down over the arrow"](p, "S");
    expect(under(p.st())).toEqual(["1", "2", "3", "2"]);
  });
  it("start where they started, keep their letters, and leave a compound the name it has", () => {
    for (const [numbers, now] of [[["5", "6", "7"], ["5", "6", "7", "8"]], [["4", "5a", "5b"], ["4", "5", "6a", "6b"]], [["1", "A", "2"], ["1", "2", "A", "3"]]] as const) {
      const p = make(numbers);
      WAYS["from the menu"](p);
      expect(under(p.st())).toEqual(now);
    }
  });
  it("stand under their compounds, the new one's under it, once it is there", () => {
    const p = make(["1", "2", "3"]);
    WAYS["from the menu"](p);
    for (const c of p.st().captions.filter((q) => q.number)) {
      const atom = p.st().model.atoms.find((a) => a.id === (c.of as { atom: number }).atom)!;
      // (the middle of its atoms, or of its drawn box, its last label in it)
      expect(Math.abs(c.x - atom.x - 1.56)).toBeLessThan(0.6);
      expect([atom.y - c.y > 0.9, atom.y - c.y < 2]).toEqual([true, true]);
    }
  });
});

/** A page with everything of it in one print frame, whose left edge is a bond to the left of it and whose top is as far over it: a column of 84 or 178 mm, or A4. */
const FRAMES = ["84 mm", "178 mm", "A4"] as const;
function framed(p: ReturnType<typeof page>, frame: (typeof FRAMES)[number]) {
  const { atoms } = p.st().model;
  const [x0, y1] = [Math.min(...atoms.map((a) => a.x)) - 1.56, Math.max(...atoms.map((a) => a.y)) + 3];
  const point = pointOfStyle(p.st().docStyle);
  const made = frame === "A4" ? frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point) : columnAt({ width: parseInt(frame) }, { x: 0, y: 0 }, y1 - Math.min(...atoms.map((a) => a.y)) + 4, point);
  p.doc.edit("frame", (d) => ({ ...d, slides: [{ ...made, id: 1, x: x0 + made.w / 2, y: y1 - made.h / 2 }] }) as never);
  const { x, w } = p.st().slides[0];
  return { ...p, left: x - w / 2, right: x + w / 2 };
}

/** At which arrows of the schemes with branches, ways round, corners and rows that turn a step makes the row run past the edge of each frame: none of them is broken into rows. */
const PAST: Record<string, [number[], number[], number[]]> = {
  "an arrow with three heads, one of what it gives going on in a row of its own": [[0, 1], [], []],
  "a cycle an arrow leads to, in another row": [[0, 1], [], []],
  "heads that part upward": [[0, 1], [], []],
  "two arrows that part and meet again": [[0, 1, 2], [], [1, 4]],
  "an arrow with two heads whose compounds meet again": [[0, 1, 2], [], [2]],
  // (its last row goes to the left: past the left edge, whatever the frame)
  "a row that goes on down the page and back": [[0, 1, 3, 4], [3, 4], [3, 4]],
  "a sum, a salt, a reagent over the arrow, and a row that goes on from the row above": [[0, 1], [], []],
  "a retrosynthesis whose last compound is made of two": [[0, 1], [], [2]],
};

describe("a step put into a scheme that lies in a print frame", () => {
  for (const frame of FRAMES)
    for (const [name, make] of Object.entries(SCHEMES).slice(1))
      it(`keeps every reading, and says where a row that may not be broken runs past its edge: ${name}, ${frame}`, () => {
        const past: number[] = [];
        const arrows = make().st().arrows.length;
        for (let k = 0; k < arrows; k++) {
          const p = framed(make(), frame);
          const { doc, store, st } = p;
          const arrow = st().arrows[k];
          const [x, y] = pointsAt(arrow)[0];
          const place = stepPlace(st(), arrow.id, { x, y });
          if (!place?.tail.length) continue;
          const was = doc.getState();
          const before = readAll(st());
          const { parted } = movedOn(st(), place);
          addStep(store, arrow.id, { x, y });
          const after = readAll(st());
          for (const [id, sides] of before) if (id !== arrow.id && !parted.some((q) => q.arrow === id)) expect(after.get(id), `arrow ${k}, read at ${id}`).toEqual(sides);
          const said = useNotices.getState().notices.map((n) => n.text).join(" ");
          useNotices.setState({ notices: [] });
          if (/^The row now runs past the edge of the (column|print frame)\.$|both again\. The row now runs past/.test(said)) past.push(k);
          else expect([k, said.includes("edge")]).toEqual([k, false]);
          // (its arrows and compounds all in as many rows as before: none of these may be broken)
          expect(st().arrows.filter((a) => !before.has(a.id) || a.id === arrow.id).every((a) => a.y > 0 || a.y === arrow.y || Math.sin(a.angle) !== 0)).toBe(true);
          doc.undo();
          const { model, captions, arrows: lines, pluses, slides } = doc.getState();
          expect({ model, captions, lines, pluses, slides }).toEqual({ model: was.model, captions: was.captions, lines: was.arrows, pluses: was.pluses, slides: was.slides });
        }
        expect(past).toEqual(PAST[name][FRAMES.indexOf(frame)]);
      });
});

describe("a full row", () => {
  /** A row of `n` compounds 11 apart, each a chain, an arrow between each two and the next; then `more` in rows of their own that each go on from the one above. */
  const rowOf = (n: number, more: { y: number; n: number }[] = []) =>
    page(
      [...Array.from({ length: n }, (_, i): At => [11 * i, 0]), ...more.flatMap(({ y, n: m }) => Array.from({ length: m }, (_, i): At => [6 + 11 * i, y]))],
      [...Array.from({ length: n - 1 }, (_, i) => line([3.5 + 11 * i, 0], [7.5 + 11 * i, 0])), ...more.flatMap(({ y, n: m }) => Array.from({ length: m }, (_, i) => line([-1.5 + 11 * i, y], [2.5 + 11 * i, y])))],
    );
  const middle = (s: EditorState, k: number) => s.model.atoms[3 * k + 1];
  /** Each compound's place, those there were in order and the new one last: its row, counted down from 0. */
  const rowsNow = (s: EditorState) => {
    const ys = Array.from({ length: s.model.atoms.length / 3 }, (_, k) => middle(s, k).y);
    const lines = [...ys].sort((p, q) => q - p).filter((y, i, all) => i === 0 || all[i - 1] - y > 2);
    return ys.map((y) => lines.findIndex((l) => l - y < 2)).join("");
  };
  const put = (p: ReturnType<typeof rowOf>, k: number) => addStep(p.store, p.st().arrows[k].id, { x: p.st().arrows[k].x + 0.2, y: p.st().arrows[k].y });

  it("goes on in a row under it, the arrow first and where the row starts, each step as it was in itself, read and numbered on", () => {
    // (what fits, a bond at either side: three in 84 mm, 29.8 wide on the page, six in 178 mm, 63.1, seven in A4, 74.4; a step more at each arrow in turn, and each time the last goes)
    for (const [frame, n] of [["84 mm", 3], ["178 mm", 6], ["A4", 7]] as const)
      for (let k = 0; k < n - 1; k++) {
        const p = framed(rowOf(n), frame);
        const { doc, st, left, right } = p;
        const was = doc.getState();
        const start = drawnStructureBox(st().model, new Set([0, 1, 2].map((i) => st().model.atoms[i].id)), st().docStyle)!.x0;
        const [far, before] = [middle(st(), n - 1).x - st().arrows[n - 2].x, readAll(st())];
        put(p, k);
        const at = `${frame}, arrow ${k}`;
        expect(rowsNow(st()), at).toBe(`${"0".repeat(n - 1)}10`);
        // (the arrow that leads to the last: the new one, where the step is put in at that)
        const last = st().arrows[k === n - 2 ? n - 1 : n - 2];
        expect(arrowEnds(last).from.x, at).toBeCloseTo(start, k === n - 2 ? 6 : 0);
        expect([last.y, middle(st(), n - 1).x - last.x], at).toEqual([expect.closeTo(middle(st(), n - 1).y - 0.45, 6), expect.closeTo(far, 6)]);
        // (two bonds, 3.12, from the lowest number of the row above - the new compound's own, 2.0 under its label at -1.1 - to the words over the arrow, 1.7 over it, or, over the new one with none, the compound's label, 1.1)
        expect(Math.abs(-last.y - (3.1 + 3.12 + (k === n - 2 ? 1.1 : 1.7))), at).toBeLessThan(0.5);
        for (const a of st().model.atoms) expect([a.x > left, a.x < right], at).toEqual([true, true]);
        const after = readAll(st());
        for (const [id, sides] of before) if (id !== st().arrows[k].id) expect(after.get(id), at).toEqual(sides);
        const step = key([st().model.atoms.slice(-3).map((a) => a.id)]);
        expect(after.get(st().arrows[n - 1].id), at).toMatchObject({ tail: step });
        expect(numbersNow(st(), step[0]), at).toBe(`${Array.from({ length: n }, (_, i) => (i <= k ? i + 1 : i + 2)).join(" ")}: ${k + 2}`);
        expect(useNotices.getState().notices, at).toEqual([]);
        doc.undo();
        expect(doc.getState().model).toEqual(was.model);
        expect([doc.getState().captions, doc.getState().slides]).toEqual([was.captions, was.slides]);
      }
  });

  it("goes on in the row that goes on from it already, and that one in the next; a row is opened under the last", () => {
    // (84 mm: 1, 2, 3; then 4 and 5; then 6. With one more after 1, 3 goes before 4, and 5 before 6)
    const p = framed(rowOf(3, [{ y: -7, n: 2 }, { y: -14, n: 1 }]), "84 mm");
    const before = readAll(p.st());
    expect(before.get(p.st().arrows[2].id)!.tail).toEqual(before.get(p.st().arrows[1].id)!.heads[0].of);
    put(p, 0);
    expect(rowsNow(p.st())).toBe("0011220");
    const after = readAll(p.st());
    for (const a of p.st().arrows.slice(1, 5)) expect(after.get(a.id)).toEqual(before.get(a.id));
    // (no row is opened: the two go down only by what the new compound's number stands lower than the others)
    const [first, , third, , fifth, made] = p.st().arrows.map((a) => a.y);
    expect([first, made, third - fifth]).toEqual([0, 0, expect.closeTo(7, 6)]);
    expect(Math.abs(-7 - third - 0.5)).toBeLessThan(0.1);
  });

  it("takes down what lies below in the frame by what clears it alone, and what is without a frame, or in another, stays as it was", () => {
    const make = () => {
      const p = rowOf(3);
      p.doc.edit("words", (d) => ({ ...d, nextCaptionId: 300, captions: [...d.captions!, { id: 200, x: 4, y: -7, text: "a footnote" }] }) as never);
      return p;
    };
    const foot = (s: EditorState) => s.captions.find((c) => c.id === 200)!.y;
    const p = framed(make(), "84 mm");
    put(p, 0);
    // (the footnote a bond under the new row's number)
    expect(rowsNow(p.st())).toBe("0010");
    expect(boxOf(p.st(), "caption", 3).y0 - boxOf(p.st(), "caption", 200).y1).toBeCloseTo(1.8, 6);
    const free = make();
    put(free, 0);
    expect([rowsNow(free.st()), foot(free.st())]).toEqual(["0000", -7]);
  });

  /** An A4 sheet, 74.4 by 105.2, its top 3 over a row of seven, which is full; a sentence 7 under the row's start, and a scheme of two compounds near the foot of the sheet. */
  const sheet = (more: Partial<Record<"captions" | "pictures" | "conversations", object[]>> = {}, foot = -95) => {
    const p = page([...Array.from({ length: 7 }, (_, i): At => [11 * i, 0]), [4, foot], [15, foot]], [...Array.from({ length: 6 }, (_, i) => line([3.5 + 11 * i, 0], [7.5 + 11 * i, 0])), line([7.5, foot], [11.5, foot])]);
    p.doc.edit("more", (d) => ({ ...d, ...more, nextCaptionId: 300, captions: [...d.captions!, { id: 200, x: 6, y: -7, text: "a sentence of it" }, ...(more.captions ?? [])] }) as never);
    return framed(p, "A4");
  };
  const under = (s: EditorState, id = 200) => boxOf(s, "caption", id);
  const said = () => useNotices.getState().notices.map((n) => n.text);
  const TABLE = { id: 201, x: 2, y: -16, text: "a\tb\nc\td\ne\tf", grid: {} };

  it("leaves in its place what has room under it: the sheet's second scheme does not go over the lower edge", () => {
    const p = sheet();
    const was = p.doc.getState();
    put(p, 0);
    expect(rowsNow(p.st())[6]).toBe("1");
    expect(under(p.st(), 7).y0 - under(p.st()).y1).toBeCloseTo(1.8, 6);
    expect([middle(p.st(), 7).y, middle(p.st(), 8).y, p.st().arrows[6].y]).toEqual([-94.55, -94.55, -95].map((v) => expect.closeTo(v, 6)));
    expect(said()).toEqual([]);
    p.doc.undo();
    expect([p.doc.getState().captions, p.doc.getState().model]).toEqual([was.captions, was.model]);
  });

  it("sends the words under it on past a table and a picture, a bond clear of them, and the scheme after that only as far as they need", () => {
    const picture = { id: 1, name: "p.png", sha256: "b".repeat(64), media: "image/png", px: [64, 48], x: 6, y: -26, w: 8, h: 8, turn: 0 };
    for (const [foot, by] of [[-95, 0], [-34, 1]] as const) {
      const p = sheet({ captions: [TABLE], pictures: [picture] }, foot);
      const table = under(p.st(), 201);
      put(p, 0);
      expect([under(p.st(), 201), p.st().pictures[0]]).toEqual([table, picture]);
      expect(under(p.st()).y1).toBeCloseTo(-30 - 1.8, 6);
      // (the words over its arrow, the highest of it)
      if (by) expect(under(p.st()).y0 - under(p.st(), 56).y1).toBeCloseTo(1.8, 6);
      else expect(middle(p.st(), 7).y).toBeCloseTo(-94.55, 6);
      expect(said()).toEqual([]);
    }
  });

  it("is opened where it fits: past a table or a picture just under it, a bond clear of it, unsaid; over it, said, only where nothing under it is free", () => {
    const picture = (y: number, h: number) => ({ id: 1, name: "p.png", sha256: "b".repeat(64), media: "image/png", px: [64, 48], x: 6, y, w: 8, h, turn: 0 });
    /** The box round the row opened: its arrow, the words over it, its compound and that one's number. */
    const row = (s: EditorState) => {
      const its = [boxOf(s, "structure", s.model.atoms[18].id), boxOf(s, "caption", 7), boxOf(s, "caption", 55)];
      return { y0: Math.min(...its.map((b) => b.y0)), y1: Math.max(...its.map((b) => b.y1)) };
    };
    const free = sheet();
    put(free, 0);
    const [as, high] = [row(free.st()), row(free.st()).y1 - row(free.st()).y0];
    const words = { ...TABLE, y: -7 };
    for (const [more, low] of [[{ captions: [words] }, null], [{ pictures: [picture(-10, 8)] }, -14], [{ pictures: [picture(-12, 8)] }, -16]] as const) {
      const p = sheet(more as never);
      const table = low ?? under(p.st(), 201).y0;
      const was = p.doc.getState();
      put(p, 0);
      expect([rowsNow(p.st())[6], row(p.st()).y1, row(p.st()).y0]).toEqual(["1", expect.closeTo(table - 1.8, 6), expect.closeTo(table - 1.8 - high, 6)]);
      expect([p.st().pictures, p.st().captions.find((c) => c.id === 201)?.y ?? -7]).toEqual([was.pictures ?? [], -7]);
      expect(said()).toEqual([]);
      p.doc.undo();
      expect([p.doc.getState().captions, p.doc.getState().model]).toEqual([was.captions, was.model]);
    }
    // (nothing free under it on the sheet, or only so far down that it would not be read as going on: over it, as far under the row above as ever, and that is said)
    for (const tall of [picture(-54, 98), picture(-45, 74)]) {
      const p = sheet({ pictures: [tall] });
      put(p, 0);
      expect([rowsNow(p.st())[6], row(p.st())]).toEqual(["1", { y0: expect.closeTo(as.y0, 6), y1: expect.closeTo(as.y1, 6) }]);
      expect(said()).toEqual(["The scheme now lies over a picture."]);
      useNotices.setState({ notices: [] });
    }
  });

  it("goes as far under the rows as it was, where an arrow would else be read otherwise", () => {
    // (3 goes to the next row, and would stand there beside 4, one with it to its arrow)
    const p = framed(page([[0, 0], [11, 0], [22, 0], [12, -9]], [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0])]), "84 mm");
    const second = p.st().arrows[1].id;
    const before = readAll(p.st()).get(second);
    put(p, 0);
    const by = p.st().arrows[1].y;
    expect([by < -5, middle(p.st(), 3).x, middle(p.st(), 3).y < -8.55 - 5]).toEqual([true, 12, true]);
    expect(readAll(p.st()).get(second)).toEqual(before);
    expect(said()).toEqual([]);
  });

  it("takes the arrow there along with a compound too wide to stand past it, and what is written by a compound with that", () => {
    const p = rowOf(3);
    p.doc.edit("words", (d) => ({ ...d, nextCaptionId: 300, captions: [...d.captions!, { id: 200, x: 22, y: -3.2, text: "82%" }] }) as never);
    const q = framed(p, "84 mm");
    const yieldOf = () => q.st().captions.find((c) => c.id === 200)!;
    const off = [yieldOf().x - middle(q.st(), 2).x, yieldOf().y - middle(q.st(), 2).y];
    // (nine atoms, 12.5 wide: past the second arrow it would reach to 33, the edge at 26.6; and 3 after it to 28)
    const wide = { atoms: Array.from({ length: 9 }, (_, id) => ({ id: 9000 + id, x: id * 1.56, y: (id % 2) * 0.9, r: 0.9, el: id === 8 ? "I" : "C" })), bonds: Array.from({ length: 8 }, (_, i) => ({ id: 9100 + i, a: 9000 + i, b: 9001 + i, order: 1 })) } as never;
    expect(stepDropped(q.store, wide, { x: 16.8, y: 0 })).toBe(true);
    const [first, second, made] = q.st().arrows.map((a) => a.y);
    expect([first, second < -5, made < second - 5]).toEqual([0, true, true]);
    expect(readAll(q.st()).get(q.st().arrows[2].id)!.tail).toEqual(key([q.st().model.atoms.slice(9).map((a) => a.id)]));
    expect([yieldOf().x - middle(q.st(), 2).x, yieldOf().y - middle(q.st(), 2).y]).toEqual(off.map((v) => expect.closeTo(v, 6)));
    expect(useNotices.getState().notices).toEqual([]);
  });

  it("goes on below a frame whose height is full all the same, and that is said once", () => {
    const p = rowOf(2);
    p.doc.edit("slide", (d) => ({ ...d, slides: [{ id: 1, x: 10, y: 0, w: 27, h: 8 }] }) as never);
    put(p, 0);
    expect(rowsNow(p.st())).toBe("010");
    expect(useNotices.getState().notices.map((n) => n.text)).toEqual(["The scheme now goes on below the lower edge of the slide."]);
  });

  it("is not broken where the next row would not be read as going on from it: it runs past, said", () => {
    // (a compound 15 high at the row's end, that makes the rows farther apart than the first is long: lib/chem/arrowSides)
    const p = rowOf(3);
    p.doc.edit("tall", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a, i) => (i === 8 ? { ...a, x: 22, y: 22 } : i === 6 ? { ...a, x: 22, y: -20 } : a)) } }) as never);
    const q = framed(p, "84 mm");
    const ys = q.st().arrows.map((a) => a.y);
    put(q, 0);
    expect(q.st().arrows.map((a) => a.y)).toEqual([...ys, ys[0]]);
    expect(useNotices.getState().notices.map((n) => n.text)).toEqual(["The row now runs past the edge of the column."]);
  });

  it("comes out alike by a drop and put down over the arrow", () => {
    const chainAt = (y: number) => ({ atoms: [0, 1, 2].map((id) => ({ id: 9000 + id, x: 5 + id * 1.56, y: y + (id % 2) * 0.9, r: 0.9, el: id === 2 ? "I" : "C" })), bonds: [0, 1].map((i) => ({ id: 9100 + i, a: 9000 + i, b: 9001 + i, order: 1 })) }) as never;
    const [p, q] = [framed(rowOf(3), "84 mm"), framed(rowOf(3), "84 mm")];
    expect(stepDropped(p.store, chainAt(0), { x: 5.7, y: 0 })).toBe(true);
    q.st().pasteModel(chainAt(30));
    const atoms = new Set(q.st().model.atoms.slice(-3).map((a) => a.id));
    q.store.setState({ sel: { atoms, bonds: new Set() } });
    const drop = arrowDrop(q.store);
    drop.step("drag-r", { x: 5.7, y: 0 }, atoms);
    expect(drop.drop("drag-r", atoms)).toBe(true);
    const where = (s: EditorState) => [...s.model.atoms, ...s.arrows, ...s.captions].map((a) => [+a.x.toFixed(4), +a.y.toFixed(4)]);
    expect(rowsNow(p.st())).toBe("0010");
    expect(where(q.st())).toEqual(where(p.st()));
    expect(q.st().captions.map((c) => c.text)).toEqual(p.st().captions.map((c) => c.text));
  });
});

describe("the words of the arrow a step is put in at", () => {
  it("stay on the line they are on: the compound put in stands as far off as the arrow is drawn out for them", () => {
    // (2 reaches back over the arrow's point, high over its line: the arrow is drawn out under that, its gap to the box round 2 a third of a bond)
    const make = (text: string) => {
      const p = page([[0, 0], [19, 0]], [line([8, 0], [11, 0])]);
      p.doc.edit("words", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a, i) => (i === 3 ? { ...a, x: 11.5, y: 5 } : a)) }, captions: d.captions!.map((c) => (c.arrow ? { ...c, text } : c)) }) as never);
      return p;
    };
    const laid = (s: EditorState) => {
      const { arrows, captions } = pageAsLaid(s, editorLayoutOptions(styleOf(s.docStyle)));
      return { long: arrows[0].length, lines: (captions.find((c) => c.arrow === arrows[0].id)!.breaks?.length ?? 0) + 1 };
    };
    const was = laid(make("HNO3, H2SO4").st());
    expect([was.lines, was.long > 5]).toEqual([1, true]);
    for (const x of [9.2, 9.8]) {
      const p = make("HNO3, H2SO4");
      const chainAt = { atoms: [0, 1, 2].map((id) => ({ id: 9000 + id, x: id * 1.56, y: (id % 2) * 0.9, r: 0.9, el: id === 2 ? "I" : "C" })), bonds: [0, 1].map((i) => ({ id: 9100 + i, a: 9000 + i, b: 9001 + i, order: 1 })) } as never;
      expect(stepDropped(p.store, chainAt, { x, y: 0 })).toBe(true);
      expect(laid(p.st())).toEqual({ lines: 1, long: expect.closeTo(was.long, 2) });
    }
  });
});

describe("what the longer row runs into", () => {
  /** A row of three compounds 11 apart, numbered; then `more` compounds and arrows of other schemes. A step in it takes the third from 22 to 33. */
  const beside = (more: At[] = [], arrows: object[] = []) => page([[0, 0], [11, 0], [22, 0], ...more], [line([3.5, 0], [7.5, 0]), line([14.5, 0], [18.5, 0]), ...arrows]);
  const words = (p: ReturnType<typeof page>, id: number, x: number, y: number, text: string, more: object = {}) =>
    p.doc.edit("words", (d) => ({ ...d, nextCaptionId: 300, captions: [...d.captions!, { id, x, y, text, ...more }] }) as never);
  const middle = (s: EditorState, k: number): At => [s.model.atoms[3 * k + 1].x, s.model.atoms[3 * k + 1].y];
  const word = (s: EditorState, id: number): At => (({ x, y }) => [x, y] as At)(s.captions.find((c) => c.id === id)!);
  const said = () => useNotices.getState().notices.map((n) => n.text);
  const compound = { atoms: chain([0, 0], 0).map((a, id) => ({ id: 9000 + id, ...a })), bonds: [0, 1].map((i) => ({ id: 9100 + i, a: 9000 + i, b: 9001 + i, order: 1 })) } as never;
  /** A step at the second arrow, put in each of the three ways. */
  const WAYS: Record<string, (p: ReturnType<typeof page>) => void> = {
    "the menu": (p) => addStep(p.store, p.st().arrows[1].id, { x: 16.7, y: 0 }),
    "a compound put down": (p) => expect(stepDropped(p.store, compound, { x: 16.7, y: 0 })).toBe(true),
    "a drop": (p) => {
      p.st().pasteModel({ ...(compound as object), atoms: chain([0, 40], 0).map((a, id) => ({ id: 9000 + id, ...a })) } as never);
      const atoms = new Set(p.st().model.atoms.slice(-3).map((a) => a.id));
      p.store.setState({ sel: { atoms, bonds: new Set() } });
      const drop = arrowDrop(p.store);
      drop.step("drag-c", { x: 16.7, y: 0 }, atoms);
      expect(drop.drop("drag-c", atoms)).toBe(true);
    },
  };

  for (const [way, step] of Object.entries(WAYS))
    it(`goes on down with all that is its own, by what clears the row and a bond, and what that runs into after it: ${way}`, () => {
      // (4 to 5 under the end of the row, a frame round it and "A" by its arrow; 6 under that, alone; "far" clear of all, and "low" under 4)
      const p = beside([[33, -3.4], [44, -3.4], [54, -8.6]], [line([36.5, -3.4], [40.5, -3.4])]);
      words(p, 200, 44, -6.2, "A");
      words(p, 201, 64, -3, "far");
      p.doc.edit("frame", (d) => ({ ...d, shapes: [{ id: 7, kind: "rect", x0: 30, y0: -7, x1: 55, y1: -1.2 }] }) as never);
      const { doc, st } = p;
      const [was, before] = [doc.getState(), readAll(st())];
      const [four, five, six] = [3, 4, 5].map((k) => middle(st(), k));
      step(p);
      const by = middle(st(), 3)[1] - four[1];
      expect(by).toBeLessThan(-1.8);
      expect([middle(st(), 3)[0], middle(st(), 4), word(st(), 200), st().arrows[2].y, st().shapes[0].y1]).toEqual([four[0], [five[0], five[1] + by], [44, -6.2 + by], -3.4 + by, -1.2 + by].map((v) => (Array.isArray(v) ? v.map((q) => expect.closeTo(q, 6)) : expect.closeTo(v, 6))));
      // (the frame's upper line, the highest of it, a bond under 3's number, the lowest of the row there)
      const number = st().captions.find((c) => c.number && c.of && "atom" in c.of && c.of.atom === st().model.atoms[6].id)!;
      expect(boxOf(st(), "caption", number.id).y0 - boxOf(st(), "shape", 7).y1).toBeCloseTo(1.8, 6);
      expect(middle(st(), 5)).toEqual([six[0], expect.any(Number)]);
      expect(boxOf(st(), "shape", 7).y0 - drawnStructureBox(st().model, new Set(st().model.atoms.slice(15, 18).map((a) => a.id)), st().docStyle)!.y1).toBeCloseTo(1.8, 6);
      expect(word(st(), 201)).toEqual([64, -3]);
      // (3 stands over 4 now, and is on neither side of its arrow for that)
      const after = readAll(st());
      for (const [id, { tail, heads }] of before) if (id !== st().arrows[1].id) expect(after.get(id)).toMatchObject({ tail, heads });
      expect(said()).toEqual([]);
      if (way === "a drop") return;
      doc.undo();
      const { model, captions, arrows, shapes } = doc.getState();
      expect({ model, captions, arrows, shapes }).toEqual({ model: was.model, captions: was.captions, arrows: was.arrows, shapes: was.shapes });
    });

  it("stays, and is named, where an arrow of it would then be read otherwise", () => {
    // (4 with an arrow on to nothing, 2.7 under the row, goes down by 2.0; 5, 10.3 under that arrow, is too far to be what it gives, and at 8.3 it would be)
    for (const [y, goes] of [[-13, false], [-15, true]] as const) {
      const p = beside([[33, -2.7], [44, y]], [line([36.5, -2.7], [40.5, -2.7])]);
      const { st } = p;
      words(p, 200, 27, 1, "over it");
      const [four, five, arrow] = [middle(st(), 3), middle(st(), 4), st().arrows[2]];
      const its = () => {
        const { reactants, heads } = headSides(st().model, st().arrows.find((a) => a.id === arrow.id)!, st().pluses, st().arrows, st().cycles);
        return [reactants.length, heads.flatMap((h) => h.products).length];
      };
      expect(its()).toEqual([1, 0]);
      WAYS["the menu"](p);
      expect(its()).toEqual([1, 0]);
      expect(middle(st(), 4)).toEqual(five);
      const by = st().arrows.find((a) => a.id === arrow.id)!.y - arrow.y;
      expect(middle(st(), 3)).toEqual([four[0], expect.closeTo(four[1] + by, 6)]);
      // (nor do the words over the row, run into too)
      expect([by < -1.8, by === 0, word(st(), 200)[1] > 1]).toEqual([goes, !goes, goes]);
      expect(said()).toEqual(goes ? [] : ["The scheme now lies over another scheme and words."]);
      useNotices.setState({ notices: [] });
    }
  });

  it("goes up over the row, and words alone as a scheme does", () => {
    const p = beside();
    words(p, 200, 33, 1, "over it");
    words(p, 201, 33, -2.2, "under it");
    WAYS["the menu"](p);
    const [over, under] = [boxOf(p.st(), "caption", 200), boxOf(p.st(), "caption", 201)];
    const three = drawnStructureBox(p.st().model, new Set(p.st().model.atoms.slice(6, 9).map((a) => a.id)), p.st().docStyle)!;
    const number = p.st().captions.find((c) => c.number && c.of && "atom" in c.of && c.of.atom === p.st().model.atoms[6].id)!;
    expect([over.y0 - three.y1, boxOf(p.st(), "caption", number.id).y0 - under.y1]).toEqual([expect.closeTo(1.8, 6), expect.closeTo(1.8, 6)]);
    expect(said()).toEqual([]);
  });

  it("goes with its scheme, no frame round that; and is run into by the number of the compound put in too", () => {
    const p = beside([[33, -2.7], [44, -2.7]], [line([36.5, -2.7], [40.5, -2.7])]);
    const [four, five, three] = [middle(p.st(), 3), middle(p.st(), 4), p.st().arrows[2].y];
    WAYS["the menu"](p);
    const by = middle(p.st(), 3)[1] - four[1];
    expect([by < -1.8, middle(p.st(), 4)[1] - five[1], p.st().arrows[2].y - three]).toEqual([true, expect.closeTo(by, 6), expect.closeTo(by, 6)]);
    // (nine atoms, 12.5 wide, from 20 to 33: words at 30 reach up to -1.6, over the number under it and clear of itself)
    const wide = { atoms: Array.from({ length: 9 }, (_, id) => ({ id: 9000 + id, x: id * 1.56, y: (id % 2) * 0.9, r: 0.9, el: id === 8 ? "I" : "C" })), bonds: Array.from({ length: 8 }, (_, i) => ({ id: 9100 + i, a: 9000 + i, b: 9001 + i, order: 1 })) } as never;
    const q = beside();
    words(q, 200, 30, -2.3, "a");
    expect(stepDropped(q.store, wide, { x: 16.8, y: 0 })).toBe(true);
    expect(word(q.st(), 200)[1]).toBeLessThan(-3.5);
  });

  it("stays where it is a table, a picture, a PDF or a card, each named once; not one the row lay over already", () => {
    const standing: [string, (p: ReturnType<typeof page>, x: number) => void][] = [
      ["a table", (p, x) => words(p, 200, x, -3, "a\tb\nc\td", { grid: {} })],
      ["a picture", (p, x) => p.doc.edit("picture", (d) => ({ ...d, pictures: [{ id: 1, name: "p.png", sha256: "b".repeat(64), media: "image/png", px: [64, 48], x, y: -4, w: 6, h: 6, turn: 0 }] }) as never)],
      ["a PDF", (p, x) => p.doc.edit("pdf", (d) => ({ ...d, pdfs: [{ id: 1, name: "a.pdf", sha256: "a".repeat(64), pages: [[20, 20]], x, y: -4, page: 0, point: 0.3 }] }) as never)],
      ["a card", (p, x) => p.doc.edit("card", (d) => ({ ...d, sets: [], wires: [], steps: [{ id: 1, kind: "torsion-restraints", x: x - 1, y: -1.5, options: {} }] }) as never)],
    ];
    for (const [name, put] of standing) {
      const p = beside();
      put(p, 33);
      const { captions, pictures, pdfs, steps } = p.st();
      WAYS["the menu"](p);
      expect(said(), name).toEqual([`The scheme now lies over ${name}.`]);
      const now = p.st();
      expect([now.captions.find((c) => c.id === 200), now.pictures, now.pdfs, now.steps]).toEqual([captions.find((c) => c.id === 200), pictures, pdfs, steps]);
      useNotices.setState({ notices: [] });
      // (under the third compound as it was, and 11 wide of it: reached before, and not said)
      const q = beside();
      put(q, 23);
      WAYS["the menu"](q);
      expect(said(), `${name}, met before`).toEqual([]);
    }
    const p = beside();
    standing[0][1](p, 33);
    standing[1][1](p, 34);
    p.doc.edit("two", (d) => ({ ...d, pictures: [...d.pictures!, { ...d.pictures![0], id: 2, x: 31 }] }) as never);
    WAYS["the menu"](p);
    expect(said()).toEqual(["The scheme now lies over a table and a picture."]);
  });

  it("is named where it is another row of the scheme itself; and a frame round the scheme is not run into", () => {
    // (a tall compound under the row's end, which an arrow down from the second compound leads to: it reaches up to where the third then stands)
    const p = beside([[33, -4]], [line([12, -3], [29, -4])]);
    p.doc.edit("frame", (d) => ({ ...d, shapes: [{ id: 7, kind: "rect", x0: -4, y0: -9, x1: 30, y1: 4 }] }) as never);
    const { shapes } = p.st();
    p.doc.edit("tall", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a, i) => (i === 10 ? { ...a, y: -1 } : a)) } }) as never);
    WAYS["the menu"](p);
    expect(p.st().shapes).toEqual(shapes);
    expect(said()).toEqual(["The scheme now lies over another row of it."]);
  });

  /** A slide round the row, `up` over it and `down` under it. */
  const onSlide = (p: ReturnType<typeof page>, up: number, down: number) => p.doc.edit("slide", (d) => ({ ...d, slides: [{ id: 1, x: 17, y: (up - down) / 2, w: 46, h: up + down }] }) as never);
  const inSlide = (s: EditorState, id: number) => {
    const [b, f] = [boxOf(s, "caption", id), s.slides[0]];
    return b.y0 >= f.y - f.h / 2 - 1e-6 && b.y1 <= f.y + f.h / 2 + 1e-6 && b.x0 >= f.x - f.w / 2 - 1e-6 && b.x1 <= f.x + f.w / 2 + 1e-6;
  };

  it("goes to the nearest free place in the slide where there is no room for it on its side, and what is not run into stays", () => {
    // (3.6 under the row, and words need 1.8 and their own height under the row's number: over the row there is room)
    const p = beside();
    words(p, 200, 33, -2.2, "under it");
    onSlide(p, 8, 3.6);
    WAYS["the menu"](p);
    expect([inSlide(p.st(), 200), word(p.st(), 200)[1] > 1.8, said()]).toEqual([true, true, []]);
    // (words run into, and words under these at the slide's foot: the first go over the row, the second stay)
    const q = beside();
    words(q, 200, 33, -2.2, "under it");
    words(q, 201, 33, -5.2, "at the foot");
    onSlide(q, 8, 6);
    WAYS["the menu"](q);
    expect([inSlide(q.st(), 200), word(q.st(), 200)[1] > 1.8, word(q.st(), 201), said()]).toEqual([true, true, [33, -5.2], []]);
  });

  it("goes into no conversation's frame by itself, free as the place there is", () => {
    const p = beside();
    words(p, 200, 33, -2.2, "under it");
    onSlide(p, 8, 3.6);
    p.doc.edit("conversation", (d) => ({ ...d, conversations: [{ id: 1, x0: -5, y0: 2, x1: 39, y1: 7.9, turns: [] }] }) as never);
    WAYS["the menu"](p);
    expect([inSlide(p.st(), 200), said()]).toEqual([false, ["What made room for it now goes past the edge of the slide."]]);
  });

  it("is said to have gone past the edge of the slide it was in", () => {
    const p = beside();
    words(p, 200, 33, -2.2, "under it");
    p.doc.edit("slide", (d) => ({ ...d, slides: [{ id: 1, x: 17, y: 0, w: 46, h: 7 }] }) as never);
    WAYS["the menu"](p);
    expect(said()).toEqual(["What made room for it now goes past the edge of the slide."]);
  });
});
