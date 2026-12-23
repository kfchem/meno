import { describe, expect, it } from "vitest";
import { gdiToSvg, plusToSvg } from "../../../scripts/figure/written/emfToSvg";
import { drawingLayout, drawingSvg } from "../../ui/features/Workspace/fileActions";
import type { Drawn } from "../../ui/features/Workspace/store/types";
import { NOMINAL_BOND_LENGTH } from "./acs";
import { layoutEmf } from "./emf";
import { labelFont } from "./labelFonts";
import { labelBox, labelSetOf, placeLabel } from "./layout2d";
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

/** Each run an EMF's drawing sets, letter by letter: the letter, its place and its size, in pixels. */
const lettersOf = (svg: string) =>
  [...svg.matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*? font-size="([^"]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), size: Number(m[3]), ch: m[4] }));

describe("what is said beside an atom, a bond or a bracket", () => {
  const R = NOMINAL_BOND_LENGTH;
  const zig = (n: number) => Array.from({ length: n }, (_, k) => ({ x: k * R * 0.866, y: (k % 2) * R * 0.5 }));
  const chain = (els: string[], more: Record<number, object>, bondsMore: Record<number, object> = {}): Drawn => ({
    atoms: zig(els.length).map((p, i) => ({ id: i + 1, ...p, r: 0.9, el: els[i], ...more[i] })),
    bonds: els.slice(1).map((_, i) => ({ id: 50 + i, a: i + 1, b: i + 2, order: 1 as const, stereo: "none" as const, ...bondsMore[i] })),
  });
  const cases: [string, Drawn, string[]][] = [
    ["atom numbers", chain(["C", "C", "C", "O"], { 0: { numberText: { base: "1" } }, 1: { numberText: { base: "2" } }, 2: { numberText: { base: "12" } } }), ["1", "2", "12"]],
    ["a repeat unit's n", chain(["C", "C", "O", "C"], { 1: { sgroups: [{ id: 9, type: "SRU", label: "n" }] }, 2: { sgroups: [{ id: 9, type: "SRU", label: "n" }] } }), ["n"]],
    ["enhanced stereo groups", chain(["C", "C", "C", "O"], { 1: { stereoGroup: { kind: "and", n: 1 } }, 2: { stereoGroup: { kind: "or", n: 1 } } }, { 0: { a: 2, b: 1, stereo: "up" }, 2: { stereo: "down" } }), ["and1", "or1"]],
    ["a query bond's kind", chain(["C", "C", "C"], {}, { 1: { query: "single-or-double" } }), ["S/D"]],
    ["inversion and retention", chain(["C", "C", "C", "O"], { 1: { invRet: "invert" }, 2: { invRet: "retain" } }), ["inv", "ret"]],
  ];
  const styles = [["ACS 1996", ACS_1996], ["Meno", MENO]] as const;
  it.each(cases.flatMap(([name, part, notes]) => styles.map(([style, s]) => [name, style, part, notes, s] as const)))(
    "is as large in every written picture as on the page: %s, %s",
    (_, __, part, notes, style) => {
      const { layout, opts } = drawingLayout(part, NONE, style);
      const set = labelSetOf(opts);
      const said = layout.texts.filter((t) => notes.includes(t.text));
      expect(said.map((t) => t.text).sort()).toEqual([...notes].sort());
      // (the page sets each text at its own size: Labels2D)
      const page = said.flatMap((t) => placeLabel(t, t.fontPx, set));
      // a note's letters: 0.8 of the labels' size, set as a superscript
      for (const run of page) expect(run.size).toBeCloseTo(opts.fontPx * 0.8 * set.subscriptSize, 9);
      const svg = textsOf(drawingSvg(part, NONE, style)).filter((r) => notes.includes(r.text));
      expect(svg.map((r) => [r.text, r.x, r.size])).toEqual(page.map((r) => [r.text, r.x, r.size]));
      for (const [form, drawn] of Object.entries(emfOf(part, NONE, style))) {
        const letters = lettersOf(drawn);
        for (const run of page) {
          // (an EMF's units are a twentieth of a pixel: the em and the pen's places to the nearest)
          const em = run.size * layout.zoom;
          const here = letters.filter((l) => Math.abs(l.size - em) <= 0.05 && run.text.includes(l.ch));
          expect(here.length, `${form} ${run.text}`).toBeGreaterThanOrEqual(run.text.length);
        }
        expect(letters.some((l) => notes.join("").includes(l.ch) && l.size > opts.fontPx * layout.zoom * 0.8 * set.subscriptSize + 0.05), form).toBe(false);
      }
    },
  );

  it("an atom number written stands clear of the bonds by the room the layout keeps for it", () => {
    for (const [, style] of styles) {
      const part = cases[0][1];
      const { layout, opts } = drawingLayout(part, NONE, style);
      const set = labelSetOf(opts);
      const written = textsOf(drawingSvg(part, NONE, style));
      for (const t of layout.texts.filter((t) => cases[0][2].includes(t.text))) {
        // (its ink's box as it is written, about where it is set)
        const box = labelBox(t, written.find((r) => r.text === t.text)!.size / set.subscriptSize, set);
        const b = { x0: t.x - box.left, x1: t.x + box.right, y0: t.y - box.bottom, y1: t.y + box.top };
        for (const l of layout.lines)
          for (let k = 0; k <= 200; k++) {
            const x = l.x1 + ((l.x2 - l.x1) * k) / 200;
            const y = l.y1 + ((l.y2 - l.y1) * k) / 200;
            expect(x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1, `${t.text} on a bond`).toBe(false);
          }
      }
    }
  });
});
