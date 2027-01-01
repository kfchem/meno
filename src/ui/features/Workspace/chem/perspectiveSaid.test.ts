import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { cipMarksOf, cipSaid } from "./cipMarks";
import { unsureOf } from "./drawing";
import { identityOfDrawn } from "./identityOf";
import { chair, haworth } from "../../../../lib/layout/testdata/projections";
import type { DrawnAtom, DrawnBond } from "../../../../lib/layout/drawn";
import { NOT_MARKED } from "../../../../lib/chem/perception/projection/recognise";

/**
 * What a centre's tip says where it is in a ring drawn in perspective with no depth stored (docs/EDITOR-2D.md, *Drawn in perspective*):
 * that its R or S was read from the ring as drawn, or as a Haworth ring - or, where the ring is not read, why, and what to draw.
 */
function modelOf(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, asked: number[]): Model {
  return {
    atoms: d.atoms.map((a, i) => ({ id: i + 1, x: a.x, y: a.y, r: 0.9, el: a.el ?? "C", ...(asked.includes(i) ? { stereoShown: true as const } : {}) })),
    bonds: d.bonds.map((b, k) => ({ id: 100 + k, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
  };
}
/** The drawing with its depth taken away: drawn bond by bond. */
const flat = (d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }) => ({ atoms: d.atoms.map(({ z: _z, centre: _c, ...a }) => a), bonds: d.bonds });

describe("a centre of a ring drawn in perspective with no depth, its R or S asked for", () => {
  const twoMethyls = flat(chair({ 0: "equatorial", 1: "equatorial" }));

  it("has its R or S, and says it was read from the ring as drawn in perspective", () => {
    const m = cipMarksOf(modelOf(twoMethyls, [0, 1]));
    expect(m.centres.size).toBe(2);
    expect(m.said.get("centre-1")).toBe("Read from the ring as drawn in perspective.");
    expect(m.said.get("centre-2")).toBe("Read from the ring as drawn in perspective.");
  });

  it("has none where the ring is on its side with no mark, and says what to draw", () => {
    const onItsSide = { atoms: twoMethyls.atoms.map((a) => ({ ...a, x: -a.y, y: a.x })), bonds: twoMethyls.bonds };
    const m = cipMarksOf(modelOf(onItsSide, [0, 1]));
    expect(m.centres.size).toBe(0);
    expect(m.said.get("centre-1")).toBe(`No R or S: ${NOT_MARKED}.`);
    expect(m.said.get("centre-1")).toBe("No R or S: the ring is drawn in perspective, but its near and far are not marked: draw its near bonds bold.");
  });

  it("says a Haworth ring's centre was read as a Haworth ring", () => {
    const glucose = flat(haworth([true, false, true, false, true]));
    const m = cipMarksOf(modelOf(glucose, [1]));
    expect(m.centres.size).toBe(1);
    expect(m.said.get("centre-2")).toBe("Read as a Haworth ring.");
  });

  it("says of a ring drawn flat, no wedge, what it always said: no configuration drawn", () => {
    const hexagon: { atoms: DrawnAtom[]; bonds: DrawnBond[] } = {
      atoms: [...[...Array(6)].map((_, k) => ({ x: Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3), hs: k < 2 ? 1 : 2 })), { x: 2, y: 0, hs: 3 }, { x: 1, y: 1.73, hs: 3 }],
      bonds: [...[...Array(6)].map((_, k) => ({ a: k, b: (k + 1) % 6, order: 1 as const })), { a: 0, b: 6, order: 1 }, { a: 1, b: 7, order: 1 }],
    };
    const m = cipMarksOf(modelOf(hexagon, [0]));
    expect(m.said.get("centre-1")).toBe(cipSaid("undrawn", "centre"));
  });
});

describe("a ring taken for one drawn in perspective but not read, nothing asked", () => {
  const twoMethyls = flat(chair({ 0: "equatorial", 1: "equatorial" }));
  const onItsSide = { atoms: twoMethyls.atoms.map((a) => ({ ...a, x: -a.y, y: a.x })), bonds: twoMethyls.bonds };

  it("shows the unread mark on each of its atoms that carries a group, its words saying what to draw - and none on its bare CH2s", () => {
    const u = unsureOf(modelOf(onItsSide, []));
    expect([...u.atoms].sort((p, q) => p - q)).toEqual([1, 2]);
    // (the same words as the R or S asked of it: "No R or S:" and why)
    expect(u.said.get(1)).toBe(`No R or S: ${NOT_MARKED}.`);
  });

  it("shows nothing where the ring is read, nor on a ring drawn flat", () => {
    expect(unsureOf(modelOf(twoMethyls, [])).atoms.size).toBe(0);
    const hexagon: { atoms: DrawnAtom[]; bonds: DrawnBond[] } = {
      atoms: [...[...Array(6)].map((_, k) => ({ x: Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3), hs: k < 2 ? 1 : 2 })), { x: 2, y: 0, hs: 3 }, { x: 1, y: 1.73, hs: 3 }],
      bonds: [...[...Array(6)].map((_, k) => ({ a: k, b: (k + 1) % 6, order: 1 as const })), { a: 0, b: 6, order: 1 }, { a: 1, b: 7, order: 1 }],
    };
    expect(unsureOf(modelOf(hexagon, [])).atoms.size).toBe(0);
  });
});


describe("a chair drawn steep and the textbook chair, the same compound", () => {
  // trans-4-methylcyclohexanol, made up, its OH and methyl equatorial, ring atoms 0-5, the OH's O at 6 on 0 and the methyl at 7 on 3: drawn as
  // seen from about 20 degrees above the ring's mean plane (long ring bonds about twice the short ones), and as the textbook chair (ring
  // bonds alike)
  const bonds: DrawnBond[] = [...[...Array(6)].map((_, k) => ({ a: k, b: (k + 1) % 6, order: 1 as const })), { a: 0, b: 6, order: 1 }, { a: 3, b: 7, order: 1 }];
  const els = ["C", "C", "C", "C", "C", "C", "O", "C"];
  const hs = [1, 2, 2, 1, 2, 2, 1, 3];
  const atomsAt = (xy: number[][]): DrawnAtom[] => xy.map(([x, y], i) => ({ x, y, el: els[i], hs: hs[i] }));
  const steep = {
    atoms: atomsAt([[1.45, -0.2349], [0.725, 0.6644], [-0.725, 0.1946], [-1.45, 0.2349], [-0.725, -0.6644], [0.725, -0.1946], [2.8922, 0.245], [-2.8922, -0.245]]),
    bonds,
  };
  const textbook = {
    atoms: atomsAt([[1.8239, 0.6495], [0.375, 0.2613], [-1.0739, 0.6495], [-1.8239, -0.6495], [-0.375, -0.2613], [1.0739, -0.6495], [3.2728, 0.2613], [-3.2728, -0.2613]]),
    bonds,
  };

  it("reads r at both centres either way, and gives one identity", () => {
    for (const [name, d] of [["steep", steep], ["textbook", textbook]] as const) {
      const m = cipMarksOf(modelOf(d, [0, 3]));
      expect([m.centres.get(1), m.centres.get(4)], name).toEqual(["r", "r"]);
    }
    const a = identityOfDrawn(modelOf(steep, []));
    const b = identityOfDrawn(modelOf(textbook, []));
    expect(a.complete && b.complete).toBe(true);
    expect(a.text).toBe(b.text);
    // (and it says the configuration: the same compound drawn as a flat hexagon, no configuration drawn, is another identity)
    const hexagon = { atoms: atomsAt([...[...Array(6)].map((_, k) => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)]), [2, 0], [-2, 0]]), bonds };
    expect(identityOfDrawn(modelOf(hexagon, [])).text).not.toBe(a.text);
  });
});

describe("a centre of a ring drawn in space, shown by its place alone, nothing asked", () => {
  /** The drawing as the page has it, its ring atoms with their depth and shown by their places. */
  const inSpace = (d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }): Model => {
    const m = modelOf(d, []);
    return { ...m, atoms: m.atoms.map((a, i) => ({ ...a, ...(d.atoms[i].z != null ? { z: d.atoms[i].z } : {}), ...(d.atoms[i].centre ? { stereoCentre: true as const } : {}) })) };
  };
  /** The methyl on ring atom 0 led half way between its axial and its equatorial place. */
  const halfWay = (others: Record<number, "axial" | "equatorial">) => {
    const [ax, eq] = [chair({ 0: "axial", ...others }), chair({ 0: "equatorial", ...others })];
    const [at, a, e] = [ax.atoms[0], ax.atoms[6], eq.atoms[6]];
    const way = (g: DrawnAtom) => ({ x: (g.x - at.x) / Math.hypot(g.x - at.x, g.y - at.y), y: (g.y - at.y) / Math.hypot(g.x - at.x, g.y - at.y) });
    const mid = { x: way(a).x + way(e).x, y: way(a).y + way(e).y };
    const long = Math.hypot(mid.x, mid.y) / 1.5;
    return { atoms: ax.atoms.map((p, i) => (i === 6 ? { ...p, x: at.x + mid.x / long, y: at.y + mid.y / long } : p)), bonds: ax.bonds };
  };

  it("is marked where its place says neither way, with why, no wedge and no double bond in the drawing", () => {
    const { atoms, said } = unsureOf(inSpace(halfWay({ 1: "equatorial" })));
    expect([...atoms]).toEqual([1]);
    expect(said.get(1)).toBe("No R or S: its bond is drawn between its two free positions.");
  });

  it("has no mark where it is read, where a wavy bond says either, and where the atom is no stereocentre", () => {
    expect(unsureOf(inSpace(chair({ 0: "axial", 1: "equatorial" }))).atoms.size).toBe(0);
    const wavy = inSpace(halfWay({ 1: "equatorial" }));
    wavy.bonds = wavy.bonds.map((b) => ([b.a, b.b].includes(1) && [b.a, b.b].includes(7) ? { ...b, stereo: "wavy" as const } : b));
    expect(unsureOf(wavy).atoms.size).toBe(0);
    // (methylcyclohexane)
    expect(unsureOf(inSpace(halfWay({}))).atoms.size).toBe(0);
  });
});
