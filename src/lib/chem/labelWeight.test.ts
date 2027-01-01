// A label set bold, for emphasis (docs/EDITOR-2D.md, *Label weight*): bold whole, at the places it had, its bonds stopping short of the
// bold letters - and the same in each picture made of the drawing.
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "./acs";
import { emfRecords, layoutEmf } from "./emf";
import { BOLD_GROWS, createSVG, layoutMolecule, type Atom, type Bond, type LabelWeight, type LayoutOptions } from "./layout2d";
import { layoutOptionsFor, STYLE_PRESETS, styleOf } from "./style";

const presets = STYLE_PRESETS.map((p) => p.id);
const optsOf = (preset: (typeof presets)[number]): LayoutOptions => layoutOptionsFor(styleOf({ preset, changes: {} }), L, { minLinePx: 0 });
const ACS = optsOf("acs1996");
const Z = 200;
type Laid = ReturnType<typeof layoutMolecule>;
/** The runs of the label of atom `i`, its charge and numbers beside it with it. */
const runsOf = (l: Laid, i: number) => l.texts.filter((t) => t.atom === i || t.markOf === i).flatMap((t) => t.runs ?? [{ text: t.text }]) as { text: string; bold?: boolean }[];

describe("a label set bold", () => {
  const amine = (weight?: LabelWeight, more: Partial<Atom> = {}): Atom[] => [{ id: 0, x: 0, y: 0, el: "C" }, { id: 1, x: L, y: 0, el: "N", charge: 1, weight, ...more }];
  const laid = (weight?: LabelWeight, opts = ACS, more: Partial<Atom> = {}) => layoutMolecule(amine(weight, more), [{ a1: 0, a2: 1, order: 1 }], opts, Z);

  it("is bold whole - its symbol, its H and their count, its isotope's number, its charge - at the places it had", () => {
    for (const more of [{}, { isotope: 15 }]) {
      const [plain, bold] = [laid(undefined, ACS, more), laid("bold", ACS, more)];
      const said = runsOf(bold, 1).map((r) => r.text).join("");
      for (const part of ["N", "H", "3", ...("isotope" in more ? ["15"] : [])]) expect(said).toContain(part);
      expect(runsOf(bold, 1).every((r) => r.bold)).toBe(true);
      expect(runsOf(plain, 1).some((r) => r.bold)).toBe(false);
      expect(bold.texts.map((t) => [t.text, t.x, t.y])).toEqual(plain.texts.map((t) => [t.text, t.x, t.y]));
    }
  });

  it("takes a charge set beside it, where its bonds leave no room at its own corner - a quaternary nitrogen's - bold with it", () => {
    const quaternary = (weight?: "bold"): Atom[] => [{ id: 0, x: 0, y: 0, el: "N", charge: 1, weight }, ...[90, 210, 330, 30].map((d, i): Atom => ({ id: i + 1, x: L * Math.cos((d * Math.PI) / 180), y: L * Math.sin((d * Math.PI) / 180), el: "C" }))];
    const l = (weight?: "bold") => layoutMolecule(quaternary(weight), [1, 2, 3, 4].map((a2) => ({ a1: 0, a2, order: 1 })), ACS, Z);
    const beside = (x: Laid) => x.texts.filter((t) => t.markOf === 0).flatMap((t) => t.runs ?? []);
    expect(beside(l()).map((r) => [r.text, !!r.bold])).toEqual([["+", false]]);
    expect(beside(l("bold")).map((r) => [r.text, !!r.bold])).toEqual([["+", true]]);
  });

  it("has its charge's sign and circle as heavy as a bond's line, for 0.8 of it", () => {
    const strokes = (l: Laid) => new Set(l.lines.filter((s) => Math.min(s.x1, s.x2) > 0.9 * L).map((s) => +(s.widthPx / Z / ACS.lineWidthPx).toFixed(4)));
    expect(strokes(laid())).toEqual(new Set([0.8]));
    expect(strokes(laid("bold"))).toEqual(new Set([1]));
    const circle = (l: Laid) => {
      const reach = l.polys.flatMap((p) => p.points).filter((p) => p.x > 0.9 * L);
      return Math.max(...reach.map((p) => p.y)) - Math.min(...reach.map((p) => p.y));
    };
    expect(circle(laid("bold")) - circle(laid())).toBeCloseTo(0.2 * ACS.lineWidthPx, 3);
  });

  it.each(presets)("in %s: its bond stops short of it by as much more as the bold letters stand out, 0.035 of the letter size", (id) => {
    const opts = optsOf(id);
    // (the bond's own line, from the carbon - the strokes of the charge are lines too)
    const end = (l: Laid) => Math.max(...l.lines.filter((s) => Math.min(s.x1, s.x2) < 0.1 * L).flatMap((s) => [s.x1, s.x2]));
    expect(BOLD_GROWS).toBe(0.035);
    expect((end(laid("regular", opts)) - end(laid("bold", opts))) / opts.fontPx).toBeCloseTo(BOLD_GROWS, 6);
  });

  it("keeps a wedge's broad end, a hashed one's last stroke and both lines of a double bond clear of it by as much", () => {
    /** How near to the oxygen the ink of its one bond comes, level. */
    const near = (bond: Partial<Bond>, weight?: "bold") => {
      const atoms: Atom[] = [{ id: 0, x: 0, y: 0, el: "C" }, { id: 1, x: L, y: 0, el: "O", weight }, { id: 2, x: -L / 2, y: 0.8 * L, el: "C" }, { id: 3, x: -L / 2, y: -0.8 * L, el: "C" }];
      const l = layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 1, ...bond }, { a1: 0, a2: 2, order: 1 }, { a1: 0, a2: 3, order: 1 }], ACS, Z);
      const lines = l.lines.filter((s) => Math.max(s.x1, s.x2) > 0.4 * L).map((s) => Math.max(s.x1, s.x2));
      const shapes = l.polys.map((p) => Math.max(...p.points.map((q) => q.x))).filter((x) => x > 0.4 * L);
      return { all: [...lines, ...shapes].sort((a, b) => a - b), last: Math.max(...lines, ...shapes) };
    };
    for (const bond of [{}, { stereo: "up", narrow: 0 }, { order: 2 }, { order: 3 }] as Partial<Bond>[]) {
      expect((near(bond).last - near(bond, "bold").last) / ACS.fontPx).toBeCloseTo(BOLD_GROWS, 2);
    }
    // (each line of the double bond, not the nearer alone)
    const [two, twoBold] = [near({ order: 2 }), near({ order: 2 }, "bold")];
    expect(two.all).toHaveLength(2);
    twoBold.all.forEach((x, i) => expect(x).toBeLessThan(two.all[i]));
    expect(near({ stereo: "down", narrow: 0 }, "bold").last).toBeLessThan(near({ stereo: "down", narrow: 0 }).last);
  });

  it("leaves every other label, and the bonds of those, as they were", () => {
    const atoms = (weight?: "bold"): Atom[] => [{ id: 0, x: 0, y: 0, el: "O", weight }, { id: 1, x: L, y: 0, el: "C" }, { id: 2, x: 2 * L, y: 0, el: "N" }];
    const l = (weight?: "bold") => layoutMolecule(atoms(weight), [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }], ACS, Z);
    expect(runsOf(l("bold"), 0).every((r) => r.bold)).toBe(true);
    expect(runsOf(l("bold"), 2).some((r) => r.bold)).toBe(false);
    const right = (x: Laid) => x.lines.filter((s) => Math.min(s.x1, s.x2) > 0.9 * L).map((s) => [s.x1, s.x2]);
    expect(right(l())).toHaveLength(1);
    expect(right(l("bold"))).toEqual(right(l()));
  });
});

describe("the pictures made of a drawing with a bold label beside a regular one", () => {
  const atoms = (weight?: "bold"): Atom[] => [{ id: 0, x: 0, y: 0, el: "O", weight }, { id: 1, x: L, y: 0, el: "C" }, { id: 2, x: 2 * L, y: 0, el: "N" }];
  const drawn = (weight?: "bold") => layoutMolecule(atoms(weight), [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }], ACS, Z);

  it("as SVG: the one label's letters bold, the other's not", () => {
    const letters = (svg: string) => [...svg.matchAll(/<text\b([^>]*)>(.*?)<\/text>/gs)].map((m) => [m[2].replace(/<[^>]*>/g, ""), /font-weight="(bold|700)"/.test(m[0])] as const);
    const bold = letters(createSVG(drawn("bold"), ACS));
    expect(bold.filter(([t]) => /O/.test(t)).map(([, b]) => b)).toEqual([true]);
    expect(bold.filter(([t]) => /N/.test(t)).map(([, b]) => b)).toEqual([false]);
    expect(letters(createSVG(drawn(), ACS)).some(([, b]) => b)).toBe(false);
  });

  it("as a pasted picture: a bold typeface for it beside the regular one", () => {
    // (a typeface, EMR_EXTCREATEFONTINDIRECTW: its handle, height, width, two angles, its weight)
    const weights = (weight?: "bold") =>
      new Set(
        emfRecords(layoutEmf(drawn(weight), ACS).emf)!
          .filter((r) => r.type === 82)
          .map((r) => new DataView(r.body.buffer, r.body.byteOffset, r.body.byteLength).getInt32(20, true)),
      );
    expect(weights()).toEqual(new Set([400]));
    expect(weights("bold")).toEqual(new Set([400, 700]));
  });
});
