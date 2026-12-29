/**
 * Two labels told wrongly by their letters' shapes: the R of what a compound varies by as a boron, a phosphorus or a potassium, and a propyl whose
 * raised n is as round as an o as a proline. Made-up pages, their letters drawn in IBM Plex Sans (SIL OFL, src/assets/fonts).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "opentype.js/dist/opentype.mjs";
import { figureLabels } from "../../ui/features/Workspace/utils/figures";
import type { FigurePath, PathStep } from "./drawn";
import { glyphShape, type GlyphShape } from "./glyphs";
import { LETTERS } from "./letters";
import { readFigure } from "./read";
import { readDrawnLabel, structureOf } from "./structure";

const PLEX = (() => {
  const b = readFileSync(new URL("../../assets/fonts/IBMPlexSans-Regular.ttf", import.meta.url));
  return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
})();
type F = typeof PLEX;
const cap = (f: F) => (f.tables.os2?.sCapHeight ?? 700) / f.unitsPerEm;
type P = { x: number; y: number };
function parts(f: F, c: string, x: number, y: number, size: number): P[][] {
  const out: P[][] = []; let last: P = { x, y };
  for (const k of f.charToGlyph(c === "-" ? "\u2212" : c).getPath(x, y, size).commands as { type: string; x: number; y: number; x1: number; y1: number; x2: number; y2: number }[]) {
    if (k.type === "M") out.push([(last = { x: k.x, y: k.y })]);
    else if (k.type === "L") out[out.length - 1].push((last = { x: k.x, y: k.y }));
    else if (k.type !== "Z") { const from = last; for (let i = 1; i <= 6; i++) { const t = i / 6, u = 1 - t; out[out.length - 1].push(k.type === "Q" ? { x: u * u * from.x + 2 * u * t * k.x1 + t * t * k.x, y: u * u * from.y + 2 * u * t * k.y1 + t * t * k.y } : { x: u ** 3 * from.x + 3 * u * u * t * k.x1 + 3 * u * t * t * k.x2 + t ** 3 * k.x, y: u ** 3 * from.y + 3 * u * u * t * k.y1 + 3 * u * t * t * k.y2 + t ** 3 * k.y }); } last = { x: k.x, y: k.y }; }
  }
  return out.filter((q) => q.length > 2);
}
/** ^n: raised, _2: lowered; each for the one letter after it. */
function word(f: F, text: string, x: number, y: number, size: number, right: boolean): FigurePath[] {
  const cs: { c: string; s: number; up: number }[] = [];
  for (let i = 0; i < text.length; i++) { const m = text[i]; if (m === "^" || m === "_") cs.push({ c: text[++i], s: 0.7, up: m === "^" ? 0.35 : -0.15 }); else cs.push({ c: m, s: 1, up: 0 }); }
  const adv = (c: string, s: number) => (f.charToGlyph(c).advanceWidth! / f.unitsPerEm) * size * s;
  let left = right ? x : x - cs.reduce((n, l) => n + adv(l.c, l.s), 0);
  return cs.map((l) => { const p = parts(f, l.c, left, y - l.up * size, size * l.s); left += adv(l.c, l.s); return { fill: "#000000ff", stroke: null, width: 0, d: p.flatMap((q): PathStep[] => [...q.map((r, i): PathStep => [i ? "L" : "M", r.x, r.y]), ["Z"] as PathStep]) }; });
}
const stroke = (a: [number, number], b: [number, number]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [["M", ...a], ["L", ...b]] });
const shape = (c: string, as = c, wide = 1): GlyphShape => glyphShape(as, parts(PLEX, c, 0, 0, 1).map((q) => q.map((p) => ({ x: p.x * wide, y: p.y }))), cap(PLEX));
const KNOWN = [...LETTERS].map((c) => shape(c));
const without = (...gone: string[]) => KNOWN.filter((k) => !gone.includes(k.c));
/** What is read at the end of a chain where `text` is written, right of its bond or left of it: its element or group, and what is said of it. */
function read(text: string, known = KNOWN, right = true) {
  const s = right ? 1 : -1;
  const at = (dx: number) => 200 + s * dx;
  const y = 100 + (cap(PLEX) * 10) / 2;
  const drawn = { width: 400, height: 200, letters: [], images: [], paths: [stroke([at(-25), 100], [at(-12.5), 107]), stroke([at(-12.5), 107], [at(-1), 100.6]), ...word(PLEX, text, at(0.6), y, 10, right), ...word(PLEX, "OH", at(-25.6), y, 10, !right)] };
  const r = readFigure(drawn as never, (l) => !!figureLabels(l), known);
  const i = r.atoms.reduce((b, a, k) => (s * (a.x - 200) > s * (r.atoms[b].x - 200) ? k : b), 0);
  const a = structureOf(r, figureLabels).atoms[i];
  return { el: a.el.replace(/\W/g, ""), said: a.unsure ?? [] };
}

describe("the R of what a compound varies by", () => {
  it("drawn as a shape stays the R that is printed, on either side of its bond: no phosphorus, boron or fluorine it is as near to", () => {
    for (const right of [true, false]) for (const [text, el] of [["R", "R"], ["OR", "OR"], ["CO_2R", "CO2R"], ["NHR", "NHR"], ["NR_2", "NR2"], ["SR", "SR"]]) expect([text, right, read(text, KNOWN, right).el]).toEqual([text, right, el]);
    expect(read("R").said.join(" ")).toContain('"R" was not read as an element or a group');
  });

  it("is said to be as near to a letter it can hardly be told from; and a potassium, which is drawn far less often, to be as near to an R", () => {
    // (a B no other than its R in shape: as near)
    const twins = [...without("B"), shape("R", "B", 1.001)];
    expect(read("R", twins).el).toMatch(/^[RB]$/);
    expect(read("R", twins).said.join(" ")).toMatch(/as near to "[RB]"/);
    // (a typeface whose R is read as a K)
    const k = [...without("R", "K"), shape("R", "K"), shape("R", "R", 1.25)];
    expect(read("R", k).el).toBe("K");
    expect(read("R", k).said.join(" ")).toContain('read as "K", as near to "R"');
  });
});

describe("a propyl whose n is as round as an o", () => {
  // (a small n as a print runs it together: the o's shape is nearer to it than the n's own)
  const round = [...without("n", "o"), shape("n", "o"), shape("n", "n", 1.06)];
  it("raised is a propyl, after its Pr and before it, and is to be checked", () => {
    for (const right of [true, false]) for (const text of ["Pr^n", "^nPr"]) {
      const got = read(text, round, right);
      expect([text, right, got.el, got.said.some((x) => x.startsWith("Its letters are drawn as shapes: read as"))]).toEqual([text, right, "nPr", true]);
    }
  });
  it("raised before its Pr is no propoxy either, where an O is nearer to its shape than an n", () => {
    const rounder = [...without("n", "o", "O"), shape("n", "o"), shape("n", "O", 1.03), shape("n", "n", 1.2)];
    for (const right of [true, false]) expect(read("^nPr", rounder, right).el).toBe("nPr");
  });
  it("on the line after Pr is the proline that is printed", () => {
    expect(read("Prn", round).el).toBe("Pro");
  });
  it("before a Pr is never turned round into a proline; the name as it is printed is one", () => {
    expect(readDrawnLabel("oPr", figureLabels, true, true).read).toBe(false);
    expect(readDrawnLabel("Pro", figureLabels, true, true)).toMatchObject({ read: true });
  });
});
