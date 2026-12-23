import { describe, expect, it } from "vitest";
import { gdiToSvg, plusToSvg } from "../../../scripts/figure/written/emfToSvg";
import { drawingLayout, drawingSvg } from "../../ui/features/Workspace/fileActions";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import { NOMINAL_BOND_LENGTH } from "./acs";
import { layoutEmf } from "./emf";
import { labelFont } from "./labelFonts";
import { labelSetOf, placeLabel } from "./layout2d";
import { ACS_1996, MENO, type DrawingStyle } from "./style";
import { losesSpaces, svgPieces } from "./svgPieces";

/*
 * What a written picture - an SVG, the PNG drawn from it, a print, an EMF -
 * says, against the layout, which the page draws. An EMF's two drawings are
 * read by the players the comparison with the page reads them by
 * (scripts/figure/written).
 */

const NONE = { aromaticEnabled: false, aromaticRings: {} };
type Words = NonNullable<Drawn["captions"]>[number];
const page = (...words: Partial<Words>[]): Drawn => ({ atoms: [], bonds: [], captions: words.map((w, i) => ({ id: i + 1, x: 0, y: -10 * i, text: "", ...w })) });

type Written = { text: string; x: number; size: number; kept: boolean; pieces: { x: number; text: string }[] };
/** Each run an SVG holds: its text as typed, whether its spaces are kept, and each piece of it that is told its place. */
const textsOf = (svg: string): Written[] =>
  [...svg.matchAll(/<text x="([^"]+)" y="[^"]+"([^>]*)>(.*?)<\/text>/g)].map((m) => {
    const pieces = [{ x: Number(m[1]), text: /^[^<]*/.exec(m[3])![0] }, ...[...m[3].matchAll(/<tspan x="([^"]+)">([^<]*)<\/tspan>/g)].map((t) => ({ x: Number(t[1]), text: t[2] }))];
    return { text: pieces.map((p) => p.text).join(""), x: pieces[0].x, size: Number(/font-size="([^"]+)"/.exec(m[2])![1]), kept: m[2].includes('xml:space="preserve"'), pieces };
  });

/**
 * Where a reader sets each letter of a run that is no space, by the advances
 * of `font`: a reader that keeps spaces as `xml:space` says, or one that takes
 * out those at the start and all but one of several.
 */
function readBy(run: Written, family: string, keeps: boolean): { ch: string; x: number }[] {
  const font = labelFont(family);
  const out: { ch: string; x: number }[] = [];
  let x = 0;
  let before = " ";
  for (const p of run.pieces) {
    x = p.x;
    for (const ch of p.text) {
      const lost = ch === " " && before === " " && !(keeps && run.kept);
      if (ch !== " ") out.push({ ch, x });
      if (!lost) x += font.advance(ch) * run.size;
      before = ch;
    }
  }
  return out;
}

describe("the spaces of a written text", () => {
  const cases: [string, Partial<Words>, string[]][] = [
    ["after a formula's count", { text: "H2SO4 (cat.)" }, ["H", "2", "SO", "4", " (cat.)"]],
    ["after a bold word", { text: "Bold and plain", marks: [{ from: 0, to: 4, bold: true }] }, ["Bold", " and plain"]],
    ["before and after a coloured word", { text: "a red word", marks: [{ from: 2, to: 5, color: "#cd4560" }] }, ["a ", "red", " word"]],
    ["two in a row, and two at a run's start", { text: "a  b  c", marks: [{ from: 0, to: 4, italic: true }] }, ["a  b", "  c"]],
    // (the layout sets any other white space between words - an ideographic space, a tab - as a space)
    ["an ideographic one and a tab", { text: "x\u3000\ty z", marks: [{ from: 0, to: 1, bold: true }] }, ["x", "  y z"]],
  ];
  it.each(cases)("are kept, and the letters after them where the page has them: %s", (_, words, runs) => {
    const part = page(words);
    const { layout, opts } = drawingLayout(part, NONE, ACS_1996);
    const set = labelSetOf(opts);
    const placed = layout.texts.flatMap((t) => placeLabel(t, opts.fontPx, set));
    const written = textsOf(drawingSvg(part, NONE, ACS_1996));
    expect(written.map((r) => r.text)).toEqual(runs);
    expect(placed.map((r) => r.text)).toEqual(runs);
    written.forEach((run, i) => {
      // each letter where the page's advances put it, whether the reader keeps the spaces or takes them out
      const font = labelFont(set.fontFamily);
      // (the spaces themselves kept for whoever copies the words, where a reader would take one out)
      expect(run.kept, run.text).toBe(/^ | $| {2}/.test(run.text));
      let x = placed[i].x;
      const page = [...placed[i].text].map((ch) => ({ ch, x: (x += font.advance(ch) * placed[i].size) - font.advance(ch) * placed[i].size })).filter((l) => l.ch !== " ");
      for (const keeps of [true, false]) {
        const read = readBy(run, set.fontFamily!, keeps);
        expect(read.map((l) => l.ch)).toEqual(page.map((l) => l.ch));
        read.forEach((l, k) => expect(l.x, `${run.text} ${l.ch} ${keeps}`).toBeCloseTo(page[k].x, 9));
      }
    });
  });

  it("the space of \"H2SO4 (cat.)\" is a space wide: the bracket stands that far from the 4", () => {
    const written = textsOf(drawingSvg(page({ text: "H2SO4 (cat.)" }), NONE, ACS_1996));
    const four = written[3];
    const last = written[4];
    const font = labelFont("Arial");
    // (Arial's space is 0.278 of its size)
    expect(font.advance(" ")).toBeCloseTo(0.278, 3);
    expect(last.pieces.map((p) => p.text)).toEqual([" ", "(cat.)"]);
    expect(last.pieces[1].x - (four.x + font.advance("4") * four.size)).toBeCloseTo(0.278 * last.size, 3);
  });

  it("are told of only where they would be lost: words with single spaces between them are one text, as before", () => {
    const written = textsOf(drawingSvg(page({ text: "reflux for two hours" }), NONE, ACS_1996));
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ kept: false, pieces: [{ text: "reflux for two hours" }] });
    expect(losesSpaces("a b c")).toBe(false);
    for (const text of [" a", "a ", "a  b", "a\tb c\n"]) expect(losesSpaces(text), JSON.stringify(text)).toBe(true);
    // (a no-break, an en and an ideographic space are no white space to a reader: never taken out)
    expect(svgPieces({ advance: () => 1 }, "\u00A0\u2002\u3000a\u3000\u3000b")).toEqual([{ text: "\u00A0\u2002\u3000a\u3000\u3000b", at: 0 }]);
    expect(svgPieces({ advance: () => 1 }, "   ")).toEqual([{ text: "   ", at: 0 }]);
    expect(svgPieces({ advance: () => 1 }, "")).toEqual([{ text: "", at: 0 }]);
  });
});

/** An EMF's two drawings, played: EMF+'s and GDI's. */
const emfOf = (part: Drawn, state: Parameters<typeof drawingLayout>[1], style: DrawingStyle) => {
  const { layout, opts } = drawingLayout(part, state, style);
  const { emf } = layoutEmf(layout, opts);
  return { "EMF+": plusToSvg(emf), GDI: gdiToSvg(emf) };
};
const pens = (svg: string, shape: string) => [...new Set([...svg.matchAll(new RegExp(`<${shape} [^>]*?stroke="([^"]+)" stroke-width="([^"]+)"`, "g"))].map((m) => `${m[2]} ${m[1]}`))];

describe("a ring's circle", () => {
  const R = NOMINAL_BOND_LENGTH;
  const corner = (k: number, x = 0) => ({ x: x + R * Math.sin((k * Math.PI) / 3), y: R * Math.cos((k * Math.PI) / 3) });
  // two rings that share a bond, five double bonds: naphthalene
  const s = R * Math.sqrt(3);
  const naphthalene = (color?: string): Drawn => {
    const at = [0, 1, 2, 3, 4, 5].map((k) => corner(k)).concat([0, 1, 2, 3].map((k) => corner(k, s)));
    const ring = [[0, 1, 1], [1, 2, 2], [2, 3, 1], [3, 4, 2], [4, 5, 1], [5, 0, 2], [1, 6, 1], [6, 7, 2], [7, 8, 1], [8, 9, 2], [9, 2, 1]];
    return {
      atoms: at.map((p, i) => ({ id: i + 1, ...p, r: 0.9, el: "C", ...(color ? { color } : {}) })),
      bonds: ring.map(([a, b, order], i) => ({ id: 20 + i, a: a + 1, b: b + 1, order: order as 1 | 2, stereo: "none" as const, ...(color ? { color } : {}) })),
    };
  };
  const ON = { aromaticEnabled: true, aromaticRings: {} };

  it.each([["ACS 1996", ACS_1996], ["Meno", MENO]] as const)("is drawn as wide as the ring's bonds in an EMF, in both its drawings: %s", (_, style) => {
    const part = naphthalene();
    expect(drawingLayout(part, ON, style).layout.circles).toHaveLength(2);
    for (const [form, svg] of Object.entries(emfOf(part, ON, style))) {
      expect(pens(svg, "ellipse"), form).toHaveLength(1);
      expect(pens(svg, "ellipse"), form).toEqual(pens(svg, "polyline"));
    }
  });

  it("is so in a colour of its own too", () => {
    for (const [form, svg] of Object.entries(emfOf(naphthalene("#cd4560"), ON, ACS_1996))) {
      expect(pens(svg, "ellipse")[0], form).toMatch(/205, ?69, ?96/);
      expect(pens(svg, "ellipse"), form).toEqual(pens(svg, "polyline"));
    }
  });

  it("is so where the ring is seen in perspective, its circle an ellipse", () => {
    const five = [0, 1, 2, 3, 4].map((k) => ({ x: R * 0.85 * Math.sin((k * 2 * Math.PI) / 5), y: 2.6 + 0.35 * R * Math.cos((k * 2 * Math.PI) / 5) }));
    const part: Drawn = {
      // (the metal bound to the ring's middle: to all five)
      atoms: [...five, { x: 0, y: 0 }, { x: 0, y: 2.6 }].map((p, i) => ({ id: i + 1, ...p, r: 0.9, el: i < 5 ? "C" : i < 6 ? "Fe" : "*" })),
      bonds: [
        ...[0, 1, 2, 3, 4].map((k) => ({ id: 20 + k, a: k + 1, b: ((k + 1) % 5) + 1, order: 1 as const, stereo: "none" as const })),
        { id: 30, a: 6, b: 7, order: 1 as const, stereo: "none" as const, endpoints: [1, 2, 3, 4, 5] },
      ],
    };
    const { layout } = drawingLayout(part, NONE, ACS_1996);
    expect(layout.circles).toHaveLength(1);
    expect(layout.circles[0].squash).toBeLessThan(0.6);
    for (const [form, svg] of Object.entries(emfOf(part, NONE, ACS_1996))) {
      // (the ellipse is the line of 49 points; the bonds' have two)
      const lines = [...svg.matchAll(/<polyline points="([^"]+)"[^>]*? stroke-width="([^"]+)"/g)].map((m) => ({ points: m[1].split(" ").length, width: m[2] }));
      const round = lines.filter((l) => l.points > 40);
      expect(round, form).toHaveLength(1);
      expect(new Set(lines.filter((l) => l.points === 2).map((l) => l.width)), form).toContain(round[0].width);
      expect(Number(round[0].width), form).toBeGreaterThan(0.7);
    }
  });
});
