import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { placedAbbreviation } from "../../../../lib/chem/abbreviationPlace";
import {
  bondSide,
  exitDistance,
  markIndex,
  markFontPx,
  MARK_SCALE,
  MarkObstacles,
  marksOf,
  placeMark,
  segmentHitsRect,
  shownMarks,
  stereoAskedOf,
  type Rect,
  stereoTextEms,
  stereoWaysOut,
  type ChemMarks,
  valenceMessage,
  waysOut,
} from "./marks";

const atom = (id: number, x: number, y: number, el = "C") => ({
  id,
  x,
  y,
  r: 0.9,
  el,
});
const bond = (id: number, a: number, b: number, order: 1 | 2 | 3 = 1) => ({
  id,
  a,
  b,
  order,
});

// but-2-ene, drawn trans, with ids that are not positions
const butene: Model = {
  atoms: [atom(10, 0, 0), atom(11, 1.3, 0.75), atom(12, 2.6, 0), atom(13, 3.9, 0.75)],
  bonds: [bond(20, 10, 11), bond(21, 11, 12, 2), bond(22, 12, 13)],
};

describe("marksOf", () => {
  it("marks an atom with more bonds than it can have by Meno's rule, by id, with its valence and the most it takes; no R, S, E or Z", () => {
    // (but-2-ene with a carbon of five bonds: C2 given two more bonds to new carbons)
    const over: Model = { atoms: [...butene.atoms, atom(14, 2.6, 1.5), atom(15, 2.6, -1.5)], bonds: [...butene.bonds, bond(23, 12, 14), bond(24, 12, 15)] };
    const marks = marksOf(over);
    expect([...marks.valence]).toEqual([[12, { valence: 5, most: 4 }]]);
    expect([...marks.centres]).toEqual([]);
    expect([...marks.doubleBonds]).toEqual([]);
    expect(marksOf(butene).valence.size).toBe(0);
  });

  it("leaves an atom unmarked whose dashed bonds alone are too many - a transition state's - and marks one its whole bonds overload", () => {
    // (the transition state of chloride's attack on methyl bromide: C with three H's and two half bonds)
    const h = [atom(1, 0, 1.8, "H"), atom(2, -0.9, -1.5, "H"), atom(3, 0.9, -1.5, "H")];
    const half = (id: number, a: number, b: number) => ({ ...bond(id, a, b), display: "dashed" as const });
    const state: Model = { atoms: [atom(9, 0, 0), ...h, atom(4, -2, 0, "Cl"), atom(5, 2, 0, "Br")], bonds: [bond(11, 9, 1), bond(12, 9, 2), bond(13, 9, 3), half(14, 4, 9), half(15, 9, 5)] };
    expect(marksOf(state).valence.size).toBe(0);
    // (what a file or a plugin has of it is a carbon of five bonds: Check structures is still told)
    expect([...marksOf(state, { written: true }).valence.keys()]).toEqual([9]);
    // (one of the two drawn whole, the other half: four and a half made, still a transition state's; both whole: five)
    const drawn = (display: "dashed" | "plain") => marksOf({ ...state, bonds: state.bonds.map((b) => (b.id === 14 ? { ...b, display: "plain" as const } : b.id === 15 ? { ...b, display } : b)) }).valence.size;
    expect(drawn("dashed")).toBe(0);
    expect(drawn("plain")).toBe(1);
    // (a hydrogen handed from one oxygen to another, and one with two whole bonds)
    const shared = (display: "dashed" | "plain"): Model => ({ atoms: [atom(1, 0, 0, "H"), atom(2, -1.5, 0, "O"), atom(3, 1.5, 0, "O")], bonds: [{ ...bond(4, 1, 2), display }, { ...bond(5, 1, 3), display }] });
    expect(marksOf(shared("dashed")).valence.size).toBe(0);
    expect(marksOf(shared("plain")).valence.size).toBe(1);
    // (a dashed bond elsewhere on an atom overloaded by its whole bonds takes no mark from it)
    const five: Model = { atoms: [atom(9, 0, 0), ...[1, 2, 3, 4, 5].map((id) => atom(id, id, 2, "F")), atom(6, 0, -2, "F")], bonds: [...[1, 2, 3, 4, 5].map((id) => bond(10 + id, 9, id)), half(20, 9, 6)] };
    expect([...marksOf(five).valence.keys()]).toEqual([9]);
  });

  it("leaves a halogen bridging metals unmarked - μ-Cl in [Pd(allyl)Cl]2, Al2Cl6 - and marks a real overload", () => {
    // ([Pd(allyl)Cl]2: two Pd bridged by two Cl, each Pd with its allyl drawn by three plain bonds; a chloride lends a pair to the second Pd)
    const dimer: Model = {
      atoms: [atom(1, -1, 0, "Pd"), atom(2, 1, 0, "Pd"), atom(3, 0, 1, "Cl"), atom(4, 0, -1, "Cl"), atom(5, -2, 1), atom(6, -2.5, 0), atom(7, -2, -1), atom(8, 2, 1), atom(9, 2.5, 0), atom(10, 2, -1)],
      bonds: [
        bond(1, 1, 3), bond(2, 1, 4), bond(3, 2, 3), bond(4, 2, 4),
        bond(5, 5, 6, 2), bond(6, 6, 7), bond(7, 1, 5), bond(8, 1, 6), bond(9, 1, 7),
        bond(10, 8, 9, 2), bond(11, 9, 10), bond(12, 2, 8), bond(13, 2, 9), bond(14, 2, 10),
      ],
    };
    expect([...marksOf(dimer).valence]).toEqual([]);
    // (Al2Cl6: each Al of four, two Cl bridging - Al takes the pair a chloride lends, as a metal does)
    const al2cl6: Model = {
      atoms: [atom(1, -1, 0, "Al"), atom(2, 1, 0, "Al"), atom(3, 0, 1, "Cl"), atom(4, 0, -1, "Cl"), atom(5, -2, 1, "Cl"), atom(6, -2, -1, "Cl"), atom(7, 2, 1, "Cl"), atom(8, 2, -1, "Cl")],
      bonds: [bond(1, 1, 3), bond(2, 1, 4), bond(3, 2, 3), bond(4, 2, 4), bond(5, 1, 5), bond(6, 1, 6), bond(7, 2, 7), bond(8, 2, 8)],
    };
    expect([...marksOf(al2cl6).valence]).toEqual([]);
    // (a Cl with two bonds to carbons - CH2Cl2 drawn wrong, Cl between two C - is marked)
    const overload: Model = { atoms: [atom(1, 0, 0), atom(2, 1, 0, "Cl"), atom(3, 2, 0)], bonds: [bond(1, 1, 2), bond(2, 2, 3)] };
    expect([...marksOf(overload).valence]).toEqual([[2, { valence: 2, most: 1 }]]);
  });

  it("leaves the atoms of an adduct unmarked - H3N→BH3 by an arrow, Me3N-BH3 by a plain line - and marks a real overload", () => {
    // (H3N→BH3: the arrow from N to B, the B with its three H stated)
    const adduct = (more: Model["bonds"] = []): Model => ({
      atoms: [atom(1, 0, 0, "N"), { ...atom(2, 1.5, 0, "B"), hCount: 3 }, atom(3, 3, 0)],
      bonds: [{ ...bond(1, 1, 2), dative: true }, ...more],
    });
    expect([...marksOf(adduct()).valence]).toEqual([]);
    // (a B with four bonds besides the arrow - BH3 bonded to a carbon as well - is marked)
    expect([...marksOf(adduct([bond(2, 2, 3)])).valence]).toEqual([[2, { valence: 4, most: 3 }]]);
    // (Me3N-BH3 drawn with a plain line: the N's pair is the bond, neither the N of four nor the B of four marked)
    const plain: Model = {
      atoms: [atom(1, 0, 0, "N"), { ...atom(2, 1.5, 0, "B"), hCount: 3 }, atom(3, -1, 1), atom(4, -1, -1), atom(5, 0, 1.5)],
      bonds: [bond(1, 1, 2), bond(2, 1, 3), bond(3, 1, 4), bond(4, 1, 5)],
    };
    expect([...marksOf(plain).valence]).toEqual([]);
  });

  it("marks a nitro group drawn with an N of five and no charges, and not one written as the label NO2", () => {
    // (CH3-N(=O)=O: an N takes three bonds, four as N+ - the maintainer's ruling of 2026-12-03: drawn so, it is wrong; NO2 as a label is
    //  the group written out with its charges, N+ and O-)
    const drawnOut: Model = { atoms: [atom(1, 0, 0), atom(2, 1.5, 0, "N"), atom(3, 2.25, 1.3, "O"), atom(4, 2.25, -1.3, "O")], bonds: [bond(1, 1, 2), bond(2, 2, 3, 2), bond(3, 2, 4, 2)] };
    expect([...marksOf(drawnOut).valence]).toEqual([[2, { valence: 5, most: 3 }]]);
    const label: Model = { atoms: [atom(1, 0, 0), atom(2, 1.5, 0, "NO2")], bonds: [bond(1, 1, 2)] };
    expect(marksOf(label).valence.size).toBe(0);
  });

  it("marks an O an arrow is drawn into, bonded on besides: Me3N→O-CH3, where Me3N→O is right", () => {
    const oxide = (more: Model["bonds"] = [], atoms: Model["atoms"] = []): Model => ({
      atoms: [atom(1, 0, 0, "N"), atom(2, 1.5, 0, "O"), atom(3, -1, 1), atom(4, -1, -1), atom(5, 0, 1.5), ...atoms],
      bonds: [{ ...bond(1, 1, 2), dative: true }, bond(2, 1, 3), bond(3, 1, 4), bond(4, 1, 5), ...more],
    });
    expect([...marksOf(oxide()).valence]).toEqual([]);
    expect([...marksOf(oxide([bond(5, 2, 6)], [atom(6, 3, 0)])).valence]).toEqual([[2, { valence: 3, most: 2 }]]);
  });
});

describe("a label's valence mark", () => {
  // a made-up label on a made-up neighbour: what was checked is the group's atom in the label's place
  const labelled = (el: string, order: 1 | 2 | 3, extra: Partial<Model["atoms"][number]> = {}): Model => ({
    atoms: [atom(1, 0, 0), { ...atom(2, 1.5, 0, el), ...extra }, atom(4, 1.5, 1.5)],
    bonds: [bond(3, 1, 2, order), bond(5, 4, 2)],
  });
  const flagged = (model: Model) => marksOf(model).valence.get(2)!;

  it("names the element of the atom that carries the label's bonds, never the label", () => {
    // NMe2 by its N: a double bond and a single to it give N a valence of 5 where it takes 3 (the two methyls, and the three)
    const nme2 = flagged(labelled("NMe2", 2));
    expect(nme2).toEqual({ valence: 5, most: 3, as: "N" });
    expect(valenceMessage("NMe2", nme2)).toBe("Too many bonds: a valence of 5, where nitrogen takes at most 3.");
    // OMe by its O: a double bond and a single to it, a valence of 4 where O takes 2
    expect(valenceMessage("OMe", flagged(labelled("OMe", 2)))).toBe("Too many bonds: a valence of 4, where oxygen takes at most 2.");
  });

  it("names a group held under an element's symbol by its carbon, not as that element", () => {
    const pr = labelled("Pr", 3, { abbrev: placedAbbreviation("Pr", { x: -1.5, y: 0 }, 1.5)! });
    expect(valenceMessage("Pr", flagged(pr))).toBe("Too many bonds: a valence of 5, where carbon takes at most 4.");
  });

  it("leaves an element's own mark as it was", () => {
    expect(flagged(labelled("N", 3))).toEqual({ valence: 4, most: 3 });
  });
});

describe("valenceMessage", () => {
  it("says what is wrong in words", () => {
    expect(valenceMessage("C", { valence: 5, most: 4 })).toBe(
      "Too many bonds: a valence of 5, where carbon takes at most 4.",
    );
    expect(valenceMessage("Fe", { valence: 9 })).toBe(
      "Too many bonds: a valence of 9 is more than iron takes.",
    );
  });
});

describe("where marks go", () => {
  it("leaves an atom by the widest gap between its bonds first", () => {
    // the middle of a zigzag: bonds down-left and down-right, so up
    const [up, down] = waysOut(butene, 11);
    expect(up.x).toBeCloseTo(0, 6);
    expect(up.y).toBeCloseTo(1, 6);
    expect(down.y).toBeCloseTo(-1, 6);
    // the end of a chain: straight back from its one bond
    const [back] = waysOut(butene, 10);
    expect(back.x).toBeCloseTo(-Math.cos(Math.PI / 6), 2);
    // an atom on its own: below it, then round the compass
    const lone = waysOut({ atoms: [atom(1, 0, 0)], bonds: [] }, 1);
    expect(lone).toHaveLength(12);
    expect(lone[0].x).toBeCloseTo(0, 9);
    expect(lone[0].y).toBeCloseTo(-1, 9);
  });

  it("puts a mark where it covers no bond, label or other mark", () => {
    const from = { x: 0, y: 0 };
    const half = { x: 0.4, y: 0.2 };
    const common = { from, start: () => 0.1, half, step: 0.3 };
    // nothing in the way: the first way out, as close as it goes
    const up = placeMark({
      ...common,
      dirs: [{ x: 0, y: 1 }, { x: 0, y: -1 }],
      obstacles: new MarkObstacles([], []),
    });
    expect(up.minY).toBeCloseTo(0.1, 9);
    // a bond across the way up: down instead
    const down = placeMark({
      ...common,
      dirs: [{ x: 0, y: 1 }, { x: 0, y: -1 }],
      obstacles: new MarkObstacles([[{ x: -2, y: 0.4 }, { x: 2, y: 0.4 }]], [{ minX: -1, maxX: 1, minY: -1.5, maxY: -1.2 }]),
    });
    expect(down.maxY).toBeCloseTo(-0.1, 9);
  });

  it("counts what is in a mark's way as checking every bond, label and mark would", () => {
    // a page of bonds and boxes, some huge, some far out, some not numbers
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const pt = () => ({ x: rnd() * 40 - 20, y: rnd() * 40 - 20 });
    const box = (w = 2): Rect => {
      const c = pt();
      return { minX: c.x - rnd() * w, maxX: c.x + rnd() * w, minY: c.y - rnd() * w, maxY: c.y + rnd() * w };
    };
    const segments: [{ x: number; y: number }, { x: number; y: number }][] = [];
    for (let i = 0; i < 400; i++) {
      const p = pt();
      segments.push([p, { x: p.x + rnd() * 3 - 1.5, y: p.y + rnd() * 3 - 1.5 }]);
    }
    // (records drawn on top of one another: the same bonds again)
    for (let i = 0; i < 300; i++) segments.push(segments[i % 40]);
    segments.push([{ x: -500, y: -3 }, { x: 500, y: 4 }]); // across the page
    segments.push([{ x: NaN, y: 0 }, { x: 1, y: 1 }]);
    segments.push([{ x: 0, y: 0 }, { x: Infinity, y: 2 }]);
    const rects: Rect[] = Array.from({ length: 60 }, () => box());
    rects.push({ minX: -1e9, maxX: 1e9, minY: -1, maxY: 1 });
    const obstacles = new MarkObstacles(segments, rects, 1.5);
    const all = [...rects];
    for (let k = 0; k < 500; k++) {
      const r = k % 50 === 0 ? { minX: -Infinity, maxX: 0, minY: 0, maxY: 1 } : box(k % 7 === 0 ? 30 : 1.5);
      const expected =
        segments.filter((s) => segmentHitsRect(s, r)).length +
        all.filter((o) => r.minX < o.maxX && o.minX < r.maxX && r.minY < o.maxY && o.minY < r.maxY).length;
      expect(obstacles.count(r), `box ${k}`).toBe(expected);
      // (and the marks placed as they go, some in the same place again)
      if (k % 3 === 0) {
        obstacles.add(r);
        all.push(r);
      }
      if (k % 5 === 0) {
        const again = all[(k * 7) % all.length];
        obstacles.add({ ...again });
        all.push(again);
      }
    }
  });

  it("finds the same ways out with one index of the structure for every mark", () => {
    const index = markIndex(butene);
    for (const a of butene.atoms) {
      expect(waysOut(butene, a.id, index)).toEqual(waysOut(butene, a.id));
      expect(stereoWaysOut(butene, a.id, index)).toEqual(stereoWaysOut(butene, a.id));
    }
    for (const b of butene.bonds) expect(bondSide(butene, b.id, index)).toEqual(bondSide(butene, b.id));
  });

  it("knows when a line passes through a box", () => {
    const box = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    expect(segmentHitsRect([{ x: -1, y: 0.5 }, { x: 2, y: 0.5 }], box)).toBe(true);
    expect(segmentHitsRect([{ x: 0.5, y: 0.5 }, { x: 5, y: 5 }], box)).toBe(true);
    expect(segmentHitsRect([{ x: -1, y: 2 }, { x: 2, y: 2 }], box)).toBe(false);
  });

  it("puts a double bond's mark on the side with fewer of its neighbours", () => {
    // trans: one neighbour either side - above, then
    const s = bondSide(butene, 21)!;
    expect(s.at.x).toBeCloseTo(1.95, 9);
    expect(s.at.y).toBeCloseTo(0.375, 9);
    expect(s.out.y).toBeGreaterThan(0);
    // cis, both neighbours below: above
    const cis: Model = {
      atoms: [atom(1, -0.75, -1.3), atom(2, 0, 0), atom(3, 1.5, 0), atom(4, 2.25, -1.3)],
      bonds: [bond(5, 1, 2), bond(6, 2, 3, 2), bond(7, 3, 4)],
    };
    expect(bondSide(cis, 6)!.out.y).toBe(1);
    // both above: below
    const flipped: Model = {
      ...cis,
      atoms: cis.atoms.map((a) => ({ ...a, y: -a.y })),
    };
    expect(bondSide(flipped, 6)!.out.y).toBe(-1);
  });

  it("finds where a line from an atom leaves its label", () => {
    const box = { left: 0.2, right: 1, top: 0.5, bottom: 0.5 };
    expect(exitDistance(box, { x: 1, y: 0 })).toBe(1);
    expect(exitDistance(box, { x: -1, y: 0 })).toBe(0.2);
    expect(exitDistance(box, { x: 0, y: -1 })).toBe(0.5);
  });
});

describe("R and S as the canvas writes them", () => {
  // butan-2-ol: its stereocentre, two chain bonds below it and the OH wedged up
  const butanol: Model = {
    atoms: [atom(1, 0, 0), atom(2, -1.3, -0.75), atom(3, 1.3, -0.75), atom(4, 0, 1.5, "O")],
    bonds: [bond(10, 1, 2), bond(11, 1, 3), { ...bond(12, 1, 4), stereo: "up" as const }],
  };

  it("stands opposite a wedge first, as IUPAC's recommendations for diagrams put it", () => {
    const [first] = stereoWaysOut(butanol, 1);
    expect(first.x).toBeCloseTo(0, 9);
    expect(first.y).toBeCloseTo(-1, 9);
    // then the ways out between its bonds, as any mark's
    expect(stereoWaysOut(butanol, 1).slice(1)).toEqual(waysOut(butanol, 1));
  });

  it("goes the ways out between its bonds when it has no wedge", () => {
    expect(stereoWaysOut(butene, 11)).toEqual(waysOut(butene, 11));
  });

  it("is as wide as its letters and its parentheses", () => {
    expect(stereoTextEms("R", true)).toBeGreaterThan(stereoTextEms("R", false));
    expect(stereoTextEms("r", false)).toBeLessThan(stereoTextEms("R", false));
    expect(stereoTextEms("Ra", false)).toBeGreaterThan(stereoTextEms("R", false));
  });
});

describe("R and S, E and Z shown", () => {
  // (three centres and a double bond, all worked out; centres 1 and 2 and the bond asked for when they were)
  const marks: ChemMarks = {
    valence: new Map(),
    centres: new Map([[1, "R"], [2, "S"], [3, "R"]]),
    doubleBonds: new Map([[10, "E"]]),
  };
  const model = (shown: number[], bondShown: boolean): Model => ({
    atoms: [1, 2, 3, 4].map((id) => ({ ...atom(id, id, 0), ...(shown.includes(id) ? { stereoShown: true as const } : {}) })),
    bonds: [{ ...bond(10, 3, 4, 2), ...(bondShown ? { stereoShown: true as const } : {}) }],
  });
  const then = stereoAskedOf(model([1, 2], true));

  it("shows those asked for now that were asked for as the marks were worked out", () => {
    const s = shownMarks(marks, model([1, 2], true), then, () => false);
    expect([...s.centres.keys()]).toEqual([1, 2]);
    expect([...s.doubleBonds.keys()]).toEqual([10]);
  });

  it("keeps one asked for since a change to the structure back until marks worked out after it come", () => {
    const s = shownMarks(marks, model([1, 2, 3], true), then, () => false);
    expect([...s.centres.keys()]).toEqual([1, 2]);
    // (worked out again, with 3 asked for: all three)
    const again = shownMarks(marks, model([1, 2, 3], true), stereoAskedOf(model([1, 2, 3], true)), () => false);
    expect([...again.centres.keys()]).toEqual([1, 2, 3]);
  });

  it("shows those asked for since at once, all together, where the marks are for the structure as it is", () => {
    const s = shownMarks(marks, model([1, 2, 3], true), stereoAskedOf(model([], false)), () => true);
    expect([...s.centres.keys()]).toEqual([1, 2, 3]);
    expect([...s.doubleBonds.keys()]).toEqual([10]);
  });

  it("shows nothing from marks worked out for another structure before any was asked for", () => {
    const s = shownMarks(marks, model([1, 2, 3], true), stereoAskedOf(model([], false)), () => false);
    expect(s.centres.size).toBe(0);
    expect(s.doubleBonds.size).toBe(0);
  });

  it("asks whether the marks are for the structure as it is only where something has been asked for since", () => {
    let asked = 0;
    shownMarks(marks, model([1, 2], true), then, () => (asked++, true));
    expect(asked).toBe(0);
  });

  it("takes away at once those no longer asked for, all of them together", () => {
    const s = shownMarks(marks, model([], false), then, () => false);
    expect(s.centres.size).toBe(0);
    expect(s.doubleBonds.size).toBe(0);
  });
});

describe("R and S, E and Z at any zoom", () => {
  it("are as large on the page at every zoom, their letters on the screen in the zoom's ratio, with no least size", () => {
    // labels 14 page px: the letters 14 x 0.6 = 8.4 page px; at a zoom of 1 that is 8.4 screen px, at 0.1 it is 0.84, at 0.05 0.42
    expect(markFontPx(14, 1)).toBeCloseTo(8.4, 9);
    expect(markFontPx(14, 0.1)).toBeCloseTo(0.84, 9);
    expect(markFontPx(14, 0.05)).toBeCloseTo(0.42, 9);
    expect(markFontPx(14, 4)).toBeCloseTo(33.6, 9);
    for (const zoom of [0.05, 0.1, 1, 4]) expect(markFontPx(14, zoom) / zoom).toBeCloseTo(14 * MARK_SCALE, 9);
  });
});

describe("a label with fewer bonds than it takes", () => {
  // (the label is atom 1; each bond's order and what is at its other end)
  const on = (el: string, ways: readonly (readonly [1 | 2, string])[], more: Partial<Model["atoms"][number]> = {}): Model => ({
    atoms: [{ ...atom(1, 0, 0, el), ...more }, ...ways.map(([, to], i) => atom(2 + i, 1.5 * Math.cos(2.1 * i), 1.5 * Math.sin(2.1 * i), to))],
    bonds: ways.map(([order], i) => bond(20 + i, 1, 2 + i, order)),
  });
  const short = (m: Model) => marksOf(m, { short: true }).valence.get(1)?.short ?? null;

  it.each(["CHPh", "CHCN", "CHMe", "CHCO2Me", "SiHMe", "NMe", "NBoc", "NPh", "NTs", "PPh"])("%s takes two bonds: one is marked, and said", (el) => {
    const m = on(el, [[1, "C"]]);
    expect(short(m)).toEqual({ takes: 2, has: 1 });
    expect(valenceMessage(el, marksOf(m, { short: true }).valence.get(1)!)).toBe(`${el} takes two bonds, and has one.`);
    expect(short(on(el, [[1, "C"], [1, "C"]]))).toBeNull();
    expect(short(on(el, [[2, "C"]]))).toBeNull();
  });

  it("no fault of a structure that a file or a conversation stops at: said only where the page's rings are asked for", () => {
    expect(marksOf(on("CHPh", [[1, "C"]])).valence.size).toBe(0);
  });

  it("a radical, an ion, a ligand and a group with one bond are not marked", () => {
    for (const el of ["NHMe", "NHBoc", "CHPh2", "CH2Ph", "CHO", "OMe"]) expect(short(on(el, [[1, "C"]])), el).toBeNull();
    expect(short(on("CHPh", [[1, "C"]], { radical: "doublet" }))).toBeNull();
    for (const charge of [1, -1]) expect(short(on("CHPh", [[1, "C"]], { charge }))).toBeNull();
    for (const metal of ["Pd", "M", "[M]", "[Pd]", "LnPd", "L2Pd", "PdL2", "MLn"]) expect(short(on("CHPh", [[1, metal]])), metal).toBeNull();
    // (a bond to a place of attachment is a bond)
    expect(short(on("CHPh", [[1, "C"], [1, "*"]]))).toBeNull();
  });

  it("a hydrogen bond is not its second bond, nor is a sign for a group a metal", () => {
    const m = on("NMe", [[1, "C"], [1, "O"]]);
    expect(short({ ...m, bonds: m.bonds.map((b, i) => (i ? { ...b, hydrogen: true as const } : b)) })).toEqual({ takes: 2, has: 1 });
    for (const el of ["L", "Ln", "X", "Nu", "PG"]) expect(short(on("CHPh", [[1, el]])), el).toEqual({ takes: 2, has: 1 });
  });
});
