import { describe, expect, it } from "vitest";
import { ACS_1996 } from "../chem/style";
import { pointAt, pushMeasures, pushShape } from "../chem/pushArrow";
import { partAt, pushTargetAt } from "../chem/relationEnds";
import type { Relation } from "../chem/relation";
import { currentForm, RECORD } from "../fileForms";
import { curvesTied } from "./curvesTied";
import { drawingGiven, type NotCarried } from "./drawingGiven";

type Json = Record<string, unknown>;
const L = 1.8;
/** Made up: two atoms bonded, and a third two bonds from the second, on one line - the gap between those two at 3.6. */
const atoms = [
  { id: 1, x: 0, y: 0, el: "C" },
  { id: 2, x: 1.8, y: 0, el: "C" },
  { id: 3, x: 5.4, y: 0, el: "O" },
];
const bonds = [{ id: 11, a: 1, b: 2, order: 1 }];
const drawing = (curvedArrows: unknown, more: Json = {}) => ({ format: RECORD, version: currentForm(RECORD), bondPt: 20, atoms, bonds, curvedArrows, ...more });
const read = (raw: unknown) => {
  const got = drawingGiven(raw);
  if ("problem" in got) throw new Error(JSON.stringify(got));
  return { ...got, relations: (got.record.relations ?? []) as Relation[] };
};
const C = { x: 0, y: 0 };
const O = { x: 5.4, y: 0 };
const BOND = { x: 0.9, y: 0 };
const one = (c: Json) => read(drawing([{ id: 1, from: C, to: O, ...c }]));
const TIED: NotCarried = { what: "curved arrow", count: 1, how: "nearly", as: "an electron-pushing arrow tied to what lies under its ends", on: { relations: [1] } };
const nowhere = (count: number): NotCarried => ({ what: count === 1 ? "curved arrow with an end on no atom or bond" : "curved arrows with an end on no atom or bond", count, how: "left-out" });
const NEITHER: NotCarried = { what: "curved arrow of a kind Meno does not draw", count: 1, how: "left-out" };

describe("a file's curved arrows, tied to the drawing", () => {
  it("one head: an electron-pushing arrow, from an atom or a bond to an atom, a bond or a gap", () => {
    expect(one({ from: BOND })).toMatchObject({ relations: [{ id: 1, kind: "electrons", ends: [{ bond: 11 }, { atom: 3 }] }], curves: [TIED], dropped: { things: {}, details: 0, foreign: 0 } });
    expect(one({ to: { x: 3.6, y: 0.1 } }).relations).toEqual([{ id: 1, kind: "electrons", ends: [{ atom: 1 }, { gap: [2, 3] }] }]);
    expect(one({ from: O, to: BOND, half: true, color: "#ff0000" }).relations).toEqual([{ id: 1, kind: "electrons", ends: [{ atom: 3 }, { bond: 11 }], shape: { half: true }, color: "#ff0000" }]);
    // (its head at its first end: from the other)
    expect(one({ to: BOND, from: O, heads: [true, false] }).relations).toEqual([{ id: 1, kind: "electrons", ends: [{ bond: 11 }, { atom: 3 }] }]);
    // (never kept in the record as the file's)
    expect(one({}).record).not.toHaveProperty("curvedArrows");
  });

  it("two heads: an arrow between two atoms, on the side the file's line passes", () => {
    const link = (more: Json) => one({ heads: [true, true], ...more });
    expect(link({ through: { x: 2.7, y: 2 }, dash: true })).toMatchObject({ relations: [{ id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 3 }], shape: { head: "filled", dash: true, side: 1 } }], curves: [{ what: "curved arrow with two heads", count: 1, how: "nearly", as: "an arrow between the atoms under its ends", on: { relations: [1] } }] });
    expect(link({ through: { x: 2.7, y: -2 } }).relations[0].shape).toEqual({ head: "filled", side: -1 });
    // (half heads, which it has not: said)
    expect(link({ half: true }).curves).toMatchObject([{ what: "curved arrow with two half heads", as: "an arrow between the atoms under its ends, its heads whole" }]);
    expect(link({ to: BOND })).toMatchObject({ relations: [], curves: [NEITHER] });
    expect(link({ to: { x: 3.6, y: 0 } })).toMatchObject({ relations: [], curves: [nowhere(1)] });
  });

  it("dashes an electron-pushing arrow has not are said, not passed over", () => {
    expect(one({ dash: true })).toMatchObject({ relations: [{ kind: "electrons" }], curves: [{ what: "dashed curved arrow", how: "nearly", as: "an electron-pushing arrow, not dashed, tied to what lies under its ends" }] });
    expect(one({ dash: true }).relations[0]).not.toHaveProperty("shape");
  });

  it("an end on nothing, or both on one atom: left out, and counted", () => {
    const off = (by: number) => ({ id: 1, from: C, to: { x: 5.4 + by * L, y: 0 } });
    expect(read(drawing([off(0.34)])).relations).toHaveLength(1);
    expect(read(drawing([off(0.36), { ...off(3), id: 2 }]))).toMatchObject({ relations: [], curves: [nowhere(2)] });
    // (a tail in a gap: where a bond forms, no electrons leave from)
    expect(one({ from: { x: 3.6, y: 0 } })).toMatchObject({ relations: [], curves: [nowhere(1)] });
    expect(one({ to: { x: 0.2, y: 0.2 } })).toMatchObject({ relations: [], curves: [NEITHER] });
    expect(one({ to: { x: 0.2, y: 0.2 } }).record).not.toHaveProperty("relations");
  });

  it("bends through the point the file's line passes", () => {
    const p = { x: 2, y: 1.5 };
    const { bend } = one({ through: p }).relations[0].shape!;
    // (its control point 2p less half its two ends: (1.3, 3), of a line 5.4 long)
    expect(bend!.along).toBeCloseTo(1.3 / 5.4, 10);
    expect(bend!.out).toBeCloseTo(3 / 5.4, 10);
    const end = (at: typeof C) => ({ atom: at, clear: () => 0.2 });
    const shape = pushShape(end(C), end(O), bend, { segments: [], boxes: [], atoms: [] }, pushMeasures(ACS_1996, L))!;
    const off = Math.min(...Array.from({ length: 2001 }, (_, i) => pointAt(shape, i / 2000)).map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
    expect(off).toBeLessThan(0.01);
    // (one past what a bend may be: as Meno bends it)
    expect(one({ through: { x: 0, y: 400 } }).relations[0]).not.toHaveProperty("shape");
  });

  it("goes with the relations the reader gives, their numbers and the bonds' own", () => {
    const got = read({ ...drawing([{ id: 7, from: BOND, to: O }]), bonds: [{ ...bonds[0], id: 1 }], relations: [{ id: 4, kind: "electrons", ends: [{ bond: 1 }, { atom: 3 }] }] });
    const bond = got.bondIds!.get(1);
    expect(got.relations.map((r) => [r.id, r.ends[0]])).toEqual([[4, { bond }], [5, { bond }]]);
    expect(got.curves[0].on).toEqual({ relations: [5] });
  });

  it("each field held to its form: an arrow without its ends or its heads dropped alone, any other field dropped alone", () => {
    const bad = [{ from: undefined }, { to: { x: 1 } }, { from: { x: 5001, y: 0 } }, { id: 0 }, { heads: [false, false] }, { heads: [true] }, { heads: "both" }];
    for (const b of bad) expect(read(drawing([{ id: 1, from: C, to: O, ...b }, { id: 2, from: BOND, to: O }])), JSON.stringify(b)).toMatchObject({ relations: [{ ends: [{ bond: 11 }, { atom: 3 }] }], dropped: { things: { curvedArrows: 1 }, details: 0 } });
    expect(read(drawing([{ id: 1, from: C, to: O }, { id: 1, from: BOND, to: O }])).dropped.things).toEqual({ curvedArrows: 1 });
    for (const b of [{ half: "yes" }, { through: { x: 1 } }, { dash: 2 }, { color: "red" }]) {
      const got = one(b);
      expect([got.relations, got.dropped.details], JSON.stringify(b)).toEqual([[{ id: 1, kind: "electrons", ends: [{ atom: 1 }, { atom: 3 }] }], 1]);
    }
    expect(one({ heads: null, half: false, through: null }).dropped).toEqual({ things: {}, details: 0, foreign: 0 });
    const many = Array.from({ length: 10_001 }, (_, i) => ({ id: i + 1, from: C, to: O }));
    expect(drawingGiven(drawing(many))).toEqual({ problem: "large", most: "10,000 things of a kind" });
  });

  it("ties each end as a pointer there would, wherever it is", () => {
    // (a bond far longer than the rest, and atoms on both sides of nothing)
    const some = [...atoms, { id: 4, x: -30, y: -6 }, { id: 5, x: 30, y: 5 }, { id: 6, x: -3, y: -2.5 }, { id: 7, x: -3.1, y: 1.4 }];
    const joined = [...bonds, { id: 12, a: 4, b: 5 }, { id: 13, a: 6, b: 1 }];
    const kinds = new Set<string>();
    for (let i = -20; i <= 30; i++)
      for (let j = -12; j <= 12; j++) {
        const p = { x: i * 0.35, y: j * 0.35 };
        const to = pushTargetAt(p, { atomId: null, bondId: null }, some, joined, L);
        const from = partAt(p, some, joined, L);
        kinds.add(to ? Object.keys(to)[0] : "none");
        const [head] = curvesTied([{ id: 1, from: { x: 30, y: 5 }, to: p }], some, joined, 1).relations;
        expect(head?.ends[1] ?? null, JSON.stringify(p)).toEqual(to);
        const [tail] = curvesTied([{ id: 1, from: p, to: { x: 30, y: 5 } }], some, joined, 1).relations;
        expect(tail?.ends[0] ?? null, JSON.stringify(p)).toEqual(from);
      }
    expect(kinds).toEqual(new Set(["atom", "bond", "gap", "none"]));
  });
});
