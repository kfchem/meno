import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigureLetter, FigurePath, PathStep } from "./drawn";
import { endingNear } from "./near";
import { arrowsOf, MOST_LINES, readScheme, WRITTEN_AS_WORDS, type SchemeRead } from "./scheme";
import { shapesOf } from "./drawn";
import { arrowMeasures, arrowPieces, type ArrowForm } from "../chem/reactionArrow";
import { MENO } from "../chem/style";
import { measured } from "../../testing/timeouts";
import { stepsOf } from "../../testing/steps";
import aldol from "./fixtures/aldol-rdkitrxn.json";
import dielsAlder from "./fixtures/diels-alder-rdkitrxn.json";
import esterification from "./fixtures/esterification-rdkitrxn.json";
import esterificationAcs from "./fixtures/esterification-rdkitrxnacs.json";
import hydrogenation from "./fixtures/hydrogenation-rdkitrxn.json";
import grignard from "./fixtures/grignard-rdkitrxnacs.json";

// Schemes drawn as a drawing program draws them, in points from the page's
// top left (y down): bonds 14.4 points long, lines 0.6 thick, letters 10
// points tall and about 6 wide - a structure on either side of an arrow.
const L = 14.4;
type P = [number, number];

const stroke = (pts: P[], width = 0.6, extra: Partial<FigurePath> = {}): FigurePath => ({
  fill: null,
  stroke: "#000000ff",
  width,
  d: pts.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]),
  ...extra,
});
const filled = (pts: P[], fill = "#000000ff"): FigurePath => ({
  fill,
  stroke: null,
  width: 0,
  d: [...pts.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]), ["Z"]],
});
/** A head with its point at `tip`, coming along `[ux, uy]`, 6 long and 5 wide - or half of it, on its left (1) or right (-1) as the page has it. */
const head = (tip: P, [ux, uy]: P, side: 0 | 1 | -1 = 0, fill?: string): FigurePath => {
  const back: P = [tip[0] - ux * 6, tip[1] - uy * 6];
  const n: P = [-uy, ux];
  const l: P = [back[0] - n[0] * 2.5, back[1] - n[1] * 2.5];
  const r: P = [back[0] + n[0] * 2.5, back[1] + n[1] * 2.5];
  // (left, as the page has it: cross(u, p - tip) > 0)
  const [left, right] = cross([ux, uy], [l[0] - tip[0], l[1] - tip[1]]) > 0 ? [l, r] : [r, l];
  return filled(side === 0 ? [tip, left, right] : side === 1 ? [tip, left, back] : [tip, back, right], fill);
};
const cross = (u: P, v: P) => u[0] * v[1] - u[1] * v[0];
/** A chain of `n` bonds from `p`, zigzag to the right. */
const chain = ([x, y]: P, n = 3): FigurePath => stroke(Array.from({ length: n + 1 }, (_, i): P => [x + i * L * 0.866, y + (i % 2 ? -L / 2 : 0)]));
/** Letters set from a point, the first's left edge there, its baseline `y`; `_2` a subscript, `^o` raised. */
function word(text: string, [x, y]: P, font = "Helvetica"): FigureLetter[] {
  const out: FigureLetter[] = [];
  let left = x;
  for (let i = 0; i < text.length; i++) {
    let c = text[i];
    let size = 10;
    let base = y;
    if (c === "_" || c === "^") {
      const low = c === "_";
      c = text[++i];
      size = 7;
      base = low ? y + 2 : y - 4;
    }
    if (c === " ") {
      left += 3;
      continue;
    }
    const w = size * 0.6;
    out.push({ c, box: [left, base - size * 0.72, left + w, base], at: [left, base], size, font });
    left += w;
  }
  return out;
}
/** Two structures, a chain on the left and one on the right, with the scheme `paths` and `letters` between them. */
const scheme = (paths: FigurePath[], letters: FigureLetter[] = []): FigureDrawn => ({
  paths: [chain([0, 100]), chain([200, 100]), ...paths],
  letters,
  pictures: [],
});
const read = (f: FigureDrawn): SchemeRead => readScheme(f);
const near = (p: { x: number; y: number }, [x, y]: P, by = 0.8) => Math.hypot(p.x - x, p.y - y) < by;

describe("a reaction scheme's arrows", () => {
  it("reads a line with a filled head as a reaction arrow, from its tail to its point, and leaves the structures as they are", () => {
    const s = read(scheme([stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0])]));
    expect(s.arrows).toHaveLength(1);
    const [a] = s.arrows;
    expect(near(a.tail, [60, 95])).toBe(true);
    expect(near(a.point, [140, 95])).toBe(true);
    expect(a.form).toEqual({});
    expect(a.corners).toEqual([]);
    // (the two chains, four atoms each - the head no wedge, the line no bond)
    expect(s.figure.atoms).toHaveLength(8);
    expect(s.figure.bonds).toHaveLength(6);
  });

  it("reads no arrow where a bond runs into a filled disk - an atom marked, as a scope table marks where its compounds differ", () => {
    // (the left chain's last atom, at (37.4, 92.8), bonded on to one marked by a pale disk 10 across: the bond ending at its middle, or
    //  at its edge - a head as long and as wide as the disk, but round, not narrowing to a point)
    const disk = ([x, y]: P, r: number): FigurePath => filled(Array.from({ length: 32 }, (_, k): P => [x + r * Math.cos((k * Math.PI) / 16), y + r * Math.sin((k * Math.PI) / 16)]), "#e3ecf5ff");
    const atom: P = [37.4 + L * 0.866, 100];
    const toEdge: P = [atom[0] - 5 * 0.866, atom[1] - 5 * 0.5];
    for (const end of [atom, toEdge]) {
      const s = read(scheme([stroke([[37.4, 92.8], end]), disk(atom, 5)]));
      expect(s.arrows).toHaveLength(0);
      // (the bond the structure's: the chains' six and it)
      expect(s.figure.bonds).toHaveLength(7);
    }
  });

  it("reads no arrow where a bond ends by a letter drawn as its outline, round as a C is", () => {
    // (a C 5.6 across, its stroke 0.6, open on the right, by the left chain's last atom's bond's end - as long as a small head, and as
    //  wide for its length, but round)
    const at: P = [37.4 + L * 0.866 + 2.6, 100];
    const arc = (r: number, from: number, to: number): P[] =>
      Array.from({ length: 13 }, (_, k): P => [at[0] + r * Math.cos(from + ((to - from) * k) / 12), at[1] + r * Math.sin(from + ((to - from) * k) / 12)]);
    const c = filled([...arc(2.8, Math.PI / 4, (7 * Math.PI) / 4), ...arc(2.2, (7 * Math.PI) / 4, Math.PI / 4)]);
    const s = read(scheme([stroke([[37.4, 92.8], [at[0] - 2.9, at[1] - 0.6]]), c]));
    expect(s.arrows).toHaveLength(0);
  });

  it("reads a head of every shape that narrows to its point as one: concave, half, outlined, its point rounded, its sides convex", () => {
    // (each 6 long and 5 wide, its point at (140, 95) - a quarter of its length back from the point, under 0.6 as wide as at its widest)
    const side = (x: number, half: (t: number) => number, k = 12): P[] => Array.from({ length: k + 1 }, (_, i): P => [134 + (6 * i) / k, 95 + x * half((6 * i) / k)]);
    const heads: [string, FigurePath][] = [
      // (its back notched, its sides straight: 0.25)
      ["concave", filled([[140, 95], [134, 92.5], [135.5, 95], [134, 97.5]])],
      // (one barb, a harpoon's: 0.25 of its own widest)
      ["half", head([140, 95], [1, 0], 1)],
      // (its outline stroked, not filled)
      ["outlined", stroke([[140, 95], [134, 92.5], [134, 97.5], [140, 95]])],
      // (its point a fillet 1 across - a fifth of its width: about 0.35)
      ["rounded", filled([[139.6, 94.8], [139.9, 94.92], [140, 95], [139.9, 95.08], [139.6, 95.2], [134, 97.5], [134, 92.5]])],
      // (its sides parabolas, the point their vertex: 0.5)
      ["convex", filled([...side(-1, (t) => 2.5 * Math.sqrt(1 - t / 6)), ...side(1, (t) => 2.5 * Math.sqrt(1 - t / 6)).reverse()])],
    ];
    for (const [what, h] of heads) {
      const s = read(scheme([stroke([[60, 95], [134, 95]]), h]));
      expect(s.arrows.length, what).toBe(1);
      expect(near(s.arrows[0].point, [140, 95]), what).toBe(true);
    }
  });

  it("reads heads at both ends as two heads, and an arrow drawn as one outline", () => {
    const two = read(scheme([stroke([[66, 95], [134, 95]]), head([140, 95], [1, 0]), head([60, 95], [-1, 0])]));
    expect(two.arrows[0].form).toEqual({ heads: 2 });
    expect(near(two.arrows[0].tail, [60, 95])).toBe(true);
    // (its line 0.6 wide and its head, all in one filled shape)
    const outline = read(scheme([filled([[60, 94.7], [134, 94.7], [134, 92.5], [140, 95], [134, 97.5], [134, 95.3], [60, 95.3]])]));
    expect(outline.arrows).toHaveLength(1);
    expect(near(outline.arrows[0].point, [140, 95])).toBe(true);
    expect(near(outline.arrows[0].tail, [60, 95])).toBe(true);
    expect(outline.figure.atoms).toHaveLength(8);
  });

  it("reads two lines with half heads, pointing opposite ways, as an equilibrium - the way its upper line goes - and with whole heads as one with full heads", () => {
    // (the upper line to the right, its half head on its outer side; the lower back to the left)
    const half = read(scheme([stroke([[60, 93], [134, 93]]), head([140, 93], [1, 0], -1), stroke([[146, 97], [72, 97]]), head([66, 97], [-1, 0], -1)]));
    expect(half.arrows).toHaveLength(1);
    expect(half.arrows[0].form).toEqual({ kind: "equilibrium" });
    expect(near(half.arrows[0].tail, [60, 95], 1.5)).toBe(true);
    expect(near(half.arrows[0].point, [146, 95], 1.5)).toBe(true);
    // (the upper to the left, as an equilibrium printed the other way round: it goes left)
    const back = read(scheme([stroke([[134, 93], [60, 93]]), head([54, 93], [-1, 0], 1), stroke([[60, 97], [134, 97]]), head([140, 97], [1, 0], 1)]));
    expect(back.arrows[0].point.x).toBeLessThan(back.arrows[0].tail.x);
    const full = read(scheme([stroke([[60, 92], [134, 92]]), head([140, 92], [1, 0]), stroke([[146, 98], [72, 98]]), head([66, 98], [-1, 0])]));
    expect(full.arrows[0].form).toEqual({ kind: "equilibrium", full: true });
  });

  it("reads Meno's own equilibria - half heads, each running on into its line - even, uneven, thin, thick and dashed, either way", () => {
    const m = arrowMeasures(MENO, L);
    for (const form of [{}, { weight: "thin" }, { weight: "thick" }, { dash: true }, { longer: "forward" }, { longer: "backward" }] as ArrowForm[])
      for (const inset of [0, m.inset, 0.4])
        for (const [from, to] of [[60, 140], [140, 60]]) {
          // (y up in Meno, down on the page)
          const pieces = arrowPieces({ x: from, y: -95 }, { x: to, y: -95 }, { kind: "equilibrium", ...form }, { ...m, inset });
          const s = read(scheme(pieces.map((o) => filled(o.map((p): P => [p.x, -p.y])))));
          const what = JSON.stringify({ form, inset, from });
          expect(s.arrows, what).toHaveLength(1);
          expect(s.arrows[0].form.kind, what).toBe("equilibrium");
          expect(s.arrows[0].form.full, what).toBeUndefined();
          expect(near(s.arrows[0].tail, [60, 95], 1.5), what).toBe(true);
          expect(near(s.arrows[0].point, [140, 95], 1.5), what).toBe(true);
          // (the two structures alone, no head a wedge)
          expect(s.figure.bonds, what).toHaveLength(6);
        }
  });

  it("reads two lines ending within an open head as a retrosynthesis's arrow", () => {
    const s = read(scheme([stroke([[60, 93.5], [136, 93.5]]), stroke([[60, 96.5], [136, 96.5]]), stroke([[134, 89], [141, 95], [134, 101]])]));
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].form).toEqual({ kind: "retrosynthetic" });
    expect(near(s.arrows[0].point, [141, 95])).toBe(true);
    expect(near(s.arrows[0].tail, [60, 95])).toBe(true);
    expect(s.figure.atoms).toHaveLength(8);
  });

  it("reads a line with an open head of two strokes as a reaction arrow", () => {
    const s = read(scheme([stroke([[60, 95], [140, 95]]), stroke([[134, 91], [140, 95], [134, 99]])]));
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].form).toEqual({});
    expect(near(s.arrows[0].point, [140, 95])).toBe(true);
  });

  it("reads dashes in a row, or a line stroked dashed, as a dashed arrow", () => {
    const dashes = Array.from({ length: 13 }, (_, i) => stroke([[60 + i * 6, 95], [63 + i * 6, 95]]));
    const pieces = read(scheme([...dashes, head([140, 95], [1, 0])]));
    expect(pieces.arrows).toHaveLength(1);
    expect(pieces.arrows[0].form).toEqual({ dash: true });
    expect(pieces.figure.atoms).toHaveLength(8);
    const stroked = read(scheme([stroke([[60, 95], [134, 95]], 0.6, { dash: true }), head([140, 95], [1, 0])]));
    expect(stroked.arrows[0].form).toEqual({ dash: true });
  });

  it("reads a cross on an arrow's middle - two strokes, or a letter x - as a reaction that does not go", () => {
    const strokes = read(scheme([stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0]), stroke([[97, 92], [103, 98]]), stroke([[97, 98], [103, 92]])]));
    expect(strokes.arrows[0].form).toEqual({ kind: "noReaction" });
    expect(strokes.figure.atoms).toHaveLength(8);
    const letter = read(scheme([stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0])], word("×", [97, 98])));
    expect(letter.arrows[0].form).toEqual({ kind: "noReaction" });
    expect(letter.words).toEqual([]);
  });

  it("reads an arrow that turns, with its corner, and its weight and colour", () => {
    const bent = read(scheme([stroke([[60, 95], [100, 115], [134.6, 97.7]]), head([140, 95], [0.894, -0.447])]));
    expect(bent.arrows).toHaveLength(1);
    expect(bent.arrows[0].corners).toHaveLength(1);
    expect(near(bent.arrows[0].corners[0], [100, 115])).toBe(true);
    const thick = read(scheme([stroke([[60, 95], [134, 95]], 1.6, { stroke: "#c44848ff" }), head([140, 95], [1, 0], 0, "#c44848ff")]));
    expect(thick.arrows[0].form).toEqual({ weight: "thick" });
    expect(thick.arrows[0].color).toBe("#c44848");
    const thin = read(scheme([stroke([[60, 95], [134, 95]], 0.3), head([140, 95], [1, 0])]));
    expect(thin.arrows[0].form).toEqual({ weight: "thin" });
  });

  it("reads arrows drawn alone, with no structure by them, each from its tail to its point", () => {
    // (three as long, one of them thick and coloured: no bond to measure them by but themselves)
    const s = readScheme({
      paths: [stroke([[0, 0], [44, 0]]), head([50, 0], [1, 0]), stroke([[0, 30], [44, 30]]), head([50, 30], [1, 0]), stroke([[0, 60], [43, 60]], 1.4, { stroke: "#c44848ff" }), head([50, 60], [1, 0], 0, "#c44848ff")],
      letters: [],
      pictures: [],
    });
    expect(s.arrows).toHaveLength(3);
    expect(s.figure.atoms).toEqual([]);
    expect(s.arrows.find((a) => a.color)).toMatchObject({ form: { weight: "thick" }, color: "#c44848" });
  });

  it("reads an arrow drawn as one outline as one head, though the box round it leans", () => {
    // (as PDFium gives one back: its points a hair off level, so the narrowest box round it leans a degree or two)
    const s = read(scheme([filled([[115, 138.70001], [179, 138.70001], [179, 136.5], [185, 139], [179, 141.5], [179, 139.29999], [115, 139.29999], [115, 138.70001]])]));
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].form).toEqual({});
    expect(near(s.arrows[0].point, [185, 139])).toBe(true);
    expect(near(s.arrows[0].tail, [115, 139])).toBe(true);
  });

  it("takes a head filled and stroked as well - its path's edges drawn too - as the head alone, no bonds of its edges", () => {
    const s = read(scheme([stroke([[60, 95], [134, 95]]), { ...head([140, 95], [1, 0]), stroke: "#000000ff", width: 0.6 }]));
    expect(s.arrows).toHaveLength(1);
    expect(s.figure.atoms).toHaveLength(8);
    expect(s.figure.bonds).toHaveLength(6);
  });

  it("takes an x as a cross only on the arrow's line and alone: one in the words over it is a word's", () => {
    const s = read(scheme([stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0])], word("3 x 10 min", [75, 89])));
    expect(s.arrows[0].form).toEqual({});
    expect(s.words.map((w) => w.text)).toEqual(["3 x 10 min"]);
  });

  it("reads no arrow in a structure alone: a wedge is no head", () => {
    // (a chain with a wedge at its end, along it)
    const s = read({
      paths: [chain([0, 100]), filled([[3 * L * 0.866, 100 - L / 2], [4 * L * 0.866, 100 - L / 2 - 2], [4 * L * 0.866, 100 - L / 2 + 2]])],
      letters: [],
      pictures: [],
    });
    expect(s.arrows).toEqual([]);
    expect(s.figure.bonds.some((b) => b.stereo === "up")).toBe(true);
  });

  it("reads no arrow where a stereo wedge goes off a ring's atom, its wide end behind the bond ending there", () => {
    // (cholesterol's C13 as Meno exports it, printed: three bonds meeting, and the methyl's wedge drawn in perspective,
    // one side square - read as a half head on the bond from C17 before)
    const s = read({
      paths: [
        stroke([[213.68, 91.61], [232.46, 87.62]], 0.8),
        stroke([[213.68, 91.61], [207.74, 109.87]], 0.8),
        stroke([[207.74, 109.87], [219.03, 125.4]], 0.8),
        stroke([[189.48, 135.0], [189.48, 115.8]], 0.8),
        stroke([[189.48, 115.8], [172.86, 106.2]], 0.8),
        stroke([[189.48, 115.8], [207.74, 109.87]], 0.8),
        filled([[193.48, 96.92], [189.5, 96.5], [189.04, 116.16], [189.84, 116.24]]),
      ],
      letters: [],
      pictures: [],
    });
    expect(s.arrows).toEqual([]);
    expect(s.figure.bonds).toHaveLength(7);
    expect(s.figure.bonds.filter((b) => b.stereo === "up")).toHaveLength(1);
  });

  it("takes no stereo wedge for an arrow's head: one going off its stereocentre straight at the arrow's tail is the structure's", () => {
    // (a stereocentre's three bonds - its wedge drawn in perspective, one side square, its wide end
    // 5.6 points short of the arrow's tail - read as a head at the tail before)
    const s = read(
      scheme([
        stroke([[40, 95], [32.8, 82.5]]),
        stroke([[40, 95], [32.8, 107.5]]),
        filled([[40, 94.8], [40, 95.2], [54.4, 99.5], [54.4, 95]]),
        stroke([[60, 95], [134, 95]]),
        head([140, 95], [1, 0]),
      ]),
    );
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].form).toEqual({});
    expect(near(s.arrows[0].tail, [60, 95])).toBe(true);
    expect(s.figure.bonds.filter((b) => b.stereo === "up")).toHaveLength(1);
    // (a head is still one where it is stroked as well as filled - 8 long and 6 wide, a wedge's shape: its own edges ending at its point are no stereocentre's bonds)
    const stroked = read(scheme([stroke([[60, 95], [132, 95]]), { ...filled([[140, 95], [132, 92], [132, 98]]), stroke: "#000000ff", width: 0.6 }]));
    expect(stroked.arrows).toHaveLength(1);
    expect(stroked.figure.atoms).toHaveLength(8);
    expect(stroked.figure.bonds.filter((b) => b.stereo)).toEqual([]);
  });

  it("reads a retrosynthesis's arrow whose lines are set close, each ending within the head as near its point as a head's own line may", () => {
    // (2.6 points apart under a head 8 long: either line alone, its end 1.3 off the head's point, was read as an arrow of its own)
    const s = read(scheme([stroke([[60, 93.7], [136, 93.7]]), stroke([[60, 96.3], [136, 96.3]]), stroke([[132, 91], [140, 95], [132, 99]])]));
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].form).toEqual({ kind: "retrosynthetic" });
    expect(near(s.arrows[0].point, [140, 95])).toBe(true);
    expect(s.figure.atoms).toHaveLength(8);
  });

  it("reads a cross as long as Meno draws one on an arrow with a wide head as a reaction that does not go, not as a + sign", () => {
    // (Meno's cross is 3.6 head widths across: 11 points on a head 6 wide, past 0.7 of a bond)
    const s = read(scheme([stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0]), stroke([[96.1, 91.1], [103.9, 98.9]]), stroke([[96.1, 98.9], [103.9, 91.1]])]));
    expect(s.arrows[0].form).toEqual({ kind: "noReaction" });
    expect(s.pluses).toEqual([]);
    expect(s.figure.atoms).toHaveLength(8);
  });

  it("reads a long, thick arrow drawn as one outline with a half head", () => {
    // (its line 2 thick, 84 long; its half head 9 long, standing 2.5 out from the line at its back only - between the rows it was looked at by)
    const s = read(scheme([filled([[60, 94.01], [143.74, 94.01], [134.83, 98.5], [134.83, 95.99], [60, 95.99]])]));
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].form).toEqual({ weight: "thick" });
    expect(near(s.arrows[0].point, [143.74, 94.01])).toBe(true);
  });

  // Structures alone as Meno exports them in a journal's style and prints them (the round-trip audit's figures, cut down to the
  // lines by the arrow once read in them): no arrow in any.
  it("reads no arrow in a cage drawn in perspective: a piece of a back bond, broken where a front one passes, is no barb", () => {
    // (cubane, RSC: its bonds meet at 30 degrees; the piece from a corner to the gap was read as a half head on the bond ending there)
    const s = read({
      paths: [
        stroke([[82.27, 78.82], [90.98, 81.15]], 0.45),
        stroke([[93.16, 81.74], [95.66, 82.41]], 0.45),
        stroke([[95.66, 82.41], [92.88, 87.22]], 0.45),
        stroke([[91.75, 89.17], [88.73, 94.41]], 0.45),
        stroke([[88.73, 94.41], [75.34, 90.82]], 0.45),
        stroke([[75.34, 90.82], [88.73, 87.23]], 0.45),
        stroke([[88.73, 87.23], [95.66, 75.23]], 0.45),
        stroke([[95.66, 75.23], [109.04, 78.82]], 0.45),
        stroke([[109.04, 78.82], [102.11, 90.82]], 0.45),
        stroke([[75.34, 90.82], [82.27, 78.82]], 0.45),
        stroke([[95.66, 75.23], [82.27, 78.82]], 0.45),
        stroke([[109.04, 78.82], [95.66, 82.41]], 0.45),
        stroke([[102.11, 90.82], [88.73, 94.41]], 0.45),
        stroke([[102.11, 90.82], [88.73, 87.23]], 0.45),
      ],
      letters: [],
      pictures: [],
    });
    expect(s.arrows).toEqual([]);
  });

  it("reads no arrow where a bond cut short of a label meets another at an atom: an arrow's point touches nothing but its head", () => {
    // (quinine, ACS 1996: the bond to N, cut short, read as a barb on the bond to the atom it starts at - the vertical bond ending there too)
    const s = read({
      paths: [
        stroke([[119.83, 131.49], [119.83, 116.82]]),
        stroke([[119.83, 116.82], [127.17, 104.11]]),
        stroke([[141.34, 100.32], [135.45, 101.89]]),
        stroke([[132.56, 102.67], [127.17, 104.11]]),
        stroke([[134, 108.54], [134, 98.35]]),
        stroke([[128.86, 114.4], [119.83, 116.82]]),
      ],
      letters: [{ c: "N", box: [131.15, 109.86, 136.79, 117.02], at: [130.39, 117.02], size: 10, font: "ArialMT" }],
      pictures: [],
    });
    expect(s.arrows).toEqual([]);
  });

  it("reads no arrow where a piece of a bond broken behind an atom lies across a double bond's end: a barb ends in the open", () => {
    // (picrotoxinin, Wiley: the piece's ends meet an atom and the gap the bond is broken at, and it lay across the end of the C=O's line)
    const s = read({
      paths: [
        stroke([[158.01, 106.17], [142.01, 96.93]], 0.74),
        stroke([[142.01, 96.93], [126.01, 106.17]], 0.74),
        stroke([[126.01, 106.17], [126.01, 124.65]], 0.74),
        stroke([[126.01, 124.65], [142.01, 133.89]], 0.74),
        stroke([[142.01, 133.89], [158.01, 124.65]], 0.74),
        stroke([[158.01, 124.65], [148.77, 108.65]], 0.74),
        stroke([[149.54, 109.98], [138.16, 115.46]], 0.74),
        stroke([[150.97, 105.89], [136.83, 112.7]], 0.74),
        stroke([[148.77, 108.65], [151.88, 104.74]], 0.74),
        stroke([[154.18, 101.86], [156, 99.56]], 0.74),
        stroke([[158.01, 124.65], [158.01, 106.17]], 0.74),
        stroke([[142.01, 96.93], [154.15, 95.11]], 0.74),
      ],
      letters: [
        { c: "O", box: [128.03, 112.72, 136.25, 121.6], at: [127.46, 121.47], size: 12, font: "ArialMT" },
        { c: "O", box: [156.19, 90.24, 164.41, 99.12], at: [155.61, 98.99], size: 12, font: "ArialMT" },
        { c: "H", box: [122.63, 83.9, 129.38, 92.49], at: [121.67, 92.49], size: 12, font: "ArialMT" },
        { c: "H", box: [172.48, 125.64, 179.23, 134.23], at: [171.52, 134.23], size: 12, font: "ArialMT" },
      ],
      pictures: [],
    });
    expect(s.arrows).toEqual([]);
  });

  it("reads no open head made of two bonds of an atom other bonds end at", () => {
    // (aconitine, ACS 1996: two bonds of a ring atom with four read as an open head at the end of a hash's stroke)
    const o = (x: number, y: number): FigureLetter => ({ c: "O", box: [x, y, x + 6.85, y + 7.4], at: [x - 0.48, y + 7.29], size: 10, font: "ArialMT" });
    const s = read({
      paths: [
        filled([[171.64, 129.54], [171.53, 128.95], [172.83, 128.85], [172.81, 129.46]]),
        filled([[171.18, 127.06], [171.07, 126.46], [172.94, 126.33], [172.91, 126.93]]),
        filled([[170.73, 124.57], [170.62, 123.98], [173.04, 123.81], [173.02, 124.41]]),
        filled([[170.27, 122.09], [170.16, 121.5], [173.15, 121.29], [173.12, 121.89]]),
        stroke([[157.34, 141.65], [149.52, 128.68]]),
        stroke([[149.52, 128.68], [162.2, 118.68]]),
        stroke([[162.2, 118.68], [176.82, 127.38]]),
        stroke([[176.82, 127.38], [172.58, 134.49]]),
        stroke([[169.33, 111.42], [165.34, 102.48]]),
        stroke([[176.82, 127.38], [180.26, 138.97]]),
        stroke([[180.26, 138.97], [189.77, 139.49]]),
        stroke([[176.82, 127.38], [184.25, 122.29]]),
        stroke([[149.77, 114.52], [154.35, 105.88]]),
        stroke([[172.58, 134.49], [157.34, 141.65]]),
      ],
      letters: [o(167.84, 112.42), o(191.32, 136.47), o(185.37, 115.91), o(144.15, 115.4)],
      pictures: [],
    });
    expect(s.arrows).toEqual([]);
  });

  it("reads a short harpoon drawn as one outline with its tail on its line, the half head out of the fit", () => {
    // (16 points long, its line 0.6 wide, its half head 6 long and 2.5 high: over a quarter of its length)
    const s = read(scheme([filled([[60, 94.7], [70, 94.7], [70, 92.2], [76, 95.3], [60, 95.3]])]));
    expect(s.arrows).toHaveLength(1);
    expect(Math.abs(s.arrows[0].tail.y - 95)).toBeLessThan(0.15);
  });

  it("reads a short arrow drawn as one outline, its head wide for its length", () => {
    // (26 points long, its head 7 wide: under four head widths long)
    const s = read(scheme([filled([[60, 94.7], [79, 94.7], [79, 91.5], [86, 95], [79, 98.5], [79, 95.3], [60, 95.3]])]));
    expect(s.arrows).toHaveLength(1);
    expect(near(s.arrows[0].point, [86, 95])).toBe(true);
    expect(near(s.arrows[0].tail, [60, 95])).toBe(true);
  });
});

describe("a reaction scheme's signs and words", () => {
  it("reads a + set alone, or drawn as two crossing strokes, as a sign", () => {
    const letter = read(scheme([stroke([[80, 95], [134, 95]]), head([140, 95], [1, 0])], word("+", [62, 98])));
    expect(letter.pluses).toHaveLength(1);
    expect(letter.words).toEqual([]);
    const strokes = read(scheme([stroke([[80, 95], [134, 95]]), head([140, 95], [1, 0]), stroke([[60, 95], [70, 95]]), stroke([[65, 90], [65, 100]])]));
    expect(strokes.pluses).toHaveLength(1);
    expect(near(strokes.pluses[0], [65, 95])).toBe(true);
    expect(strokes.figure.atoms).toHaveLength(8);
  });

  it("spaces words by how their letters are set, where the figure says: a 1's ink stands well inside its room", () => {
    // (each letter's loose box from where it starts to where the next would; the 1's ink narrow inside it)
    const set = (c: string, x: number, w: number, ink: [number, number]): FigureLetter => ({ c, box: [x + ink[0], 81, x + ink[1], 88], loose: [x, 79, x + w, 90], at: [x, 88], size: 10 });
    const letters = [set("1", 70, 5.6, [1.2, 3.6]), set(".", 75.6, 2.8, [0.9, 1.9]), set("L", 81.2, 5.6, [0.7, 5]), set("D", 86.8, 7.2, [0.8, 6.6]), set("A", 94, 6.7, [0, 6.7])];
    const s = read(scheme([stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0])], letters));
    expect(s.words.map((w) => w.text)).toEqual(["1. LDA"]);
  });

  it("reads the words over and under an arrow as its, written as Meno writes them, and a compound's number in bold where it stands", () => {
    const s = read(
      scheme(
        [stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0])],
        [...word("NaH, THF", [70, 89]), ...word("-78 ^oC, 1-2 h", [66, 108]), ...word("1", [20, 125], "Helvetica-Bold"), ...word("K_2CO_3", [70, 77])],
      ),
    );
    const over = s.words.filter((w) => w.arrow === 0).map((w) => w.text);
    expect(over).toContain("K2CO3\nNaH, THF");
    expect(over).toContain("−78 °C, 1–2 h");
    const number = s.words.find((w) => w.text === "1")!;
    expect(number.arrow).toBeUndefined();
    expect(number.marks).toEqual([{ from: 0, to: 1, bold: true }]);
    // (a formula's counts set low are no marks: Meno sets them low itself)
    expect(s.words.find((w) => w.text.includes("K2CO3"))!.marks).toEqual([]);
  });

  it("keeps the words on either side of an arrow apart, however close to its line they are set", () => {
    // (over and under, each 2 points from the line: a line's height apart, read as one block across the arrow before)
    const s = read(scheme([stroke([[60, 95], [134, 95]]), head([140, 95], [1, 0])], [...word("NaH, THF", [70, 93]), ...word("rt, 2 h", [74, 104.2])]));
    expect(s.words.map((w) => [w.text, w.arrow]).sort()).toEqual([
      ["NaH, THF", 0],
      ["rt, 2 h", 0],
    ]);
    // (beside an arrow standing upright, level with each other: read as one line across it before)
    const up = read(scheme([stroke([[100, 60], [100, 134]]), head([100, 140], [0, 1])], [...word("rt, 3 d", [60, 104]), ...word("BuLi", [104, 104])]));
    expect(up.words.map((w) => [w.text, w.arrow]).sort()).toEqual([
      ["BuLi", 0],
      ["rt, 3 d", 0],
    ]);
  });

  it("takes no word set wholly before an arrow's tail for the arrow's: a compound's number under it, the arrow going on below", () => {
    // (a long arrow standing upright, its tail at y 60; the number 10 points to its right, its foot 5 points short of the tail)
    const s = read(scheme([stroke([[100, 60], [100, 194]]), head([100, 200], [0, 1])], [...word("2", [110, 55], "Helvetica-Bold"), ...word("NaH", [104, 132])]));
    expect(s.words.find((w) => w.text === "2")!.arrow).toBeUndefined();
    expect(s.words.find((w) => w.text === "NaH")!.arrow).toBe(0);
  });

  it("reads no + set small, a charge's size, as a sign, however few other words there are", () => {
    // (two charges by a ring's carbons, 7 points to the labels' 10, and no other words left once the labels are read)
    const ring: P[] = [0, 60, 120, 180, 240, 300].map((deg) => [200 + L * Math.cos(((deg + 30) * Math.PI) / 180), 100 - L * Math.sin(((deg + 30) * Math.PI) / 180)]);
    const charge = (p: P): FigureLetter[] => [{ c: "+", box: [p[0] + 3, p[1] - 9, p[0] + 7, p[1] - 5], at: [p[0] + 3, p[1] - 5], size: 7 }];
    const s = read({
      // (a chain ending in an OH, its bond cut short of the label)
      paths: [chain([0, 100]), stroke([[37.4, 92.8], [44.9, 97.1]]), stroke([...ring, ring[0]]), stroke([[70, 95], [134, 95]]), head([140, 95], [1, 0])],
      letters: [...word("OH", [46.9, 103.6]), ...charge(ring[0]), ...charge(ring[3])],
      pictures: [],
    });
    expect(s.figure.atoms.some((a) => a.label === "OH")).toBe(true);
    expect(s.pluses).toEqual([]);
  });
});

describe("an ion written at an arrow", () => {
  const arrow = [stroke([[70, 95], [174, 95]]), head([180, 95], [1, 0])];
  const elements = (f: FigureDrawn) => read(f).figure.atoms.flatMap((a) => (a.label ? [a.label] : []));
  const said = (f: FigureDrawn) => read(f).words.map((w) => [w.text, w.arrow]);

  it.each([
    ["MeOH", "MeOH"],
    ["HCl", "HCl"],
    ["H_2O", "H2O"],
    ["H^+", "H+"],
    ["K^+", "K+"],
    ["MeOH, H^+", "MeOH, H+"],
    ["OH^-, H_2O", "OH-, H2O"],
  ])("is its condition as any word is: %s, over it and under it", (written, text) => {
    for (const y of [88, 108]) {
      const f = scheme(arrow, word(written, [100, y]));
      expect(elements(f)).toEqual([]);
      expect(said(f)).toEqual([[text, 0]]);
    }
  });

  it("is so by the whole block it is written in: its second line, and past the arrow's point", () => {
    const f = scheme(arrow, [...word("MeOH", [110, 78]), ...word("H^+", [118, 89])]);
    expect(elements(f)).toEqual([]);
    expect(said(f)).toEqual([["MeOH\nH+", 0]]);
    const g = scheme(arrow, word("NaOMe, MeOH, 24 h, H^+", [84, 88]));
    expect(elements(g)).toEqual([]);
    expect(said(g)[0][1]).toBe(0);
  });

  it("stays an ion by a structure at no arrow, before its tail as past its point", () => {
    expect(elements(scheme(arrow, word("Cl^-", [42, 100])))).toEqual(["Cl-"]);
    expect(elements(scheme(arrow, word("Cl^-", [186, 88])))).toEqual(["Cl-"]);
  });

  it("stays the counter-ion of a structure drawn over the arrow and charged the other way, and is a condition by a neutral one", () => {
    const over = (label: string, ion: string) => scheme([...arrow, stroke([[100, 80], [112.5, 72.8], [122, 78.3]])], [...word(label, [123, 85]), ...word(ion, [147, 85])]);
    expect(elements(over("N^+", "Cl^-")).sort()).toEqual(["Cl-", "N+"]);
    expect(elements(over("N", "H^+"))).toEqual(["N"]);
    expect(elements(over("N^+", "H^+"))).toEqual(["N+"]);
  });

  it("keeps its charge as a word where that is drawn in a ring by it", () => {
    const ring = Array.from({ length: 17 }, (_, i): P => [116 + 3 * Math.cos((i * Math.PI) / 8), 82 + 3 * Math.sin((i * Math.PI) / 8)]);
    const f = scheme([...arrow, stroke(ring), stroke([[114, 82], [118, 82]]), stroke([[116, 80], [116, 84]])], word("K", [106, 90]));
    expect(elements(f)).toEqual([]);
    expect(said(f)).toEqual([["K+", 0]]);
  });
});

describe("a reaction drawn by another program", () => {
  it("reads an arrow whose open head is small beside the bonds - a twelfth of a bond, three of its lines' widths - as an arrow", () => {
    // (an aldol addition as RDKit's reaction drawing draws it, its options as they come: two acetaldehydes, "+", the arrow, the
    // aldol; its head two strokes 3.2 points long, the bonds 38)
    const s = readScheme(aldol as unknown as FigureDrawn);
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].point.x).toBeGreaterThan(s.arrows[0].tail.x + 40);
    expect(s.pluses).toHaveLength(1);
  });

  it("reads a plus sign set a little way past a molecule's line ends as a plus sign, its strokes no bonds", () => {
    // (a Diels-Alder reaction as RDKit's reaction drawing draws it: the "+" between butadiene and methyl acrylate, a line's end
    // of the diene an arm's length and a half from its middle)
    const s = readScheme(dielsAlder as unknown as FigureDrawn);
    expect(s.pluses).toHaveLength(1);
    expect(s.figure.atoms.filter((a) => !a.label)).toHaveLength(4 + 4 + 8);
  });

  it("takes the bonds' length from a structure's lines meeting at joints, however small its letters beside them", () => {
    // (a Grignard addition as RDKit's reaction drawing draws it in its ACS 1996 mode: its letters a third of a bond tall, its arrow
    // a bond and a quarter long)
    const s = readScheme(grignard as unknown as FigureDrawn);
    expect(s.arrows).toHaveLength(1);
    expect(s.pluses).toHaveLength(1);
  });

  it("reads a word on a side that a plus sign joins to the rest, and that reads as a whole molecule, as that molecule, marked", () => {
    // (a Fischer esterification as RDKit's reaction drawing draws it: its water, a product, written as words, H2O, after a "+")
    const whole = (l: string) => l === "H2O";
    const s = readScheme(esterification as unknown as FigureDrawn, () => true, [], whole);
    const water = s.figure.atoms.filter((a) => a.label === "H2O");
    expect(water).toHaveLength(1);
    expect(water[0].unsure).toEqual([WRITTEN_AS_WORDS]);
    expect(s.words.map((w) => w.text)).not.toContain("H2O");
  });

  it("joins a word to a plus sign a little over a bond off, within two and a half of its letters' height", () => {
    // (the Fischer esterification in RDKit's ACS 1996 mode: its bonds 6.8 points long, the H2O 3.6 tall and 7.2 past the "+")
    const s = readScheme(esterificationAcs as unknown as FigureDrawn, () => true, [], (l) => l === "H2O");
    expect(s.figure.atoms.filter((a) => a.label === "H2O")).toHaveLength(1);
  });

  it("keeps a word no plus sign joins to the rest - an agent by the arrow - a word, though it reads as a whole molecule", () => {
    // (an alkene's hydrogenation as RDKit's reaction drawing draws it: Pd, the agent, written large by the arrow)
    const s = readScheme(hydrogenation as unknown as FigureDrawn, () => true, [], () => true);
    expect(s.words.map((w) => w.text)).toEqual(["Pd"]);
    expect(s.figure.atoms.some((a) => a.label === "Pd")).toBe(false);
  });
});

describe("a figure of a great many lines", () => {
  // (a spectrum drawn a dot at a time: each a path of its own, a line a twentieth of a point long)
  const dots = (n: number) => Array.from({ length: n }, (_, k) => ({ fill: null, stroke: "#000000ff", width: 0.3, d: [["M", 10 + (k % 400) * 0.6, 50 + Math.floor(k / 400) * 0.6], ["L", 10.05 + (k % 400) * 0.6, 50 + Math.floor(k / 400) * 0.6]] }) as FigurePath);

  it("is read as nothing past the most lines a structure has - quickly, a chart's or a spectrum's", () => {
    const paths = dots(MOST_LINES + 1000);
    let read: SchemeRead | undefined;
    const steps = stepsOf(() => (read = readScheme({ paths, letters: [], pictures: [] })));
    expect(read!.tooMany).toBe(true);
    expect(read!.figure.atoms).toHaveLength(0);
    // (counted, not timed: a busy machine is slow, not wrong. Some 56 calls a line to find the lines and give up; the lines each
    //  looked over against each other, to find the bond's length, take millions)
    expect(steps).toBeLessThan(150 * (MOST_LINES + 1000));
  });

  it("is read as ever under it", () => {
    expect(readScheme({ paths: dots(300), letters: [], pictures: [] }).tooMany).toBeUndefined();
  });
});

describe("a table drawn in a scheme's figure", () => {
  const box = (x0: number, y0: number, x1: number, y1: number): FigurePath[] => [stroke([[x0, y0], [x1, y0]]), stroke([[x0, y1], [x1, y1]]), stroke([[x0, y0], [x0, y1]]), stroke([[x1, y0], [x1, y1]])];

  it("leaves a data table's words out, the words outside its cells - its caption - kept", () => {
    // (a ring, and beside it a table of two rows and three columns, a word or a number in each cell; under it, outside its cells, a caption)
    const ring = Array.from({ length: 6 }, (_, i): P => [30 + L * Math.cos((Math.PI / 3) * i + Math.PI / 6), 40 + L * Math.sin((Math.PI / 3) * i + Math.PI / 6)]);
    const grid: FigurePath[] = [];
    for (let r = 0; r <= 2; r++) grid.push(stroke([[60, 20 + r * L], [60 + 6 * L, 20 + r * L]]));
    for (let c = 0; c <= 3; c++) grid.push(stroke([[60 + c * 2 * L, 20], [60 + c * 2 * L, 20 + 2 * L]]));
    const cells = [...word("entry", [64, 20 + 0.7 * L]), ...word("yield", [64 + 2 * L, 20 + 0.7 * L]), ...word("ee", [64 + 4 * L, 20 + 0.7 * L]), ...word("1", [64, 20 + 1.7 * L]), ...word("82", [64 + 2 * L, 20 + 1.7 * L]), ...word("97", [64 + 4 * L, 20 + 1.7 * L])];
    const caption = word("standard conditions", [60, 20 + 2 * L + 14]);
    const s = readScheme({ paths: [stroke([...ring, ring[0]]), ...grid], letters: [...cells, ...caption], pictures: [] });
    expect(s.figure.atoms).toHaveLength(6);
    expect(s.words.map((w) => w.text)).toEqual(["standard conditions"]);
  });

  it("keeps the words of a panel round part of the scheme: a cell holding a structure is no data table's", () => {
    // (two panels side by side, framed, sharing a side - each a structure and its number under it)
    const frames = [...box(-10, 60, 100, 140), ...box(100, 60, 210, 140)];
    const s = readScheme({ paths: [chain([10, 100]), chain([120, 100]), ...frames], letters: [...word("1a", [30, 125]), ...word("2b", [140, 125])], pictures: [] });
    expect(s.words.map((w) => w.text).sort()).toEqual(["1a", "2b"]);
  });
});

describe("a scheme's arrows, found by what is near each line's end and each head", () => {
  // (the heads, barbs and retrosynthesis pairs looked at for a line's end are those that can be one there: these stand as far off as each
  // rule lets one stand, and are read still)
  it("reads a head standing as far ahead of its line's end as a head may: its back a third of its length and a little past the end", () => {
    // (a head 15.5 long, 5.6 wide, its back 6.4 past the line's end, its point 21.9 past it)
    const s = read(scheme([stroke([[60, 95], [120, 95]]), filled([[141.9, 95], [126.4, 92.2], [126.4, 97.8]])]));
    expect(s.arrows).toHaveLength(1);
    expect(near(s.arrows[0].point, [141.9, 95])).toBe(true);
  });

  it("reads a half head drawn as one barb starting a hair short of its line's end", () => {
    // (a barb 7 long, back from a point 1.1 short of the end - its tolerance 1.2, twice the line's width - at 30 degrees off the line)
    const end: P = [120, 95];
    const from: P = [end[0] + 1.1, end[1]];
    const s = read(scheme([stroke([[60, 95], end]), stroke([from, [from[0] - 7 * Math.cos(Math.PI / 6), from[1] - 7 * Math.sin(Math.PI / 6)]])]));
    expect(s.arrows).toHaveLength(1);
  });

  it("reads a retrosynthesis's arrow with its lines as far apart, and its point as far ahead of them, as one may be", () => {
    // (the lines 8.4 apart - under 0.6 of a bond - its open head 10 long, its point 16.8 ahead of their ends: too far for either line's own head)
    const s = read(scheme([stroke([[60, 90.8], [136, 90.8]]), stroke([[60, 99.2], [136, 99.2]]), stroke([[142.8, 90], [152.8, 95], [142.8, 100]])]));
    expect(s.arrows).toHaveLength(1);
    expect(s.arrows[0].form).toEqual({ kind: "retrosynthetic" });
    expect(near(s.arrows[0].point, [152.8, 95])).toBe(true);
  });

  it("reads that farthest retrosynthesis's arrow pointing any way: right, left, up, down and aslant", () => {
    // (the same arrow turned about its middle: the pairs are looked for in a window on the page, which must not lean one way)
    const turn = (deg: number) => {
      const [c, sn] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      return ([x, y]: P): P => [100 + (x - 100) * c - (y - 95) * sn, 95 + (x - 100) * sn + (y - 95) * c];
    };
    // (its open head 10 long, and a short wide one, 3 long, its point as far ahead: the whole of that head stands off the lines' ends)
    const heads: P[][] = [
      [[142.8, 90], [152.8, 95], [142.8, 100]],
      [[149.8, 90.5], [152.8, 95], [149.8, 99.5]],
    ];
    for (const deg of [0, 90, 180, 270, 45, 225])
      for (const [k, h] of heads.entries()) {
        const t = turn(deg);
        const s = read(scheme([stroke([t([60, 90.8]), t([136, 90.8])]), stroke([t([60, 99.2]), t([136, 99.2])]), stroke(h.map(t))]));
        const retro = s.arrows.filter((x) => x.form.kind === "retrosynthetic");
        expect(retro, `${deg} degrees, head ${k}`).toHaveLength(1);
        expect(near(retro[0].point, t([152.8, 95])), `${deg} degrees, head ${k}`).toBe(true);
      }
  });

  it("reads a head as long as a head may be (1.1 bonds), standing as far ahead of its line's end as it may", () => {
    // (15.8 long, 5.6 wide: its back 0.35 of its length and a little past the end, its point 1.37 of its length past it)
    const s = read(scheme([stroke([[60, 95], [110, 95]]), filled([[131.6, 95], [115.8, 92.2], [115.8, 97.8]])]));
    expect(s.arrows).toHaveLength(1);
    expect(near(s.arrows[0].point, [131.6, 95])).toBe(true);
  });

  it("takes, of three lines ending within one open head, the first two as its retrosynthesis's arrow, as they come", () => {
    // (none of the three off the head's point by less than a head's own line may be: the first and second 2.5 off, the third 4.5)
    const s = read(scheme([stroke([[60, 92.5], [136, 92.5]]), stroke([[60, 97.5], [136, 97.5]]), stroke([[60, 99.5], [136, 99.5]]), stroke([[134, 88], [141, 95], [134, 102]])]));
    const retro = s.arrows.filter((x) => x.form.kind === "retrosynthetic");
    expect(retro).toHaveLength(1);
    expect(retro[0].tail.y).toBeCloseTo(95, 6);
  });

  it("reads an arrow turning a corner where its second line starts a little off the first's end, from the first's far end", () => {
    // (the second line starts 1 off the first's end: under the 1.2 two lines' ends may stand apart and still meet)
    const s = read(scheme([stroke([[60, 95], [100, 95]]), stroke([[101, 95], [101, 125]]), head([101, 131], [0, 1])]));
    expect(s.arrows).toHaveLength(1);
    expect(near(s.arrows[0].tail, [60, 95])).toBe(true);
    expect(s.arrows[0].corners).toHaveLength(1);
  });

  it("reads no arrow where another line ends a little off a line's end under a head: an atom's bonds", () => {
    const s = read(scheme([stroke([[60, 95], [120, 95]]), head([126, 95], [1, 0]), stroke([[120.6, 95.8], [125, 105]])]));
    expect(s.arrows).toHaveLength(0);
  });

  it("reads no half head in a short stroke at a line's end that goes on across a gap, as a bond broken where another passes in front of it", () => {
    // (the stroke 7 long at 30 degrees, as the half head above, but another stroke goes on along it 3 past its far end)
    const from: P = [121.1, 95];
    const u: P = [-Math.cos(Math.PI / 6), -Math.sin(Math.PI / 6)];
    const at = (t: number): P => [from[0] + u[0] * t, from[1] + u[1] * t];
    const s = read(scheme([stroke([[60, 95], [120, 95]]), stroke([from, at(7)]), stroke([at(10), at(17)])]));
    expect(s.arrows).toHaveLength(0);
  });

  it("reads an open head of two thick strokes whose points stand a little apart, its point the first stroke's", () => {
    // (strokes 1.2 wide, their points 1.4 apart: under one and a half of their width)
    const s = read(scheme([stroke([[60, 95], [120, 95]]), stroke([[126, 94.3], [120, 91]], 1.2), stroke([[126, 95.7], [120, 99]], 1.2)]));
    expect(s.arrows).toHaveLength(1);
    expect(near(s.arrows[0].point, [126, 94.3])).toBe(true);
  });

  // (measured at 0.8 s alone on a quiet Mac: asked of every line's end and every head against all the page, it took over a minute)
  it("finds the arrows of a page of many schemes - thousands of lines, a retrosynthesis's arrow in each - each one", { timeout: measured(800) }, () => {
    // (forty rows of five schemes: a chain either side of a retrosynthesis's arrow, and rings of six about each)
    const paths: FigurePath[] = [];
    const ring = ([x, y]: P): FigurePath => stroke(Array.from({ length: 7 }, (_, i): P => [x + L * Math.cos((Math.PI / 3) * i), y + L * Math.sin((Math.PI / 3) * i)]));
    for (let r = 0; r < 40; r++)
      for (let c = 0; c < 5; c++) {
        const [x, y] = [c * 260, r * 90];
        paths.push(chain([x, y + 100]), chain([x + 200, y + 100]), ring([x + 20, y + 60]), ring([x + 230, y + 60]));
        paths.push(stroke([[x + 60, y + 93.5], [x + 136, y + 93.5]]), stroke([[x + 60, y + 96.5], [x + 136, y + 96.5]]), stroke([[x + 134, y + 89], [x + 141, y + 95], [x + 134, y + 101]]));
      }
    const { arrows } = arrowsOf(shapesOf({ paths, letters: [], pictures: [] }), [], L, 0.6);
    expect(arrows).toHaveLength(200);
    expect(arrows.every((a) => a.form.kind === "retrosynthetic")).toBe(true);
  });

});

describe("the lines that may end by a point", () => {
  type Seg = { a: { x: number; y: number }; b: { x: number; y: number } };
  const ends = (l: Seg) => [l.a, l.b];
  // (a little random, the same each run)
  const random = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

  it("gives every line with an end nearer than the distance asked, in the lines' own order, wherever the point is", () => {
    const next = random(7);
    const at = () => ({ x: (next() - 0.5) * 400, y: (next() - 0.5) * 400 });
    for (const r of [0.6, 3, 14.4]) {
      const lines: Seg[] = Array.from({ length: 600 }, () => {
        const a = at();
        return { a, b: { x: a.x + (next() - 0.5) * 30, y: a.y + (next() - 0.5) * 30 } };
      });
      const near = endingNear(lines, ends, r);
      // (points anywhere, and points a hair under the distance from an end - along x, along y and aslant - so either side of a square's edge)
      const d = r * (1 - 1e-12);
      const points = [
        ...Array.from({ length: 400 }, at),
        ...lines.slice(0, 100).flatMap((l, i) => [
          { x: l.a.x + d, y: l.a.y },
          { x: l.b.x, y: l.b.y - d },
          { x: l.a.x + d * Math.cos(i), y: l.a.y + d * Math.sin(i) },
        ]),
      ];
      for (const p of points) {
        const got = near(p);
        const nearer = lines.filter((l) => ends(l).some((e) => Math.hypot(e.x - p.x, e.y - p.y) < r));
        expect(nearer.every((l) => got.includes(l)), `${r} at ${p.x} ${p.y}`).toBe(true);
        const order = got.map((l) => lines.indexOf(l));
        expect(order).toEqual([...order].sort((i, j) => i - j));
        expect(new Set(got).size).toBe(got.length);
      }
    }
  });

  it("gives a line once though both its ends are by the point, and none whose ends are far", () => {
    const short: Seg = { a: { x: 10, y: 10 }, b: { x: 10.5, y: 10 } };
    const far: Seg = { a: { x: 100, y: 100 }, b: { x: 140, y: 100 } };
    expect(endingNear([far, short], ends, 1)({ x: 10.2, y: 10.1 })).toEqual([short]);
  });

  it("gives every line where the distance makes no grid: none, or one that cannot be measured", () => {
    const lines: Seg[] = [
      { a: { x: 0, y: 0 }, b: { x: 1, y: 0 } },
      { a: { x: 500, y: 0 }, b: { x: 501, y: 0 } },
    ];
    for (const r of [0, -1, NaN, Infinity]) expect(endingNear(lines, ends, r)({ x: 0, y: 0 })).toBe(lines);
  });
});
