// A bond's line in a width of its own and a label bold, for emphasis (docs/EDITOR-2D.md, *Weight*): what is typed is drawn in every style,
// what a width does to every kind of bond and to where bonds meet, and the same in each picture made of the drawing.
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "./acs";
import { emfRecords, layoutEmf } from "./emf";
import { bondReach, bondShare, bondKind, buildAllPrimitives, createSVG, joinsAtAtoms, layoutMolecule, type Atom, type Bond, type LayoutOptions } from "./layout2d";
import { magnifiedOptions } from "./layoutStructures";
import { layoutOptionsFor, STYLE_PRESETS, styleOf } from "./style";
import { BOND_WIDTH_PT, boldWidth, isLineShare, lineShare, shareTyped, widthSaid } from "./weight";
import { readFigure } from "../figure/read";

const presets = STYLE_PRESETS.map((p) => p.id);
const optsOf = (preset: (typeof presets)[number], over: Partial<LayoutOptions> = {}): LayoutOptions => ({ ...layoutOptionsFor(styleOf({ preset, changes: {} }), L, { minLinePx: 0 }), ...over });
const ACS = optsOf("acs1996");
const Z = 200;
/** A bond thinner than the style's line, and one twice as wide. */
const [THIN, THICK] = [0.6, 2];
/** The style's line in points, and a width typed in them as it is kept. */
const linePt = (opts: LayoutOptions) => opts.lineWidthPx / opts.pointPx!;
const typed = (pt: number, opts = ACS) => shareTyped(pt, linePt(opts)) ?? undefined;

const rad = (d: number) => (d * Math.PI) / 180;
/** The atoms of a chain of `n` bonds, up and down, from the origin. */
const chain = (n: number, el: (i: number) => string = () => "C"): Atom[] => Array.from({ length: n + 1 }, (_, i) => ({ id: i, x: i * L * Math.cos(rad(30)), y: i % 2 ? L / 2 : 0, el: el(i) }));
/** A six-membered ring's corners about the origin. */
const ring = (): Atom[] => [90, 30, -30, -90, -150, 150].map((d, id) => ({ id, x: L * Math.cos(rad(d)), y: L * Math.sin(rad(d)), el: "C" }));
const ringBonds = (more: (i: number) => Partial<Bond> = () => ({})): Bond[] => ring().map((_, i) => ({ a1: i, a2: (i + 1) % 6, order: 1, ...more(i) }));
/** Two carbons joined by `bond`, laid level in `opts`. */
const two = (bond: Partial<Bond>, opts = ACS) =>
  layoutMolecule([{ id: 0, x: 0, y: 0, el: "C" }, { id: 1, x: L, y: 0, el: "C" }], [{ a1: 0, a2: 1, order: 1, ...bond }], opts, Z);
/** How far across the bond, level, its shapes reach. */
const across = (l: ReturnType<typeof two>, near: (x: number) => boolean = () => true) => {
  const ys = l.polys.flatMap((p) => p.points).filter((p) => near(p.x)).map((p) => p.y);
  return Math.max(...ys) - Math.min(...ys);
};

describe("how wide a bond is drawn", () => {
  const drawnPt = (bond: Partial<Bond>, opts: LayoutOptions) => two(bond, opts).lines[0].widthPx / Z / opts.pointPx!;

  it.each(presets)("in %s: as many points as are typed, however far past the style's line or its bold bond", (id) => {
    const opts = optsOf(id);
    for (const pt of [0.1, 0.3, 0.85, 1.2, 2, 3.333, 8]) expect(drawnPt({ weight: typed(pt, opts) }, opts)).toBeCloseTo(pt, 5);
    expect(drawnPt({}, opts)).toBeCloseTo(linePt(opts), 6);
  });

  it("is said again as it was typed, in every style - and is none of its own where it is the style's", () => {
    for (const id of presets) {
      const pt = linePt(optsOf(id));
      for (let n = 100; n <= 8000; n += 7) expect(widthSaid(shareTyped(n / 1000, pt) ?? undefined, pt)).toBe(n / 1000);
      expect(shareTyped(widthSaid(1, pt), pt)).toBeNull();
    }
  });

  it("is kept within what a bond can be given in a style of a thicker or thinner line than it was typed in - and a file holds no other", () => {
    const wide = typed(8)!;
    const heavy = { ...ACS, lineWidthPx: ACS.lineWidthPx * 2 };
    expect(lineShare(heavy, wide) * linePt(heavy)).toBeCloseTo(BOND_WIDTH_PT.most, 6);
    const light = { ...ACS, lineWidthPx: ACS.lineWidthPx / 2 };
    expect(lineShare(light, typed(0.1)!) * linePt(light)).toBeCloseTo(BOND_WIDTH_PT.least, 6);
    for (const id of presets) for (const pt of [0.1, 8]) expect(isLineShare(typed(pt, optsOf(id)))).toBe(true);
    for (const odd of [0, -1, NaN, Infinity, 1e6, 1e-6, "2", "thick", null, undefined, true]) expect(isLineShare(odd)).toBe(false);
  });

  it("grows with the page's zoom and with a structure shown larger, as every line does", () => {
    const at = (opts: LayoutOptions, zoom: number, weight?: number) =>
      layoutMolecule(chain(1), [{ a1: 0, a2: 1, order: 1, weight }], opts, zoom).lines[0].widthPx;
    for (const weight of [THIN, THICK, typed(8)]) {
      const share = at(ACS, Z, weight) / at(ACS, Z);
      expect(at(ACS, 4 * Z, weight) / at(ACS, Z, weight)).toBeCloseTo(at(ACS, 4 * Z) / at(ACS, Z), 6);
      const larger = magnifiedOptions(ACS, 2);
      expect(at(larger, Z, weight) / at(larger, Z)).toBeCloseTo(share, 6);
    }
  });

  it("a plain bond as wide as a bold one is drawn as one is", () => {
    const opts = optsOf("acs1996");
    const bold = two({ display: "bold" }, opts);
    expect(drawnPt({ weight: typed(2) }, opts)).toBeCloseTo((across(bold) / L) * 14.4, 5);
    expect(bondKind({ a1: 0, a2: 1, order: 1, weight: typed(2) })).toBe("lines");
  });
});

describe("what a weight does to each kind of bond", () => {
  it("every line of a double and a triple bond, a wave and a dashed line are as wide as it says", () => {
    const kinds: Partial<Bond>[] = [{ order: 2, doubleMode: "right" }, { order: 2, doubleMode: "center" }, { order: 3 }, { stereo: "wavy" }, { display: "dashed" }, { dative: true }];
    for (const kind of kinds) {
      const [plain, thin, thick] = [undefined, THIN, 1.5].map((weight) => two({ ...kind, weight }).lines.map((l) => l.widthPx));
      expect(plain.length).toBeGreaterThan(0);
      expect(new Set(thin.map((w) => (w / plain[0]).toFixed(4)))).toEqual(new Set(["0.6000"]));
      expect(new Set(thick.map((w) => (w / plain[0]).toFixed(4)))).toEqual(new Set(["1.5000"]));
    }
  });

  it.each(presets)("the lines of a double and a triple bond in %s stay where they are while there is room, then part as they widen: half the style's clear space at the least", (id) => {
    const opts = optsOf(id);
    for (const kind of [{ order: 2, doubleMode: "right" }, { order: 2, doubleMode: "center" }, { order: 3 }] as Partial<Bond>[]) {
      const lay = (weight?: number) => {
        const lines = two({ ...kind, weight }, opts).lines.map((l) => ({ y: l.y1, half: l.widthPx / Z / 2 })).sort((a, b) => a.y - b.y);
        return { apart: lines[1].y - lines[0].y, clear: lines[1].y - lines[1].half - lines[0].y - lines[0].half };
      };
      const plain = lay();
      expect(lay(1.2).apart).toBeCloseTo(plain.apart, 9);
      expect(lay(THIN).apart).toBeCloseTo(plain.apart, 9);
      for (const pt of [1.5, 2, 3, 5, 8]) expect(lay(typed(pt, opts)).clear).toBeGreaterThan(plain.clear / 2 - 1e-9);
      expect(lay(typed(8, opts)).clear).toBeCloseTo(plain.clear / 2, 6);
    }
  });

  it.each(presets)("the kinds that could no longer be read wider stop where they can be in %s: a wave's turns, dashes and dots clear of each other, a head past its shaft", (id) => {
    const opts = optsOf(id);
    const share = (kind: Partial<Bond>) => bondShare(opts, { a1: 0, a2: 1, order: 1, weight: typed(8, opts), ...kind }) * opts.lineWidthPx;
    expect(share({ stereo: "wavy" })).toBeCloseTo(Math.max(opts.lineWidthPx, opts.wavyPeriodPx / 4), 9);
    expect(share({ stereo: "up", narrow: 0 })).toBeCloseTo(opts.wedgeWidthPx / 2, 9);
    for (const kind of [{ display: "dashed" }, { hydrogen: true }, { dative: true }, { order: 2, display: "bold" }] as Partial<Bond>[]) expect(share(kind)).toBeCloseTo(boldWidth(opts), 9);
    // (the dots of a bond as long as the style's, and the dashes: three at least, half as much between two as they are wide)
    const widest = typed(8, opts);
    const dots = two({ hydrogen: true, weight: widest }, opts).polys.map((p) => p.points.map((q) => q.x)).map((xs) => [Math.min(...xs), Math.max(...xs)]).sort((a, b) => a[0] - b[0]);
    expect(dots.length).toBeGreaterThan(2);
    for (let i = 1; i < dots.length; i++) expect(dots[i][0] - dots[i - 1][1]).toBeGreaterThan(0.4 * (dots[i][1] - dots[i][0]));
    const head = two({ dative: true, weight: widest }, opts);
    expect(Math.max(...head.polys.flatMap((p) => p.points).map((p) => p.y))).toBeGreaterThan(1.3 * (head.lines[0].widthPx / Z / 2));
  });

  it("a dashed line's dashes stay apart and longer than wide, round-ended or not", () => {
    for (const id of ["acs1996", "meno"] as const) {
      const dashes = two({ display: "dashed", weight: THICK }, optsOf(id)).lines.map((l) => [Math.min(l.x1, l.x2), Math.max(l.x1, l.x2), l.widthPx / Z]).sort((a, b) => a[0] - b[0]);
      expect(dashes.length).toBeGreaterThan(2);
      const round = id === "meno" ? 1 : 0;
      for (const [i, [from, to, w]] of dashes.entries()) {
        expect(to - from + round * w).toBeGreaterThan(w);
        if (i) expect(from - dashes[i - 1][1] - round * w).toBeGreaterThan(0.5 * (w / 2));
      }
    }
  });

  it("a thick dashed line in ACS 1996: dashes of 2.1 pt for 1.5 and gaps the wider by the line's 0.6 pt before they are fitted - four on a bond for six", () => {
    const dashed = (length: number, weight?: number) => {
      const atoms: Atom[] = [{ id: 0, x: 0, y: 0, el: "C" }, { id: 1, x: length * L, y: 0, el: "C" }];
      const at = layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 1, display: "dashed", weight }], ACS, Z).lines.map((l) => [Math.min(l.x1, l.x2), Math.max(l.x1, l.x2)].map((x) => (x / L) * 14.4)).sort((a, b) => a[0] - b[0]);
      return { n: at.length, dash: at[1][1] - at[1][0], gap: at[1][0] - at[0][1] };
    };
    const [plain, thick] = [dashed(1), dashed(1, THICK)];
    expect([plain.n, thick.n]).toEqual([6, 4]);
    expect(plain.dash).toBeCloseTo(1.5, 6);
    expect(thick.dash).toBeCloseTo(2.1, 6);
    // (a line of three bonds, the fitting shared by more of them: 1 pt and 1.6 pt, a little stretched)
    const [longPlain, longThick] = [dashed(3), dashed(3, THICK)];
    expect(longPlain.gap).toBeGreaterThan(1);
    expect(longPlain.gap).toBeLessThan(1.15);
    expect(longThick.gap).toBeGreaterThan(1.6);
    expect(longThick.gap).toBeLessThan(1.75);
  });

  it("a thick dative bond's head stands out past its shaft as far as a regular one's, and is as slender", () => {
    const head = (weight?: number) => {
      const l = two({ dative: true, weight });
      const points = l.polys.flatMap((p) => p.points);
      const xs = points.map((p) => p.x);
      return { half: Math.max(...points.map((p) => p.y)), length: Math.max(...xs) - Math.min(...xs), line: l.lines[0].widthPx / Z / 2 };
    };
    const [plain, thick, thin] = [head(), head(THICK), head(THIN)];
    expect(thick.half - thick.line).toBeCloseTo(plain.half - plain.line, 6);
    expect(thick.length / thick.half).toBeCloseTo(plain.length / plain.half, 6);
    expect(thin.half).toBeCloseTo(plain.half, 6);
  });

  it("a bold bond is drawn as it is whatever its weight; of a double bond with one, the line beside it alone follows", () => {
    const bold = two({ display: "bold" });
    for (const weight of [THIN, THICK]) expect(two({ display: "bold", weight }).polys).toEqual(bold.polys);
    // (nor what meets it, or lies about it)
    for (const id of presets) {
      const inChain = (weight?: number) => layoutMolecule(chain(3), [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1, display: "bold", weight }, { a1: 2, a2: 3, order: 1 }], optsOf(id), Z);
      for (const weight of [THIN, THICK]) expect(inChain(weight)).toEqual(inChain());
    }
    for (const weight of [THIN, THICK]) expect(bondShare(ACS, { a1: 0, a2: 1, order: 1, display: "bold", weight })).toBe(1);
    const double = (weight?: number) => two({ order: 2, display: "bold", doubleMode: "right", weight });
    expect(across(double(THICK))).toBeCloseTo(across(double()), 6);
    expect(double(THICK).lines[0].widthPx / double().lines[0].widthPx).toBeCloseTo(2, 6);
  });

  it.each(presets)("a wedge's wide end is as wide as it was in %s, its narrow end as its line - at least twice as wide at one as at the other, however wide it is typed", (id) => {
    const opts = optsOf(id, { joinStyle: "sharp" });
    const ends = (weight?: number) => {
      const l = two({ stereo: "up", narrow: 0, weight }, opts);
      return [across(l, (x) => x < 0.2 * L), across(l, (x) => x > 0.8 * L)];
    };
    const [narrow, wide] = ends();
    for (const weight of [THIN, THICK, typed(8, opts)!]) {
      const [n, w] = ends(weight);
      expect(w).toBeCloseTo(wide, 6);
      expect(w / n).toBeGreaterThanOrEqual(2 - 1e-9);
      expect(weight === THIN ? narrow - n : n - narrow).toBeGreaterThan(-1e-9);
    }
  });

  it("a wedge's wide end has its corners rounded as they were, whatever its weight", () => {
    // (how far to a side its far edge runs straight: less the more its corners are rounded)
    const flat = (weight?: number) => {
      const points = two({ stereo: "up", narrow: 0, weight }, optsOf("meno")).polys.flatMap((p) => p.points);
      const far = Math.max(...points.map((p) => p.x));
      return Math.max(...points.filter((p) => far - p.x < 1e-9).map((p) => p.y));
    };
    for (const weight of [THIN, THICK]) expect(flat(weight) / flat()).toBeCloseTo(1, 2);
  });

  it.each(presets)("the strokes of a hashed bond and a hashed wedge in %s leave as much clear between two as they take, at the least", (id) => {
    const opts = optsOf(id);
    for (const kind of [{ display: "hashed" }, { stereo: "down", narrow: 0 }] as Partial<Bond>[]) {
      const bond = { a1: 0, a2: 1, order: 1, weight: THICK, ...kind } as Bond;
      const share = bondShare(opts, bond);
      expect(share).toBeGreaterThan(1);
      expect(bondShare(opts, { ...bond, weight: typed(8, opts) })).toBeGreaterThanOrEqual(share);
      expect(share * opts.lineWidthPx).toBeLessThanOrEqual(opts.hashSpacingPx / 2 + 1e-9);
      expect(bondShare(opts, { ...bond, weight: THIN })).toBeCloseTo(0.6, 6);
    }
  });

  it("a bond's reach to either side, which a crossing's gap and a label's room go by, is its line's", () => {
    const reach = (weight?: number) => bondReach({ a1: 0, a2: 1, order: 1, weight }, ACS, Z).left1;
    expect(reach(THICK) / reach()).toBeCloseTo(2, 6);
    expect(reach(THIN) / reach()).toBeCloseTo(0.6, 6);
  });
});

describe("where bonds of two weights meet", () => {
  const deg = (bonds: Bond[]) => {
    const m = new Map<number, number>();
    for (const b of bonds) for (const a of [b.a1, b.a2]) m.set(a, (m.get(a) ?? 0) + 1);
    return m;
  };

  it("the round end at an atom is as wide as the widest line there, and no wider at the next", () => {
    const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1, weight: THICK }, { a1: 2, a2: 3, order: 1, weight: THIN }, { a1: 3, a2: 4, order: 1, weight: THIN }];
    const caps = joinsAtAtoms(chain(4), bonds, optsOf("meno"), deg(bonds)).caps;
    expect([0, 1, 2, 3, 4].map((i) => caps.get(i))).toEqual([1, 2, 2, 0.6, 0.6].map((v) => expect.closeTo(v, 6)));
  });

  it("a bold bond is cut along a wide double bond's lines where they lie, parted as they are", () => {
    const opts = optsOf("acs1996", { joinStyle: "sharp" });
    const atoms: Atom[] = [{ id: 0, x: -L, y: 0, el: "C" }, { id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: L * Math.cos(rad(60)), y: L * Math.sin(rad(60)), el: "C" }];
    /** The bold bond's outline: the one that reaches the far atom. */
    const bar = (doubleMode: Bond["doubleMode"], weight: number | undefined, style: LayoutOptions) =>
      buildAllPrimitives(atoms, [{ a1: 0, a2: 1, order: 1, display: "bold" }, { a1: 1, a2: 2, order: 2, doubleMode, weight }], style, Z).polys.find((p) => p.points.some((q) => q.x < -0.99 * L))!.points;
    const line = opts.lineWidthPx * lineShare(opts, typed(3, opts));
    // (as in a style whose every line is that wide, its double bonds' lines as far apart)
    const apart = Math.max(opts.doubleOffsetPx, line + (opts.doubleOffsetPx - opts.lineWidthPx) / 2);
    for (const mode of ["left", "right", "center"] as const) {
      const wide = bar(mode, typed(3, opts), opts);
      const same = bar(mode, undefined, { ...opts, lineWidthPx: line, doubleOffsetPx: apart });
      expect(wide.map((q) => [q.x, q.y])).toEqual(same.map((q) => [expect.closeTo(q.x, 6), expect.closeTo(q.y, 6)]));
      expect(Math.max(...wide.map((q) => q.x))).toBeGreaterThan(Math.max(...bar(mode, undefined, opts).map((q) => q.x)) + 1e-3);
    }
  });

  it("no ink of a corner lies further from its atom than the corner of the heavier line alone would", () => {
    for (const id of ["acs1996", "meno"] as const) {
      const opts = optsOf(id);
      for (const [one, other] of [[THICK, undefined], [THICK, THIN], [undefined, THIN]] as const) {
        const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1, weight: one }, { a1: 1, a2: 2, order: 1, weight: other }];
        const atoms = chain(2);
        const drawn = buildAllPrimitives(atoms, bonds, opts, Z);
        const half = (opts.lineWidthPx * (one ? lineShare(opts, one) : 1)) / 2;
        const far = [...drawn.polys.flatMap((p) => p.points).map((p) => Math.hypot(p.x - atoms[1].x, p.y - atoms[1].y)), ...drawn.fills.filter((f) => Math.hypot(f.c.x - atoms[1].x, f.c.y - atoms[1].y) < 1e-6).map((f) => f.r)];
        expect(far.length).toBeGreaterThan(0);
        expect(Math.max(...far)).toBeLessThanOrEqual((half / Math.sin(rad(60))) * 1.001);
      }
    }
  });

  it("a sharp corner runs out to where its two outlines cross, each as far out as its own line is wide - and is cut off where they cross far away", () => {
    const opts = optsOf("acs1996", { joinStyle: "sharp" });
    const half = opts.lineWidthPx / 2;
    /** How far from the middle atom of two bonds, `off` degrees from straight, the ink of their corner reaches, in half lines. */
    const reach = (off: number, one?: number, other?: number) => {
      const atoms: Atom[] = [{ id: 0, x: -L, y: 0, el: "C" }, { id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: L * Math.cos(rad(off)), y: L * Math.sin(rad(off)), el: "C" }];
      const drawn = buildAllPrimitives(atoms, [{ a1: 0, a2: 1, order: 1, weight: one }, { a1: 1, a2: 2, order: 1, weight: other }], opts, Z);
      return Math.max(...drawn.polys.flatMap((p) => p.points).map((p) => Math.hypot(p.x, p.y))) / half;
    };
    /** Where lines `a` and `b` half widths out from the two bonds cross, from their atom. */
    const crossing = (off: number, a: number, b: number) => Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(rad(off))) / Math.sin(rad(off));
    expect(reach(60)).toBeCloseTo(crossing(60, 1, 1), 6);
    expect(reach(60, THICK, THIN)).toBeCloseTo(crossing(60, 2, 0.6), 6);
    expect(reach(60, undefined, THIN)).toBeCloseTo(crossing(60, 1, 0.6), 6);
    // (two alike run on nearly straight: hardly out; a thick and a regular one cross 5.9 half lines away, along the regular one)
    expect(reach(10, THICK, THICK)).toBeLessThan(2.05);
    expect(crossing(10, 2, 1)).toBeGreaterThan(5.9);
    expect(reach(10, THICK)).toBeLessThanOrEqual(3);
  });

  it("a ring's circle is as heavy as its ring where all its bonds are alike, else regular", () => {
    const opts = { ...ACS, aromaticCircle: { enabled: new Set(["0-1-2-3-4-5"]) } } as LayoutOptions;
    const share = (more: (i: number) => Partial<Bond>) => {
      const [c] = layoutMolecule(ring(), ringBonds((i) => ({ order: i % 2 ? 1 : 2, ...more(i) })), opts, Z).circles;
      return c.share ?? 1;
    };
    expect(share(() => ({}))).toBe(1);
    expect(share(() => ({ weight: THICK }))).toBeCloseTo(2, 6);
    expect(share(() => ({ weight: THIN }))).toBeCloseTo(0.6, 6);
    expect(share((i) => (i < 5 ? { weight: THICK } : {}))).toBe(1);
  });
});

describe("a label set bold", () => {
  const amine = (weight?: "bold"): Atom[] => [{ id: 0, x: 0, y: 0, el: "C" }, { id: 1, x: L, y: 0, el: "N", charge: 1, weight }];
  const laid = (weight?: "bold") => layoutMolecule(amine(weight), [{ a1: 0, a2: 1, order: 1 }], ACS, Z);

  it("is bold whole - its symbol, its H and their count, its charge - at the places it had, and its bond stops a hair shorter of it", () => {
    const [plain, bold] = [laid(), laid("bold")];
    const of = (l: ReturnType<typeof laid>) => l.texts.filter((t) => t.atom === 1 || t.markOf === 1);
    expect(of(plain).length).toBeGreaterThan(0);
    expect(of(bold).map((t) => [t.text, t.x, t.y])).toEqual(of(plain).map((t) => [t.text, t.x, t.y]));
    expect(of(bold).flatMap((t) => t.runs ?? []).every((r) => r.bold)).toBe(true);
    expect(of(bold).every((t) => (t.runs ?? []).length > 0)).toBe(true);
    expect(of(plain).flatMap((t) => t.runs ?? []).some((r) => r.bold)).toBe(false);
    // (the bond's own line, from the carbon - the strokes of the charge are lines too)
    const end = (l: ReturnType<typeof laid>) => Math.max(...l.lines.filter((s) => Math.min(s.x1, s.x2) < 0.1 * L).flatMap((s) => [s.x1, s.x2]));
    expect(end(plain) - end(bold)).toBeGreaterThan(0);
    expect(end(plain) - end(bold)).toBeLessThan(0.05 * L);
    // (its charge drawn as heavy as a bond's line, for 0.8 of it)
    const strokes = (l: ReturnType<typeof laid>) => new Set(l.lines.filter((s) => Math.min(s.x1, s.x2) > 0.9 * L).map((s) => +(s.widthPx / Z / ACS.lineWidthPx).toFixed(4)));
    expect(strokes(plain)).toEqual(new Set([0.8]));
    expect(strokes(bold)).toEqual(new Set([1]));
  });

  it("leaves every other label as it was", () => {
    const atoms: Atom[] = chain(2, (i) => ["O", "C", "N"][i]).map((a, i) => (i === 0 ? { ...a, weight: "bold" } : a));
    const l = layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }], ACS, Z);
    expect(l.texts.filter((t) => t.atom === 0).flatMap((t) => t.runs ?? []).every((r) => r.bold)).toBe(true);
    expect(l.texts.filter((t) => t.atom === 2).flatMap((t) => t.runs ?? []).some((r) => r.bold)).toBe(false);
  });
});

describe("the pictures made of a drawing", () => {
  const atoms: Atom[] = chain(3, (i) => (i === 3 ? "O" : "C")).map((a) => (a.id === 3 ? { ...a, weight: "bold" } : a));
  const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1, weight: THICK }, { a1: 2, a2: 3, order: 1, weight: THIN }];

  it("as SVG: each line as wide as on the page, the label bold", () => {
    const svg = createSVG(layoutMolecule(atoms, bonds, ACS, Z), ACS);
    const widths = [...svg.matchAll(/<line[^>]*stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(widths.map((w) => w / widths[0])).toEqual([1, 2, 0.6].map((v) => expect.closeTo(v, 4)));
    expect(svg).toMatch(/font-weight="(bold|700)"/);
    expect(createSVG(layoutMolecule(atoms.map(({ weight: _w, ...a }) => a), bonds, ACS, Z), ACS)).not.toMatch(/font-weight="(bold|700)"/);
  });

  it("as an Office picture: pens of the three widths, and the label's typeface bold", () => {
    const records = emfRecords(layoutEmf(layoutMolecule(atoms, bonds, ACS, Z), ACS).emf)!;
    const view = (r: (typeof records)[number]) => new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength);
    // (a pen, EMR_EXTCREATEPEN: its handle, four offsets and sizes, its style, its width; a typeface, EMR_EXTCREATEFONTINDIRECTW: its
    //  handle, height, width, two angles, its weight)
    const pens = [...new Set(records.filter((r) => r.type === 95).map((r) => view(r).getUint32(24, true)))].sort((a, b) => a - b);
    expect(pens.map((w) => w / pens[1])).toEqual([0.6, 1, 2].map((v) => expect.closeTo(v, 1)));
    expect(records.filter((r) => r.type === 82).map((r) => view(r).getInt32(20, true))).toContain(700);
    // (a ring's circle in a pen of its ring's weight: the picture of a thick ring has no other)
    const circled = { ...ACS, aromaticCircle: { enabled: new Set(["0-1-2-3-4-5"]) } } as LayoutOptions;
    const ringPens = (weight?: number) => new Set(emfRecords(layoutEmf(layoutMolecule(ring(), ringBonds((i) => ({ order: i % 2 ? 1 : 2, weight })), circled, Z), { ...circled, lineWidthPx: ACS.lineWidthPx * Z }).emf)!.filter((r) => r.type === 95).map((r) => view(r).getUint32(24, true)));
    expect(ringPens()).toEqual(new Set([pens[1]]));
    expect(ringPens(THICK)).toEqual(new Set([pens[2]]));
  });
});

describe("a figure of Meno's own, read back", () => {
  // (two rings on one edge: every bond drawn with the weight `of` gives it - and the last bold, where asked)
  const right = ring().map((a) => ({ ...a, id: a.id + 6, x: a.x + L * Math.sqrt(3) }));
  const atoms = [...ring(), ...right.filter((a) => ![4, 5].includes(a.id - 6))];
  const at = (id: number) => (id === 10 ? 2 : id === 11 ? 1 : atoms.findIndex((a) => a.id === id));
  const drawn: [number, number][] = [...ring().map((_, i) => [i, (i + 1) % 6] as [number, number]), ...right.filter((a) => a.id !== 10).map((a) => [at(a.id), at(a.id === 11 ? 6 : a.id + 1)] as [number, number])];
  const boldRead = (preset: (typeof presets)[number], of: (i: number) => Bond["weight"], bold: boolean) => {
    const bonds: Bond[] = drawn.map(([a1, a2], i) => ({ a1, a2, order: 1, weight: of(i), ...(bold && i === drawn.length - 2 ? { display: "bold" as const } : {}) }));
    const l = layoutMolecule(atoms, bonds, optsOf(preset), Z);
    const k = 14.4 / L;
    const p = (x: number, y: number): [number, number] => [x * k + 100, 100 - y * k];
    const ink = "#000000ff";
    const paths = [
      ...l.polys.map((q) => ({ fill: ink, stroke: null, width: 0, d: [...q.points.map((v, i) => [i ? "L" : "M", ...p(v.x, v.y)]), ["Z"]] })),
      ...l.lines.map((s) => ({ fill: null, stroke: ink, width: (s.widthPx / Z) * k, d: [["M", ...p(s.x1, s.y1)], ["L", ...p(s.x2, s.y2)]] })),
    ] as unknown as Parameters<typeof readFigure>[0]["paths"];
    const read = readFigure({ paths, letters: [], pictures: [] } as unknown as Parameters<typeof readFigure>[0]);
    expect(read.bonds).toHaveLength(drawn.length);
    return read.bonds.filter((b) => b.bold || b.stereo).length;
  };

  it.each(presets)("in %s: a thick bond, one of them or all, is read as a plain bond - and a bold one among regular, thin or some thick ones as bold", (id) => {
    const ways: Record<string, (i: number) => Bond["weight"]> = {
      "all regular": () => undefined,
      "one thick": (i) => (i === 1 ? THICK : undefined),
      "one ring's four thick": (i) => (i < 4 ? THICK : undefined),
      "all thick": () => THICK,
      "all thin but three thick": (i) => (i < 3 ? THICK : THIN),
    };
    for (const [name, of] of Object.entries(ways)) expect([name, boldRead(id, of, false)]).toEqual([name, 0]);
    for (const [name, of] of Object.entries(ways)) if (name !== "all thick") expect([name, boldRead(id, of, true)]).toEqual([name, 1]);
  });
});
