import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "./acs";
import { arrowEnds, arrowPoints, betweenStructures, compoundNumberTyped, compoundsInReadingOrder, drawnArrowPoint, inReadingOrder, plusMeasures, plusOutline, reactionMeant, reactionRoles, reshapedArrow, schemeOutlines, schemePieces, stepNumbered, stepSides, wordsLine } from "./reactionScheme";
import { ACS_1996, bondFraction } from "./style";

const L = NOMINAL_BOND_LENGTH;
const atom = (id: number, x: number, y: number, extra: object = {}) => ({ id, x, y, ...extra });

describe("a plus", () => {
  it("is about as wide as the sign set in the labels' typeface, its bars a bond's line", () => {
    const m = plusMeasures(ACS_1996, L);
    expect(m.size).toBeCloseTo(0.6 * bondFraction(ACS_1996.fontSize, ACS_1996) * L, 9);
    expect(m.thickness).toBeCloseTo(bondFraction(ACS_1996.lineThickness, ACS_1996) * L, 9);
  });

  it("is a cross of twelve corners about its middle", () => {
    const outline = plusOutline({ x: 5, y: 1 }, { size: 2, thickness: 0.2 });
    expect(outline).toHaveLength(12);
    const xs = outline.map((p) => p.x);
    const ys = outline.map((p) => p.y);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([4, 6, 0, 2]);
    // anticlockwise: a positive area
    let area = 0;
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length];
      area += p.x * q.y - q.x * p.y;
    });
    // two bars, less the square they share
    expect(area / 2).toBeCloseTo(2 * (2 * 0.2) - 0.2 * 0.2, 9);
  });

  it("goes into a picture with the arrows, each in its own outline", () => {
    const outlines = schemeOutlines(
      { arrows: [{ x: 0, y: 0, angle: 0, length: 3 }], pluses: [{ x: -3, y: 0 }, { x: 3, y: 0 }] },
      ACS_1996,
      L,
    );
    expect(outlines).toHaveLength(3);
    expect(outlines.slice(1).map((o) => o.length)).toEqual([12, 12]);
    // the arrow's point, at the end it points to
    expect(Math.max(...outlines[0].map((p) => p.x))).toBeCloseTo(1.5, 9);
  });
});

describe("a drawn reaction's roles", () => {
  // the arrow from x = 0 to 3, pointing right
  const arrow = { x: 1.5, y: 0, angle: 0, length: 3 };

  it("are by where each structure is against the arrow: before, past or beside it", () => {
    const model = {
      atoms: [atom(1, -3, 0), atom(2, -2, 0), atom(3, 5, 0), atom(4, 1.5, 1.2), atom(5, 1.5, -1.2)],
      bonds: [{ a: 1, b: 2 }],
    };
    expect(reactionRoles(model, arrow, [], L)).toEqual({
      reactants: [[1, 2]],
      products: [[3]],
      // the one above an arrow pointing right first
      reagents: [[4], [5]],
    });
    expect(arrowEnds(arrow)).toEqual({ from: { x: 0, y: 0 }, to: { x: 3, y: 0 } });
  });

  it("follow the arrow whichever way it points", () => {
    // pointing down: what is above it reacts, what is below is made
    const down = { x: 0, y: 0, angle: -Math.PI / 2, length: 3 };
    const model = { atoms: [atom(1, 0, 4), atom(2, 0, -4), atom(3, 1, 0)], bonds: [] };
    expect(reactionRoles(model, down, [], L)).toEqual({ reactants: [[1]], products: [[2]], reagents: [[3]] });
  });

  it("make two molecules of structures a plus stands between, or a bond and more apart", () => {
    // two close together with a plus between, two far apart without one
    const model = {
      atoms: [atom(1, -6, 0), atom(2, -5.5, 0), atom(3, 4, 0), atom(4, 8, 0)],
      bonds: [],
    };
    const roles = reactionRoles(model, arrow, [{ x: -5.75, y: 0 }], L);
    expect(roles.reactants).toEqual([[1], [2]]);
    expect(roles.products).toEqual([[3], [4]]);
  });

  it("make one molecule of ions drawn close together, with no plus between them", () => {
    const model = {
      atoms: [atom(1, -3, 0, { el: "Na" }), atom(2, -2.2, 0, { el: "Cl" }), atom(3, 5, 0)],
      bonds: [],
    };
    expect(reactionRoles(model, arrow, [], L).reactants).toEqual([[1, 2]]);
  });

  it("keep together a haptic bond's atoms and an Sgroup's", () => {
    // a metal bonded to a star at a ring's middle, the ring's atoms its
    // endpoints but bonded to nothing else here; and two atoms of one group
    const model = {
      atoms: [
        atom(1, -4, 0, { el: "Fe" }),
        atom(2, -4, 1, { el: "*" }),
        atom(3, -4.5, 6),
        atom(4, -3.5, 6),
        atom(5, 8, 0, { sgroups: [{ id: 9 }] }),
        atom(6, 12, 0, { sgroups: [{ id: 9 }] }),
      ],
      bonds: [{ a: 1, b: 2, endpoints: [3, 4] }],
    };
    const roles = reactionRoles(model, arrow, [], L);
    expect(roles.reactants).toEqual([[1, 2, 3, 4]]);
    expect(roles.products).toEqual([[5, 6]]);
  });
});

describe("an arrow drawn out by one end", () => {
  const step = Math.PI / 12;

  it("takes its point to the pointer, its tail staying, the direction in steps", () => {
    // 6 degrees off level: level
    const a = reshapedArrow("head", { x: 0, y: 0 }, { x: 4 * Math.cos(0.1), y: 4 * Math.sin(0.1) }, { step, minLength: 0.5 });
    expect(arrowEnds(a).from).toEqual({ x: 0, y: 0 });
    expect(a.angle).toBeCloseTo(0, 9);
    expect(a.length).toBeCloseTo(4, 9);
    // and freely, with no steps
    const free = reshapedArrow("head", { x: 0, y: 0 }, { x: 4 * Math.cos(0.1), y: 4 * Math.sin(0.1) }, { minLength: 0.5 });
    expect(free.angle).toBeCloseTo(0.1, 9);
  });

  it("snaps to level and plumb on the page whatever slant it lay at before", () => {
    const tail = { x: 1, y: 2 };
    const at = (deg: number) => ({ x: tail.x + 4 * Math.cos((deg * Math.PI) / 180), y: tail.y + 4 * Math.sin((deg * Math.PI) / 180) });
    // (an arrow that lay at 30 degrees: its point dragged 4 off level, 5 off plumb, 3 off a half turn, 5 off plumb the other way)
    expect(reshapedArrow("head", tail, at(4), { step, minLength: 0.5 }).angle).toBeCloseTo(0, 9);
    expect(reshapedArrow("head", tail, at(85), { step, minLength: 0.5 }).angle).toBeCloseTo(Math.PI / 2, 9);
    expect(reshapedArrow("head", tail, at(177), { step, minLength: 0.5 }).angle).toBeCloseTo(Math.PI, 9);
    expect(reshapedArrow("head", tail, at(-95), { step, minLength: 0.5 }).angle).toBeCloseTo(-Math.PI / 2, 9);
  });

  it("takes its tail to the pointer, its point staying where it was", () => {
    // the tail dragged up and to the left of the point at (3, 0): pointing down and right
    const a = reshapedArrow("tail", { x: 3, y: 0 }, { x: 0, y: 3 }, { step, minLength: 0.5 });
    const { from, to } = arrowEnds(a);
    expect(to.x).toBeCloseTo(3, 9);
    expect(to.y).toBeCloseTo(0, 9);
    expect(from.x).toBeCloseTo(0, 9);
    expect(from.y).toBeCloseTo(3, 9);
    expect(a.angle).toBeCloseTo(-Math.PI / 4, 9);
  });

  it("is never shorter than it is allowed to be", () => {
    const a = reshapedArrow("head", { x: 0, y: 0 }, { x: 0.1, y: 0 }, { step, minLength: 0.5 });
    expect(a.length).toBe(0.5);
    expect(arrowEnds(a).to.x).toBeCloseTo(0.5, 9);
  });
});

describe("an arrow that turns", () => {
  const bent = { x: 5, y: 0, angle: 0, length: 10, corners: [{ along: 0.2, across: 3 }] };

  it("runs through its corners, from its tail to its point", () => {
    const pts = arrowPoints(bent);
    expect(pts).toHaveLength(3);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[1].x).toBeCloseTo(2, 9);
    expect(pts[1].y).toBeCloseTo(3, 9);
    expect(pts[2]).toEqual({ x: 10, y: 0 });
  });

  it("has its words over its longest stretch", () => {
    const line = wordsLine(bent);
    expect(line.length).toBeCloseTo(Math.hypot(8, 3), 9);
    expect(line.x).toBeCloseTo(6, 9);
    expect(line.y).toBeCloseTo(1.5, 9);
    expect(line.angle).toBeCloseTo(Math.atan2(-3, 8), 9);
    // (one straight: itself)
    const straight = { x: 1, y: 2, angle: 0.3, length: 4 };
    expect(wordsLine(straight)).toBe(straight);
  });
});

describe("a scheme's arrows in a picture", () => {
  it("go each in their pieces, in their own colour where they have one", () => {
    const pieces = schemePieces({ arrows: [{ x: 0, y: 0, angle: 0, length: 3, color: "#c44848", kind: "equilibrium" }, { x: 0, y: 5, angle: 0, length: 3 }] }, ACS_1996, L);
    expect(pieces.filter((p) => p.color === "#c44848")).toHaveLength(4);
    expect(pieces.filter((p) => !p.color)).toHaveLength(1);
  });
  it("are drawn as on the page: an equilibrium's shorter line, a dipole arrow's bar", () => {
    const across = (points: { x: number; y: number }[]) => [Math.min(...points.map((p) => p.x)), Math.max(...points.map((p) => p.x))];
    const uneven = schemePieces({ arrows: [{ x: 5, y: 0, angle: 0, length: 10, kind: "equilibrium", longer: "forward" }] }, ACS_1996, L).map((p) => p.points);
    // (its second line, back to the tail, and that line's head, the last: from 2 to 8)
    expect(across([...uneven[1], ...uneven[3]])).toEqual([expect.closeTo(2, 9), expect.closeTo(8, 9)]);
    // (a line, a bar and a head)
    expect(schemePieces({ arrows: [{ x: 5, y: 0, angle: 0, length: 10, kind: "dipole" }] }, ACS_1996, L)).toHaveLength(3);
  });
});

describe("whether an arrow means a reaction", () => {
  it("does for a plain, dashed, bent or equilibrium arrow, an equilibrium's own heads too: read as drawn", () => {
    expect(reactionMeant({})).toBe(true);
    expect(reactionMeant({ kind: null, heads: 1 })).toBe(true);
    // (dashed and bent are looks: they are the arrow's form, not its kind or heads)
    expect(reactionMeant({ kind: undefined })).toBe(true);
    expect(reactionMeant({ kind: "equilibrium" })).toBe(true);
    expect(reactionMeant({ kind: "equilibrium", heads: 2 })).toBe(true);
    expect(reactionMeant({ kind: "equilibrium", heads: 0 })).toBe(true);
  });
  it("does not for a line with no head - it says no way the reaction goes - and does where it has one", () => {
    expect(reactionMeant({ heads: 0 })).toEqual({ why: "a line with no head: draw its head to say which way the reaction goes" });
    expect(reactionMeant({ heads: 1 })).toBe(true);
  });
  it("says what it is read for in a retrosynthetic arrow's reason: map it, or export it", () => {
    expect(reactionMeant({ kind: "retrosynthetic" }, "export")).toEqual({ why: "a retrosynthetic arrow: draw the reaction forward to export it" });
    expect(reactionMeant({ kind: "retrosynthetic" }, "map")).toEqual({ why: "a retrosynthetic arrow: draw the reaction forward to map it" });
  });
  it("does not for a crossed-out arrow, a retrosynthetic one, or a two-headed one that is no equilibrium - and says why", () => {
    expect(reactionMeant({ kind: "noReaction" })).toEqual({ why: "a crossed-out arrow: no reaction" });
    expect(reactionMeant({ kind: "retrosynthetic" })).toEqual({ why: "a retrosynthetic arrow: draw the reaction forward to map it" });
    expect(reactionMeant({ heads: 2 })).toEqual({ why: "a two-headed arrow joins resonance forms, not a reaction" });
    expect(reactionMeant({ kind: null, heads: 2 })).toEqual({ why: "a two-headed arrow joins resonance forms, not a reaction" });
    // (a crossed-out or retrosynthetic arrow is said so, two-headed or not)
    expect(reactionMeant({ kind: "noReaction", heads: 2 })).toEqual({ why: "a crossed-out arrow: no reaction" });
    expect(reactionMeant({ kind: "retrosynthetic", heads: 2 })).toEqual({ why: "a retrosynthetic arrow: draw the reaction forward to map it" });
  });
  it("does not for a dipole arrow, whatever heads are said of it - nor stands between structures, as every other kind does", () => {
    for (const heads of [undefined, 0, 1, 2] as const) expect(reactionMeant({ kind: "dipole", heads })).toEqual({ why: "a dipole arrow: no reaction" });
    expect(betweenStructures({ kind: "dipole" })).toBe(false);
    for (const kind of [undefined, null, "equilibrium", "retrosynthetic", "noReaction"] as const) expect(betweenStructures({ kind })).toBe(true);
  });
});

describe("an arrow drawn out from a point", () => {
  const from = { x: 0, y: 0 };
  const deg = (p: { x: number; y: number }) => (Math.atan2(p.y, p.x) * 180) / Math.PI;

  it("takes its direction in steps of 15 degrees, its length as pointed", () => {
    const level = drawnArrowPoint(from, { x: 4, y: 0.2 });
    expect(deg(level)).toBeCloseTo(0, 9);
    expect(Math.hypot(level.x, level.y)).toBeCloseTo(Math.hypot(4, 0.2), 9);
    expect(deg(drawnArrowPoint(from, { x: 0.2, y: 4 }))).toBeCloseTo(90, 9);
    expect(deg(drawnArrowPoint(from, { x: 4, y: 4.3 }))).toBeCloseTo(45, 9);
  });

  it("goes where it is pointed when free", () => {
    expect(drawnArrowPoint(from, { x: 4, y: 0.2 }, true)).toEqual({ x: 4, y: 0.2 });
  });
});

describe("things in reading order", () => {
  it("are in rows top to bottom - a row those within its height of its highest - each row left to right", () => {
    const at = (p: { x: number; y: number }) => p;
    const items = [{ x: 2, y: -3 }, { x: 5, y: 0.2 }, { x: -1, y: -3.1 }, { x: 0, y: 0 }];
    expect(inReadingOrder(items, at, 0.9)).toEqual([{ x: 0, y: 0 }, { x: 5, y: 0.2 }, { x: -1, y: -3.1 }, { x: 2, y: -3 }]);
  });
});

describe("a step's compounds, as numbering reads them", () => {
  // the arrow from x = 0 to 3, pointing right
  const arrow = { x: 1.5, y: 0, angle: 0, length: 3 };
  // A + B -> C, a reagent over the arrow, and a structure a row below
  const model = {
    atoms: [
      atom(1, -2, 0), atom(2, -1, 0),
      atom(3, -6, 0), atom(4, -5, 0),
      atom(5, 1.5, 1.2),
      atom(6, 5, 0), atom(7, 6, 0),
      atom(8, -5.5, -6), atom(9, -4.5, -6),
    ],
    bonds: [{ a: 1, b: 2 }, { a: 3, b: 4 }, { a: 6, b: 7 }, { a: 8, b: 9 }],
  };
  const plus = { x: -3.5, y: 0 };

  it("are the one nearest each end and those a plus joins to it, in reading order; not the reagent, nor another row's", () => {
    // (the plus lies near the line from A to the structure below, but far from that structure)
    expect(stepSides(model, arrow, [plus], L)).toEqual({ reactants: [[3, 4], [1, 2]], products: [[6, 7]] });
  });

  it("are none on a side with nothing within five bonds of its end", () => {
    const far = { atoms: [atom(1, -2, 0), atom(2, 3 + 5 * L + 1, 0)], bonds: [] };
    expect(stepSides(far, arrow, [], L)).toEqual({ reactants: [[1]], products: [] });
  });

  it("follow the arrow whichever way it points: the reactants at its tail", () => {
    const left = { x: 1.5, y: 0, angle: Math.PI, length: 3 };
    const m = { atoms: [atom(1, 5, 0), atom(2, -2, 0)], bonds: [] };
    expect(stepSides(m, left, [], L)).toEqual({ reactants: [[1]], products: [[2]] });
  });
});

describe("a scheme's compounds in the order they are numbered", () => {
  const step = (x: number, y: number, reactants: string[], products: string[]) => ({ at: { x, y }, reactants, products });

  it("go step by step in reading order, each step's reactants before its products, each compound once", () => {
    // (given out of order: read by where the arrows are)
    const steps = [step(6, 0, ["b"], ["c"]), step(1, 0, ["a", "r"], ["b"])];
    expect(compoundsInReadingOrder(steps, 0.9)).toEqual(["a", "r", "b", "c"]);
  });

  it("read a second row after the first, wherever its arrows lie across", () => {
    const steps = [step(6, -6, ["c"], ["d"]), step(1, 0, ["a"], ["b"]), step(6, 0, ["b"], ["c"])];
    expect(compoundsInReadingOrder(steps, 0.9)).toEqual(["a", "b", "c", "d"]);
  });

  it("give a compound drawn twice one number, where it is first met", () => {
    const steps = [step(1, 0, ["a"], ["b"]), step(1, -6, ["a"], ["e"])];
    expect(compoundsInReadingOrder(steps, 0.9)).toEqual(["a", "b", "e"]);
  });
});

describe("whether an arrow's compounds are numbered", () => {
  it("are for a reaction arrow, an equilibrium, a retrosynthetic arrow and a crossed-out one", () => {
    expect([{}, { heads: 1 as const }, { kind: "equilibrium" as const }, { kind: "retrosynthetic" as const }, { kind: "noReaction" as const }].map(stepNumbered)).toEqual([true, true, true, true, true]);
  });

  it("are not for resonance forms' two-headed arrow, a line with no head, nor a dipole arrow", () => {
    expect([{ heads: 2 as const }, { heads: 0 as const }, { kind: "dipole" as const }].map(stepNumbered)).toEqual([false, false, false]);
  });
});

describe("a compound's number as typed", () => {
  it("is a whole number, 1 or more, in digits alone - spaces round it aside; nothing else is one", () => {
    expect(["1", "5", " 12 ", "007"].map(compoundNumberTyped)).toEqual([1, 5, 12, 7]);
    expect(["0", "2.5", "5a", "-3", "+4", "1e3", "", "  "].map(compoundNumberTyped)).toEqual(Array(8).fill(null));
    expect(compoundNumberTyped("99999999999999999999")).toBeNull();
  });
});
