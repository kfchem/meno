import { describe, expect, it } from "vitest";
import { currentForm, RECORD } from "../fileForms";
import { DRAWING_FIELDS, DRAWING_LIMITS, drawingContract, drawingGiven, NAME_MOST, notCarriedGiven, type Fields, type Spec } from "./drawingGiven";

/** The table as the plugins' repository holds a copy of it: written anew with `vitest -u`. */
const CONTRACT = "./testdata/drawingContract.json";

type Json = Record<string, unknown>;
const NOW = currentForm(RECORD);
/** A made-up drawing: a triangle of three atoms, a fourth on the first, a fifth apart. */
const plain = () => ({
  format: "meno-structure",
  version: NOW,
  bondPt: 20,
  atoms: [
    { id: 1, x: 0, y: 0, el: "C" },
    { id: 2, x: 1.8, y: 0, el: "C" },
    { id: 3, x: 0.9, y: 1.56, el: "C" },
    { id: 4, x: -1.8, y: 0, el: "Xx1" },
    { id: 5, x: 9, y: 9, el: "O" },
  ] as Json[],
  bonds: [
    { id: 11, a: 1, b: 2, order: 1 },
    { id: 12, a: 2, b: 3, order: 1 },
    { id: 13, a: 3, b: 1, order: 1 },
    { id: 14, a: 1, b: 4, order: 1 },
  ] as Json[],
});
const read = (raw: unknown) => {
  const got = drawingGiven(raw);
  if ("problem" in got) throw new Error(JSON.stringify(got));
  return got as typeof got & { record: { atoms: Json[]; bonds: Json[] } };
};
const problem = (raw: unknown) => {
  const got = drawingGiven(raw);
  return "problem" in got ? got : null;
};
const NOTHING = { things: {}, details: 0, foreign: 0 };

/** Each field that may be given, one that reads and one that does not, on a thing that needs no other field for it. */
const label = { charge: [-1, 1.5], isotope: [13, 0], radical: ["doublet", "two"], map: [4, 0], hCount: [2, -1], invRet: ["invert", "turn"], exactChange: [true, "yes"], stereoGroup: [{ kind: "and", n: 2 }, { kind: "some" }] } as const;
const FIELDS: Record<string, { on: Json; fields: Record<string, readonly [unknown, unknown, Json?]> }> = {
  atoms: {
    on: { id: 5, x: 9, y: 9, el: "O" },
    fields: {
      ...label,
      rgroups: [[1, 2], [0], { el: "R#" }],
      list: [{ not: false, symbols: ["N", "O"] }, { symbols: ["N"] }, { el: "L" }],
      abbrev: [{ atoms: [{ el: "C", x: 0, y: 0 }, { el: "O", x: 1.8, y: 0, charge: -1 }], bonds: [{ a1: 0, a2: 1, order: 1 }], attach: [0], toward: { x: -1, y: 0 } }, { atoms: [{ el: "C", x: 0, y: 0 }], bonds: [], attach: [1] }],
      labelSide: ["left", "up"],
      color: ["#ff0000", "red"],
      weight: ["bold", "heavy"],
      chargeAt: [{ x: 1, y: 1 }, { x: 1 }],
      stereoAt: [{ x: 1, y: 1 }, { x: 99, y: 0 }],
    },
  },
  bonds: {
    on: { id: 14, a: 1, b: 4, order: 1 },
    fields: {
      query: ["any", "none"],
      hydrogen: [true, 1],
      coordination: [true, 1],
      quadruple: [true, 1, { order: 3 }],
      stereoGroup: [{ kind: "abs" }, {}],
      stereo: ["up", "left", { narrow: 1 }],
      narrow: [1, 2],
      display: ["dashed", "dotted"],
      doubleMode: ["left", "above", { order: 2 }],
      dative: [true, 1],
      endpoints: [[2, 3], [2, 99], { attach: "all" }],
      attach: ["any", "some", { endpoints: [2, 3] }],
      behind: [[12], "12"],
      color: ["#00ff00", "#0f0"],
    },
  },
  captions: {
    on: { id: 1, x: 0, y: 5, text: "made up\nwords" },
    fields: {
      width: [12, 0],
      align: ["left", "middle"],
      size: [9, 1e6],
      font: ["Arial", "<b>"],
      lines: [1.5, 40],
      marks: [[{ from: 0, to: 4, bold: true, script: "sub", color: "#112233", font: "Arial" }, { from: 5, to: 7, italic: true }], "bold"],
      grid: [{ widths: [3, null], aligns: ["left"], head: 0, lines: "all" }, true],
    },
  },
  arrows: {
    on: { id: 1, x: 0, y: 5, angle: 0, length: 6 },
    fields: {
      kind: ["equilibrium", "curly"],
      heads: [2, 3],
      full: [true, 1],
      longer: ["forward", "both"],
      dash: [true, 1],
      weight: ["thick", 2],
      corners: [[{ along: 0.5, across: 1 }], [{ along: 0.5 }]],
      branches: [[{ leaves: 0.5, to: { along: 1, across: 2 }, corners: [{ along: 0.7, across: 2 }] }], {}],
      color: ["#0000ff", "blue"],
    },
  },
  shapes: {
    on: { id: 1, kind: "rect", x0: 0, y0: 0, x1: 4, y1: 2 },
    fields: {
      width: [1, 500],
      dash: [true, 1],
      stroke: ["none", "black"],
      radius: [2, -1],
      fill: ["#ffeeaa", "none"],
      round: [true, 1, { kind: "brackets" }],
      word: ["2+", "a\nb", { kind: "brackets" }],
      around: [[1, 2], [99], { kind: "brackets" }],
    },
  },
  inks: { on: { id: 1, pen: "pen", strokes: [{ points: [0, 0, 0.5, 1, 1, 0.5], pressure: true }] }, fields: { width: [2, 3], color: ["#123456", 1] } },
  relations: {
    on: { id: 1, kind: "electrons", ends: [{ atom: 1 }, { bond: 12 }] },
    fields: { shape: [{ half: true, bend: { along: 0.5, out: 1 }, noPair: true, fromPair: true }, 3], color: ["#abcdef", ""] },
  },
};
/** The drawing with `thing` in its list `name`, in the place of the one of its id. */
const withThing = (name: string, thing: Json): Json => {
  const d = plain() as Json;
  const was = (d[name] as Json[] | undefined) ?? [];
  return { ...d, [name]: was.some((x) => x.id === thing.id) ? was.map((x) => (x.id === thing.id ? thing : x)) : [...was, thing] };
};
const thingOf = (record: Json, name: string, id: unknown) => (record[name] as Json[] | undefined)?.find((x) => x.id === id);

describe("a drawing a reader gives, held to its fields", () => {
  it("is made anew of what was given: nothing dropped where every field reads", () => {
    const d = plain();
    const got = read(d);
    expect(got).toEqual({ record: d, dropped: NOTHING, nearly: [], curves: [], chosen: [], starts: [] });
    expect(got.record.atoms[0]).not.toBe(d.atoms[0]);
  });

  it("has a row here for every field of the table", () => {
    const may = (s: Spec): string[] => (s.is === "by" ? Object.values(s.of).flatMap(may) : Object.keys((s as Fields).may ?? {}));
    for (const [name, spec] of Object.entries(DRAWING_FIELDS)) {
      // (curved arrows and groups, which the record never holds: ./curvesTied.test, ./groupsMarked.test)
      if (spec.is === "rings" || name === "pluses" || name === "curvedArrows" || name === "groups") continue;
      // (an orbital's place: with the orbitals, below)
      // (where words are, by their middle or their start: below)
      // (the hydrogens stated: ./drawingSettled.test - what is kept of them is the atom's valence, where Meno counts otherwise)
      expect(new Set(Object.keys(FIELDS[name].fields)), name).toEqual(new Set(may(spec as Spec).filter((k) => !(name === "relations" && k === "at") && k !== "hydrogens" && !(name === "captions" && ["x", "y", "start"].includes(k)))));
    }
  });

  for (const [name, { on, fields }] of Object.entries(FIELDS))
    for (const [field, [right, wrong, besides]] of Object.entries(fields))
      it(`${name}: ${field} taken where it reads, dropped alone and counted where not`, () => {
        const base = { ...on, ...besides };
        const taken = read(withThing(name, { ...base, [field]: right }));
        expect(thingOf(taken.record, name, on.id)).toEqual({ ...base, [field]: right });
        expect(taken.dropped).toEqual(NOTHING);
        const left = read(withThing(name, { ...base, [field]: wrong }));
        const kept = thingOf(left.record, name, on.id)!;
        expect(kept).toBeDefined();
        expect(kept).not.toHaveProperty(field);
        expect(left.dropped.details).toBeGreaterThan(0);
        expect(left.dropped.things).toEqual({});
        // (not said, given as null: nothing dropped - of a field no other needs)
        if (!besides) expect(read(withThing(name, { ...base, [field]: null })).dropped).toEqual(NOTHING);
      });

  it("drops and counts a field no table lists, on every kind of thing", () => {
    for (const [name, { on }] of Object.entries(FIELDS)) {
      const got = read(withThing(name, { ...on, flatKept: [1], config: {}, level: 4 }));
      expect(got.dropped.details, name).toBe(3);
      expect(thingOf(got.record, name, on.id), name).toEqual(on);
    }
  });

  it("leaves out and counts a thing that does not read, once, the rest kept", () => {
    const d = {
      ...plain(),
      captions: [{ id: 1, x: 0, y: 0, text: "kept" }, { id: 2, x: 0, text: "no place", color: 1 }, { id: 1, x: 0, y: 0, text: "an id again" }, { id: 3, x: 0, y: 0, text: " " }, null],
      arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 0 }],
      pluses: [{ id: 1, x: 0, y: 0 }, { id: 2, x: "0", y: 0 }],
      shapes: [{ id: 1, kind: "star", x0: 0, y0: 0, x1: 1, y1: 1 }, { id: 2, kind: "rect", x0: 1, y0: 0, x1: 0, y1: 1 }, { id: 3, kind: "line", x0: 1, y0: 1, x1: 1, y1: 1 }],
      inks: [{ id: 1, pen: "pen", strokes: [{ points: [0, 0] }] }],
      relations: [{ id: 1, kind: "electrons", ends: [{ atom: 1 }, { atom: 1 }] }, { id: 2, kind: "link", ends: [{ atom: 1 }, { bond: 11 }] }, { id: 3, kind: "orbital", ends: [{ atom: 1 }], shape: { form: "pi" } }, { id: 4, kind: "link", ends: [{ atom: 1 }, { atom: 99 }] }],
    };
    const got = read(d);
    expect(got.dropped).toEqual({ things: { captions: 4, arrows: 1, pluses: 1, shapes: 3, inks: 1, relations: 4 }, details: 0, foreign: 0 });
    expect(got.record.captions).toEqual([d.captions[0]]);
    expect(got.record.pluses).toEqual([d.pluses[0]]);
    for (const name of ["arrows", "shapes", "inks", "relations"]) expect(got.record).not.toHaveProperty(name);
  });

  it("takes arrows between atoms, orbitals on an atom, a bond and free, and rings' circles and fills", () => {
    const d = {
      ...plain(),
      relations: [
        { id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 4, h: true }], shape: { heads: [true, false], head: "filled", dash: true, side: -1 } },
        { id: 2, kind: "orbital", ends: [{ atom: 1 }], shape: { form: "p", way: 90, size: 1.5, swapped: true, other: "#ff0000" } },
        { id: 3, kind: "orbital", ends: [{ bond: 11 }], shape: { form: "sigma" } },
        { id: 4, kind: "orbital", ends: [], at: { x: 3, y: 3 }, shape: { form: "s" } },
        { id: 5, kind: "electrons", ends: [{ atom: 5 }, { gap: [1, 5] }] },
      ],
      aromaticRings: { "1-2-3": true },
      ringFills: { "1-2-3": "#ffeeaa" },
    };
    expect(read(d)).toEqual({ record: d, dropped: NOTHING, nearly: [], curves: [], chosen: [], starts: [] });
    const wrong = read({ ...plain(), aromaticRings: { "3-2-1": true, "1-2-4": true, "1-2-99": true, "1-2": true }, ringFills: { "1-2-3": "yellow" } });
    expect(wrong.record).not.toHaveProperty("aromaticRings");
    expect(wrong.record).not.toHaveProperty("ringFills");
    expect(wrong.dropped.details).toBe(5);
  });

  it("numbers its bonds on from its atoms where a number is both's, what names a bond with them", () => {
    const d = plain();
    const same = { ...d, bonds: d.bonds.map((b, i) => ({ ...b, id: i + 1, ...(i === 3 ? { behind: [1, 2] } : {}) })), relations: [{ id: 1, kind: "electrons", ends: [{ bond: 2 }, { atom: 2 }] }] };
    const got = read(same);
    expect(got.record.bonds.map((b) => b.id)).toEqual([6, 7, 8, 9]);
    expect(got.record.bonds[3].behind).toEqual([6, 7]);
    expect(got.record.relations).toEqual([{ id: 1, kind: "electrons", ends: [{ bond: 7 }, { atom: 2 }] }]);
    expect(got.dropped).toEqual(NOTHING);
    expect(problem(withThing("atoms", { id: 1e12, x: 0, y: 4, el: "C" }))).toEqual({ problem: "unread" });
  });

  it("drops a wedge that does not say its narrow end: Meno chooses none", () => {
    for (const wedge of [{ stereo: "up" }, { stereo: "down", narrow: 5 }, { display: "wedge" }]) {
      const got = read(withThing("bonds", { id: 14, a: 1, b: 4, order: 1, ...wedge }));
      expect(thingOf(got.record, "bonds", 14)).toEqual({ id: 14, a: 1, b: 4, order: 1 });
      expect(got.dropped.details).toBe(Object.keys(wedge).length);
    }
    // (what is one order's alone on a bond of another)
    for (const other of [{ order: 2, stereo: "up", narrow: 1 }, { order: 1, stereo: "either" }, { order: 1, doubleMode: "left" }, { order: 2, quadruple: true }]) {
      expect(read(withThing("bonds", { id: 14, a: 1, b: 4, ...other })).dropped.details, JSON.stringify(other)).toBe(1);
    }
  });

  it("drops what goes with another field, where that is not so", () => {
    const list = { not: false, symbols: ["N", "O"] };
    const corners = [{ along: 0.5, across: 1 }];
    const cases: [string, Json, Json][] = [
      ["atoms", { id: 5, x: 9, y: 9, el: "O" }, { list }],
      ["atoms", { id: 5, x: 9, y: 9, el: "O" }, { rgroups: [1] }],
      ["bonds", { id: 14, a: 1, b: 4, order: 1 }, { endpoints: [2, 3] }],
      ["bonds", { id: 14, a: 1, b: 4, order: 1 }, { attach: "any" }],
      ["arrows", { id: 1, x: 0, y: 5, angle: 0, length: 6, heads: 2 }, { branches: [{ leaves: 0.5, to: corners[0] }] }],
    ];
    for (const [name, base, more] of cases) {
      const got = read(withThing(name, { ...base, ...more }));
      expect(thingOf(got.record, name, base.id), JSON.stringify(more)).toEqual(base);
      expect(got.dropped, JSON.stringify(more)).toEqual({ things: {}, details: 1, foreign: 0 });
    }
  });

  it("counts what is dropped inside a field: with the field where it reads, as the one field where it does not", () => {
    const group = { atoms: [{ el: "C", x: 0, y: 0, level: 4 }], bonds: [], attach: [0] };
    const inside = read(withThing("atoms", { id: 5, x: 9, y: 9, el: "Abc", abbrev: group }));
    expect(inside.dropped.details).toBe(1);
    expect((thingOf(inside.record, "atoms", 5)!.abbrev as Json).atoms).toEqual([{ el: "C", x: 0, y: 0 }]);
    const arrow = { id: 1, x: 0, y: 5, angle: 0, length: 6 };
    expect(read(withThing("arrows", { ...arrow, corners: [{ along: 0.5, across: 1, level: 4 }, { along: 1 }] })).dropped.details).toBe(1);
    // (a stroke of points that are not three numbers each, the ink's other kept)
    const ink = read(withThing("inks", { id: 1, pen: "pen", strokes: [{ points: [0, 0, 0.5] }, { points: [0, 0, 0.5, 1] }] }));
    expect([thingOf(ink.record, "inks", 1)!.strokes, ink.dropped.details]).toEqual([[{ points: [0, 0, 0.5] }], 1]);
  });

  it("drops marks past the text or over one another, and a table of too many cells", () => {
    const of = (more: Json) => read({ ...plain(), captions: [{ id: 1, x: 0, y: 0, text: "abcdef", ...more }] });
    const got = of({ marks: [{ from: 0, to: 3, bold: true }, { from: 2, to: 5, italic: true }, { from: 4, to: 9, bold: true }, { from: 3, to: 4 }] });
    expect((got.record.captions as Json[])[0].marks).toEqual([{ from: 0, to: 3, bold: true }]);
    expect(got.dropped.details).toBe(3);
    const cells = of({ text: `a${"\t".repeat(200)}${"\n".repeat(200)}`, grid: {} });
    expect((cells.record.captions as Json[])[0]).not.toHaveProperty("grid");
    expect(cells.dropped.details).toBe(1);
  });

  it("takes words by their middle or by where they start: one of the two", () => {
    const of = (place: Json) => read({ ...plain(), captions: [{ id: 7, text: "made up", ...place }] });
    const start = of({ start: { x: 3, y: 4 } });
    expect(start.record.captions).toEqual([{ id: 7, x: 3, y: 4, text: "made up" }]);
    expect(start.starts).toEqual([7]);
    expect(start.dropped).toEqual(NOTHING);
    // (both: the middle, the start dropped; half a middle beside a start: that dropped; no place, or none that reads: left out)
    const both = of({ x: 1, y: 2, start: { x: 3, y: 4 } });
    expect([both.record.captions, both.starts, both.dropped.details]).toEqual([[{ id: 7, x: 1, y: 2, text: "made up" }], [], 1]);
    const half = of({ x: 1, start: { x: 3, y: 4 } });
    expect([half.record.captions, half.starts, half.dropped.details]).toEqual([[{ id: 7, x: 3, y: 4, text: "made up" }], [7], 1]);
    for (const none of [{}, { x: 1 }, { start: { x: 3 } }]) expect(of(none)).toMatchObject({ starts: [], dropped: { things: { captions: 1 }, details: 0 } });
  });

  it("takes nothing a drawing does not hold, and counts it", () => {
    const got = read({ ...plain(), molecules3d: [{}, {}], flow: { sets: [] }, slides: [{}], pdfs: [], sheets: [{}], cycles: [{}], structureMaps: [{}], valuesToRead: true });
    expect(got.dropped).toEqual({ things: {}, details: 0, foreign: 8 });
    // (its pictures are read apart, with their bytes: ./picturesGiven)
    const pictured = read({ ...plain(), pictures: [{}] });
    expect([pictured.dropped, "pictures" in pictured.record]).toEqual([NOTHING, false]);
    expect(Object.keys(got.record).sort()).toEqual(["atoms", "bondPt", "bonds", "format", "version"]);
    // (and of words and arrows, what is Meno's own to say)
    const tied = read({ ...plain(), arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 4, atomMap: {} }], captions: [{ id: 1, x: 0, y: 0, text: "1", paper: {}, from: {}, number: true }] });
    expect(tied.dropped.details).toBe(4);
  });

  it("drops the labels' size alone where it does not read", () => {
    expect(read({ ...plain(), labelPt: 12 }).record.labelPt).toBe(12);
    const got = read({ ...plain(), labelPt: -1 });
    expect(got.record).not.toHaveProperty("labelPt");
    expect(got.dropped.details).toBe(1);
  });
});

describe("a drawing refused whole", () => {
  it("where it is not the record, or of a form this Meno does not write", () => {
    for (const raw of [null, 3, "x", [], {}, { ...plain(), format: "meno-workspace" }, { ...plain(), version: NOW + 1 }, { ...plain(), version: "1" }, { ...plain(), version: undefined }, { ...plain(), version: 0 }]) expect(problem(raw), JSON.stringify(raw)?.slice(0, 60)).toEqual({ problem: "unread" });
    // (one of an earlier form is taken, saying so still: the record's converters bring it on)
    expect(read({ ...plain(), version: 1 }).record.version).toBe(1);
  });

  it("where it does not say how long its bond is printed", () => {
    for (const bondPt of [undefined, null, 0, -4, "20", NaN, Infinity, 1e-300, 1e300]) expect(problem({ ...plain(), bondPt }), String(bondPt)).toEqual({ problem: "unread" });
  });

  it("where an atom or a bond does not read", () => {
    const atom = (more: Json) => withThing("atoms", { id: 5, x: 9, y: 9, el: "O", ...more });
    const bond = (more: Json) => withThing("bonds", { id: 14, a: 1, b: 4, order: 1, ...more });
    const none = plain();
    for (const raw of [
      ...[{ x: NaN }, { x: Infinity }, { y: "9" }, { x: 1e9 }, { el: "" }, { el: 8 }, { el: "a".repeat(201) }, { el: "a\nb" }, { el: "a\u0000" }].map(atom),
      ...[{ a: 99 }, { a: 4 }, { a: 2, b: 3 }, { b: "4" }, { order: 5 }, { order: 1.5 }].map(bond),
      { ...none, atoms: [...none.atoms, { id: 1, x: 3, y: 3, el: "C" }] },
      { ...none, atoms: [...none.atoms, { id: 1.5, x: 3, y: 3, el: "C" }] },
      { ...none, atoms: [...none.atoms, null] },
      { ...none, bonds: [...none.bonds, { id: 11, a: 4, b: 5, order: 1 }] },
      { ...none, bonds: {} },
      { ...none, atoms: undefined },
    ])
      expect(problem(raw)).toEqual({ problem: "unread" });
  });
});

describe("an answer made to do harm", () => {
  const row = (n: number, from = 1) => Array.from({ length: n }, (_, i) => ({ id: from + i, x: (i % 100) * 1.8, y: Math.floor(i / 100) * 1.8, el: "C" }));

  it("is refused past each limit, saying which", () => {
    const words = (n: number) => ({ id: 1, x: 0, y: 0, text: "a".repeat(n) });
    const d = plain();
    const cases: [Json, string][] = [
      [{ ...d, atoms: Array.from({ length: DRAWING_LIMITS.atoms + 1 }, () => 0) }, "20,000 atoms"],
      [{ ...d, atoms: row(50).map((a) => ({ ...a, abbrev: { atoms: Array.from({ length: 500 }, () => ({ el: "C", x: 0, y: 0 })), bonds: [], attach: [0] } })), bonds: [] }, "20,000 atoms"],
      [{ ...d, atoms: row(3001).map((a) => ({ ...a, el: "Abc" })), bonds: [] }, "3,000 labels of more than two letters"],
      [{ ...d, atoms: row(1001).map((a) => ({ ...a, el: "a".repeat(200) })), bonds: [] }, "200,000 letters of words"],
      [{ ...d, bonds: Array.from({ length: DRAWING_LIMITS.bonds + 1 }, () => 0) }, "40,000 bonds"],
      [{ ...d, pluses: Array.from({ length: DRAWING_LIMITS.things + 1 }, () => 0) }, "10,000 things of a kind"],
      [{ ...d, captions: [words(150_000), { ...words(150_000), id: 2 }] }, "200,000 letters of words"],
      [{ ...d, rubbish: "a".repeat(DRAWING_LIMITS.letters) }, "16 MB"],
      [{ ...d, atoms: row(40), bonds: row(39).map((_, i) => ({ id: i + 1, a: 1, b: i + 2, order: 1 })) }, "24 bonds at an atom"],
      [{ ...d, arrows: Array.from({ length: 60 }, (_, i) => ({ id: i + 1, x: 0, y: 0, angle: 0, length: 10_000, dash: true })) }, "500,000 units of lines"],
      [{ ...d, inks: [{ id: 1, pen: "pen", strokes: [{ points: new Array(300_000).fill(0) }, { points: new Array(300_003 - 3).fill(0) }, { points: [0, 0, 0] }] }] }, "200,000 points of handwriting"],
    ];
    for (const [raw, most] of cases) expect(problem(raw), most).toEqual({ problem: "large", most });
  });

  it("is refused where its atoms are joined in more rings than a drawing's: what is worked out from rings stays short", () => {
    const atoms = row(300);
    const bonds: Json[] = [];
    for (let i = 0; i < 300; i++) for (let k = 1; k <= 6; k++) bonds.push({ id: bonds.length + 1, a: i + 1, b: ((i + k * k) % 300) + 1, order: 1 });
    expect(problem({ ...plain(), atoms, bonds })).toEqual({ problem: "large", most: "two rings for each three atoms" });
  });

  it("is refused where it is nested without end", () => {
    let deep: unknown = 1;
    for (let i = 0; i < 200_000; i++) deep = [deep];
    expect(problem({ ...plain(), deep })).toEqual({ problem: "large", most: "16 MB" });
  });

  it("cannot reach past its own fields by their names", () => {
    const raw = JSON.parse(JSON.stringify(plain()).replace('"el":"O"', '"el":"O","__proto__":{"charge":4},"constructor":1,"toString":2'));
    const got = read(raw);
    expect(got.dropped.details).toBe(3);
    expect((got.record.atoms[4] as { charge?: number }).charge).toBeUndefined();
    expect(read(withThing("shapes", { id: 1, kind: "constructor", x0: 0, y0: 0, x1: 1, y1: 1 })).dropped.things).toEqual({ shapes: 1 });
  });
});

describe("what a reader says it did not carry", () => {
  it("is read as names and counts, each on one line and cut to length", () => {
    expect(notCarriedGiven([{ what: "spectra", count: 2, how: "left-out" }, { what: "half arrows", count: 1, how: "nearly", as: "plain arrows", on: { arrows: [1] } }, { what: " a\n\u202Eb\u0000 c ", count: 1, how: "damaged", as: "x" }])).toEqual({
      list: [{ what: "spectra", count: 2, how: "left-out" }, { what: "half arrows", count: 1, how: "nearly", as: "plain arrows", on: { arrows: [1] } }, { what: "a b c", count: 1, how: "damaged" }],
      more: 0,
    });
    expect(notCarriedGiven([{ what: "\u{1F9EA}".repeat(500), count: 1, how: "left-out" }]).list[0].what).toBe("\u{1F9EA}".repeat(NAME_MOST));
  });

  it("reads which things an entry drawn nearly is of, by the ids the record has them by, and lets go of what names none", () => {
    const on = (v: unknown, how = "nearly", renamed?: Parameters<typeof notCarriedGiven>[1]) => notCarriedGiven([{ what: "a", count: 1, how, on: v }], renamed).list[0].on;
    expect(on({ atoms: [1, 1, "2", null, 3], bonds: [1, 7], captions: [], pluses: [1], shapes: 4 })).toEqual({ atoms: [1, 3], bonds: [1, 7] });
    expect(on({ atoms: [1], bonds: [1, 7] }, "nearly", { bondIds: new Map([[1, 11]]) })).toEqual({ atoms: [1], bonds: [11] });
    // (brackets taken away for Meno's own: said of the atoms they were round)
    expect(on({ atoms: [1], shapes: [5, 6] }, "nearly", { bracketsOf: new Map([[5, [1, 2]]]) })).toEqual({ atoms: [1, 2], shapes: [6] });
    expect(on({ shapes: [5] }, "nearly", { bracketsOf: new Map([[5, [1, 2]]]) })).toEqual({ atoms: [1, 2] });
    for (const none of [undefined, null, [], "all", {}, { atoms: ["1"] }]) expect(on(none)).toBeUndefined();
    for (const how of ["left-out", "damaged"]) expect(on({ atoms: [1] }, how)).toBeUndefined();
  });

  it("counts what does not read, and what is past the first 200", () => {
    expect(notCarriedGiven([null, { what: "", count: 1, how: "left-out" }, { what: "a", count: 0, how: "left-out" }, { what: "a", count: 1, how: "lost" }])).toEqual({ list: [], more: 4 });
    const many = notCarriedGiven(Array.from({ length: 1000 }, (_, i) => ({ what: `thing ${i}`, count: 1, how: "left-out" })));
    expect([many.list.length, many.more]).toEqual([200, 800]);
    for (const none of [undefined, null, "all", {}]) expect(notCarriedGiven(none)).toEqual({ list: [], more: 0 });
  });
});

it("the table of fields is the one kept as data for the plugins' own tests", async () => {
  await expect(`${JSON.stringify(drawingContract(), null, 1)}\n`).toMatchFileSnapshot(CONTRACT);
});
