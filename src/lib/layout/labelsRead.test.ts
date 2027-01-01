import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../chem/acs";
import { buildTextLabels, labelHulls, labelSetOf, type Atom, type Bond } from "../chem/layout2d";
import { layoutOptionsFor, STYLE_PRESETS } from "../chem/style";
import { LABEL_CLEARANCE, LANDS_WITHIN, labelsCrossed, labelsLanding, labelsLandingNear, labelsReadingOn, WORDS_APART, type ReadAtom, type ReadBond } from "./labelsRead";

// Where labels land, read from the drawing as the page draws it: each glyph of a label - its symbol, its H, the H's count - on a
// bond or on another label's glyph. Bond length 1; the page's y runs up.

describe("where a drawing's labels land", () => {
  // (an NH2 on a bond in from the left, read to the right: its 2 below the line, about 0.8 to 1 right of the N)
  const amine = (at: number): { atoms: ReadAtom[]; bonds: ReadBond[] } => ({
    atoms: [
      { x: 0, y: 0, el: "N", hs: 2 },
      { x: -1, y: 0, el: "C", hs: 3 },
      { x: at, y: -1.2, el: "C", hs: 3 },
      { x: at, y: -0.3, el: "C", hs: 3 },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 2, b: 3, order: 1 },
    ],
  });

  it("finds an H's count on a bond that passes under it, and nothing where the bond passes clear of it", () => {
    const { atoms, bonds } = amine(0.9);
    expect([...labelsLanding(atoms, bonds)]).toEqual(["0/2-3"]);
    const clear = amine(1.3);
    expect([...labelsLanding(clear.atoms, clear.bonds)]).toEqual([]);
  });

  it("finds a label written into another, and nothing where the two stand apart", () => {
    // (an OH read to the right, an HO read to the left, each at the end of a bond out to the side)
    const facing = (gap: number): ReadAtom[] => [
      { x: 0, y: 0, el: "O", hs: 1 },
      { x: -1, y: 0, el: "C", hs: 3 },
      { x: gap, y: 0, el: "O", hs: 1 },
      { x: gap + 1, y: 0, el: "C", hs: 3 },
    ];
    const bonds: ReadBond[] = [
      { a: 0, b: 1, order: 1 },
      { a: 2, b: 3, order: 1 },
    ];
    expect([...labelsLanding(facing(1.2), bonds)]).toEqual(["0~2"]);
    expect([...labelsLanding(facing(2.5), bonds)]).toEqual([]);
  });

  it("reads a label with an R atom behind it as it is drawn: NR2 on a bond in from the right as R(2)N, its R out where a bond passes", () => {
    // (the N on the atom, the raised 2 to its left and the R from 0.5 to 1 left of it; the letters alone stand so too, R2N, their 2 low)
    const passed = (behind?: ReadAtom["behind"], el = "NR2") => {
      const atoms: ReadAtom[] = [
        { x: 0, y: 0, el, hs: 0, ...(behind ? { behind } : {}) },
        { x: 0.87, y: -0.5, el: "C", hs: 3 },
        { x: -0.9, y: 0.1, el: "C", hs: 3 },
        { x: -0.9, y: 1.1, el: "C", hs: 3 },
      ];
      const bonds: ReadBond[] = [
        { a: 0, b: 1, order: 1 },
        { a: 2, b: 3, order: 1 },
      ];
      return [...labelsLanding(atoms, bonds), ...labelsCrossed(atoms, bonds, (i) => atoms[i], { wedges: [], hydrogens: [] })];
    };
    expect(passed(undefined, "N")).toEqual([]);
    expect(passed()).toEqual(["0/2-3", "0/2-3"]);
    expect(passed({ atoms: [{ x: 0, y: 0, el: "N" }, { x: 1, y: 0, el: "R#", rgroups: [2] }], bonds: [{ a1: 0, a2: 1, order: 1 }], attach: [0] })).toEqual(["0/2-3", "0/2-3"]);
  });

  it("finds a bond run through a label's room - nearer than the page keeps its own bonds - where it does not yet touch a glyph", () => {
    expect(LABEL_CLEARANCE).toBeGreaterThan(LANDS_WITHIN);
    // (the same NH2, laid out: its atoms and bonds as the engine gives them, each atom's place apart)
    const crossed = (at: number) => {
      const { atoms, bonds } = amine(at);
      return labelsCrossed(atoms.map((a) => ({ el: a.el, hs: a.hs })), bonds, (i) => atoms[i], { wedges: [], hydrogens: [] });
    };
    expect([...labelsLanding(amine(1.1).atoms, amine(1.1).bonds)]).toEqual([]);
    expect(crossed(1.1)).toEqual(["0/2-3"]);
    expect(crossed(0.9)).toEqual(["0/2-3"]);
    expect(crossed(1.3)).toEqual([]);
  });

  it("reads only the labels of the atoms asked for, and only on bonds, every atom still drawn as it is", () => {
    const { atoms, bonds } = amine(0.9);
    expect([...labelsLanding(atoms, bonds, String, LANDS_WITHIN, new Set([0]))]).toEqual(["0/2-3"]);
    expect([...labelsLanding(atoms, bonds, String, LANDS_WITHIN, new Set([2, 3]))]).toEqual([]);
    // (two labels written into each other: not read where only some labels are asked for)
    const facing: ReadAtom[] = [
      { x: 0, y: 0, el: "O", hs: 1 },
      { x: -1, y: 0, el: "C", hs: 3 },
      { x: 1.2, y: 0, el: "O", hs: 1 },
      { x: 2.2, y: 0, el: "C", hs: 3 },
    ];
    const apart: ReadBond[] = [
      { a: 0, b: 1, order: 1 },
      { a: 2, b: 3, order: 1 },
    ];
    expect([...labelsLanding(facing, apart)]).toEqual(["0~2"]);
    expect([...labelsLanding(facing, apart, String, LANDS_WITHIN, new Set([0, 2]))]).toEqual([]);
  });

  it("reads a label from the part of the drawing round it as from the whole", () => {
    // (a ring of sixteen drawn round, its double bond 1=2 sided by the whole ring; an OH out of atom 0, and a methyl out of atom 1
    // turned across the OH's H - then clear of it)
    const n = 16;
    const r = 1 / (2 * Math.sin(Math.PI / n));
    const ring: ReadAtom[] = Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((2 * Math.PI * i) / n), y: r * Math.sin((2 * Math.PI * i) / n), el: "C", hs: 2 }));
    const bonds: ReadBond[] = ring.map((_, i) => ({ a: i, b: (i + 1) % n, order: i === 1 ? 2 : 1 }));
    const oh = { x: ring[0].x + 1, y: ring[0].y };
    const atoms: ReadAtom[] = [...ring, { ...oh, el: "O", hs: 1 }, { x: 0, y: 0, el: "C", hs: 3 }];
    bonds.push({ a: 0, b: n, order: 1 }, { a: 1, b: n + 1, order: 1 });
    const of = new Set([n]);
    const read = (dx: number, dy: number, within: number) => {
      atoms[n + 1] = { ...atoms[n + 1], x: oh.x + dx, y: oh.y + dy };
      const near = [...labelsLandingNear(atoms, bonds, of, String, within)].sort();
      expect(near).toEqual([...labelsLanding(atoms, bonds, String, within, of)].sort());
      return near;
    };
    expect(read(0.5, 0.25, LABEL_CLEARANCE)).toEqual([`${n}/1-${n + 1}`]);
    expect(read(1.4, 1.4, LABEL_CLEARANCE)).toEqual([]);
    read(0.5, 0.25, LANDS_WITHIN);
    const { atoms: amine9, bonds: amineBonds } = amine(0.9);
    expect([...labelsLandingNear(amine9, amineBonds, new Set([0]))]).toEqual(["0/2-3"]);
  });

  it("takes no bond of a label's own atom for one it lands on: the drawing trims it to the label", () => {
    expect([...labelsLanding([{ x: 0, y: 0, el: "O", hs: 1 }, { x: 1, y: 0, el: "C", hs: 3 }], [{ a: 0, b: 1, order: 1 }])]).toEqual([]);
  });
});

describe("which labels read as one word", () => {
  const styles = STYLE_PRESETS.map((p) => layoutOptionsFor(p.style, L, { units: "world", minLinePx: 0 }));
  /** A label's letters across, in the style's font size: each from where to where. */
  const letters = (el: string, as: (typeof styles)[number]) =>
    buildTextLabels([{ id: 0, x: 0, y: 0, el } as Atom], as)
      .flatMap((t) => labelHulls(t, as.fontPx, labelSetOf(as)))
      .map((h) => [Math.min(...h.map((p) => p.x)), Math.max(...h.map((p) => p.x))].map((x) => x / as.fontPx))
      .sort((p, q) => p[0] - q[0]);
  /** Whether HCl and HBr do, or a chloride and a bromide with `bonds` between them: the second's first letter `gap` of the font from the first's last, and `up` of it over its line. */
  const beside = (gap: number, up: number, as: (typeof styles)[number], bonds: Bond[] = []) => {
    const x = letters("Cl", as).slice(-1)[0][1] + gap - letters("Br", as)[0][0];
    return labelsReadingOn([{ id: 0, x: 0, y: 0, el: "Cl" }, { id: 1, x: x * as.fontPx, y: up * as.fontPx, el: "Br" }] as Atom[], bonds, as).size > 0;
  };

  it("two on one height, nearer than two letters of a word are and half a letter more", () => {
    for (const as of styles) {
      const [c, l] = letters("Cl", as).slice(-2);
      const word = l[0] - c[1];
      expect(WORDS_APART).toBeGreaterThan(word + 0.15);
      expect(WORDS_APART).toBeLessThan(word + 0.4);
      expect([word, WORDS_APART - 0.02, WORDS_APART + 0.02].map((gap) => beside(gap, 0, as))).toEqual([true, true, false]);
    }
  });
  it("and not where the one stands more than two thirds of a letter over the other's line", () => {
    // (a letter is about 0.7 of its font high)
    for (const as of styles) expect([0.2, 0.4, 0.55, -0.55].map((up) => beside(0.1, up, as))).toEqual([true, true, false, false]);
  });
  it("nor two symbols with their bond between them; but the H under an N, beside the palladium that N is bound to, reads PdH", () => {
    for (const as of styles) {
      expect(beside(0.2, 0, as, [{ a1: 0, a2: 1, order: 1 } as Bond])).toBe(false);
      const at = (d: number, by = 1) => ({ x: by * L * Math.cos((d * Math.PI) / 180), y: by * L * Math.sin((d * Math.PI) / 180) });
      const amide = (reads?: "right"): Atom[] => [{ id: 0, x: 0, y: 0, el: "Pd" }, { id: 1, ...at(40), el: "N", valence: 3, ...(reads ? { reads } : {}) }, { id: 2, ...at(60, 1.9), el: "C" }] as Atom[];
      const bonds = [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }] as Bond[];
      const under = amide().map((a) => (a.id === 1 ? { ...a, labelSide: "below" as const } : a));
      expect([...labelsReadingOn(under, bonds, as)]).toEqual(["0~1"]);
      expect([...labelsReadingOn(amide("right"), bonds, as)]).toEqual([]);
    }
  });
});
