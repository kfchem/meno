import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { labelSetOf } from "../../../lib/chem/layout2d";
import { captionPlace, wordsSet } from "../../../lib/chem/captions";
import { STYLE_PRESETS, styleOf, type StyleChoice } from "../../../lib/chem/style";
import { inkBox } from "./conversation/change";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "./document";
import { bondPtOf, labelPtOf, pointOfStyle, restyledDocument } from "./restyle";
import { frameOfPaper } from "./presenting/printFrames";
import type { Atom, Bond, Caption } from "./store/types";
import { arrowsAsLaid, wordsAsLaid } from "./utils/arrowWords";
import { captionBox } from "./utils/extent";
import { editorLayoutOptions } from "./layoutOptions";

type Box = { x0: number; y0: number; x1: number; y1: number };
const STYLES = STYLE_PRESETS.map((p): StyleChoice => ({ preset: p.id, changes: {} }));
const ACS = STYLES.find((s) => s.preset === "acs1996")!;
const NATURE = STYLES.find((s) => s.preset === "nature")!;
const WORDS = ["DMP (1.2 equiv)\nNaHCO3, CH2Cl2\n0 °C to rt, 2 h", "NBS (1.05 equiv)\nMeCN, -20 °C, 1 h", "ArB(OH)2, K2CO3\nPd(dppf)Cl2, 80 °C", "NaBH4\nMeOH"];
/** From an arrow's end to the structure beside it, and between two structures of a row, in bonds. */
const GAP = 0.4;

/**
 * A scheme of four rows as one is drawn in `style`: in each row three rings
 * with labels either side, an arrow between each two as long as its words
 * and half a bond more at either end, words over and a yield under it, a
 * number under each ring, a "+" at the row's end; a title in a size of its
 * own; all on an A4 print frame.
 */
function scheme(style: StyleChoice): WorkspaceDocument {
  const drawing = styleOf(style);
  const opts = editorLayoutOptions(drawing);
  const atoms: Atom[] = [];
  const bonds: Bond[] = [];
  const doc = { ...emptyWorkspaceDocument(), style, arrows: [] as WorkspaceDocument["arrows"], pluses: [] as WorkspaceDocument["pluses"], captions: [] as Caption[] };
  let id = 0;
  const words = (c: Omit<Caption, "id">) => doc.captions.push({ id: ++id, ...c } as Caption);
  for (let row = 0; row < 4; row++) {
    const y = -row * 7 * L;
    let x = 0;
    for (let ring = 0; ring < 3; ring++) {
      const first = atoms.length;
      const put = (el: string, dx: number, dy: number) => atoms.push({ id: ++id, el, x: dx * L, y: y + dy * L } as Atom);
      for (let i = 0; i < 6; i++) put("C", Math.cos((i * Math.PI) / 3 + Math.PI / 6), Math.sin((i * Math.PI) / 3 + Math.PI / 6));
      put("O", Math.cos(Math.PI / 6) * 2, 1);
      put(ring % 2 ? "Br" : "N", -Math.cos(Math.PI / 6) * 2, 1);
      const mine = atoms.slice(first);
      const lines: Bond[] = [0, 1, 2, 3, 4, 5].map((i) => ({ id: ++id, a: mine[i].id, b: mine[(i + 1) % 6].id, order: i % 2 ? 2 : 1 }) as Bond);
      lines.push({ id: ++id, a: mine[0].id, b: mine[6].id, order: 1 } as Bond, { id: ++id, a: mine[2].id, b: mine[7].id, order: 1 } as Bond);
      bonds.push(...lines);
      const box = inkBox({ atoms: mine, bonds: lines }, drawing);
      const dx = x - box.x0;
      mine.forEach((a, i) => (atoms[first + i] = { ...a, x: a.x + dx }));
      words({ x: x + (box.x1 - box.x0) / 2, y: y - 2.2 * L, text: String(row * 3 + ring + 1) });
      x += box.x1 - box.x0 + GAP * L;
      if (ring === 2) {
        doc.pluses.push({ id: ++id, x: x + 0.6 * L, y });
        continue;
      }
      const text = WORDS[(row + ring) % 4];
      const { halfW, halfH } = wordsSet({ x: 0, y: 0, text }, opts, labelSetOf(opts));
      const length = 2 * halfW + 0.4 * L;
      const arrow = { id: ++id, x: x + length / 2, y, angle: 0, length };
      doc.arrows.push(arrow);
      words({ x: arrow.x, y: y + halfH + 0.3 * L, text, arrow: arrow.id });
      words({ x: arrow.x, y: y - 0.7 * L, text: `${90 - row}%`, arrow: arrow.id });
      x += length + GAP * L;
    }
  }
  words({ x: 15 * L, y: 4 * L, text: "Scheme 1. A made-up route", size: labelPtOf(style) * 1.5 });
  return { ...doc, model: { atoms, bonds }, slides: [{ id: 1, ...frameOfPaper({ size: "a4" }, { x: 15 * L, y: -20 * L }, pointOfStyle(style)) }] };
}

/** Every structure, arrow, "+" and words of a page, by its box as it is drawn. */
function boxesOf(d: WorkspaceDocument): Map<string, Box> {
  const opts = editorLayoutOptions(styleOf(d.style));
  const out = new Map<string, Box>();
  for (let i = 0; i < d.model.atoms.length; i += 8) {
    const mine = d.model.atoms.slice(i, i + 8);
    const ids = new Set(mine.map((a) => a.id));
    out.set(`structure ${i / 8}`, inkBox({ atoms: mine, bonds: d.model.bonds.filter((b) => ids.has(b.a)) }, styleOf(d.style)));
  }
  for (const a of d.arrows) out.set(`arrow ${a.id}`, { x0: a.x - a.length / 2, x1: a.x + a.length / 2, y0: a.y, y1: a.y });
  for (const p of d.pluses) out.set(`plus ${p.id}`, { x0: p.x - 0.3 * L, x1: p.x + 0.3 * L, y0: p.y - 0.3 * L, y1: p.y + 0.3 * L });
  for (const c of wordsAsLaid(d, opts)) out.set(`words ${c.id}`, captionBox(c, opts));
  return out;
}

/** The pairs of things that lie on one another. */
function overlaps(d: WorkspaceDocument): Set<string> {
  const all = [...boxesOf(d)];
  const out = new Set<string>();
  all.forEach(([p, a], i) => all.slice(i + 1).forEach(([q, b]) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 && out.add(`${p} | ${q}`)));
  return out;
}
const added = (before: Set<string>, now: Set<string>) => [...now].filter((p) => !before.has(p));

/** Every number of `a` within a billionth of `b`'s, all else the same. */
function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return a === b;
  const keys = Object.keys(b);
  return Object.keys(a).length === keys.length && keys.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

describe("a scheme of four rows, its page's style changed", () => {
  for (const from of STYLES)
    for (const to of STYLES)
      if (from !== to)
        it(`from ${from.preset} to ${to.preset}: nothing lies on what it did not before, and all is as it was on going back`, () => {
          const was = scheme(from);
          const now = restyledDocument(was, to);
          expect(added(overlaps(was), overlaps(now))).toEqual([]);
          // (its words not laid in more lines either: the same room for them)
          expect(boxesOf(now).size).toBe(boxesOf(was).size);
          expect(same(restyledDocument(now, from), was)).toBe(true);
        });

  it("prints every gap and arrow by the ratio its bonds print by, the same number of bonds long as before", () => {
    const [from, to] = [NATURE, ACS];
    const was = scheme(from);
    const now = restyledDocument(was, to);
    const inBonds = (d: WorkspaceDocument) => [...d.arrows.map((a) => a.length / L), ...d.arrows.flatMap((a) => d.model.atoms.map((p) => Math.hypot(a.x - p.x, a.y - p.y) / L)), ...d.captions!.flatMap((c) => d.arrows.map((a) => Math.hypot(c.x - a.x, c.y - a.y) / L))];
    expect(inBonds(now)).toEqual(inBonds(was));
    // (and in pt: 14.4 to Nature's 10.8)
    const ratio = bondPtOf(to) / bondPtOf(from);
    expect(ratio).toBeCloseTo(4 / 3, 6);
    expect(now.arrows[0].length / pointOfStyle(to) / (was.arrows[0].length / pointOfStyle(from))).toBeCloseTo(ratio, 9);
  });

  it("has its words by that ratio too - Nature's 6 pt, 8 pt in ACS 1996 - where the new labels' 10 pt would be longer than the arrows drawn to them", () => {
    const [from, to] = [NATURE, ACS];
    const was = scheme(from);
    const now = restyledDocument(was, to);
    const title = now.captions!.length - 1;
    now.captions!.forEach((c, i) => expect(c.size).toBeCloseTo(i === title ? 12 : 8, 6));
    const atLabels = { ...now, captions: now.captions!.map((c, i) => (i === title ? c : { ...c, size: undefined })) };
    const tooLong = (d: WorkspaceDocument) =>
      d.captions!.filter((c) => {
        const b = captionBox(c, editorLayoutOptions(styleOf(d.style)));
        return d.arrows.some((a) => a.id === c.arrow && b.x1 - b.x0 > a.length);
      }).length;
    expect([tooLong(was), tooLong(now)]).toEqual([0, 0]);
    expect(tooLong(atLabels)).toBeGreaterThan(0);
  });

  it("keeps its A4 frame as large as A4, the middle of its top edge where it lay on the scheme", () => {
    const was = scheme(NATURE);
    const now = restyledDocument(was, ACS);
    const [a, b] = [was.slides![0], now.slides![0]];
    expect(b.w / pointOfStyle(ACS)).toBeCloseTo((210 * 72) / 25.4, 6);
    expect(b.x).toBe(a.x);
    expect(b.y + b.h / 2).toBeCloseTo(a.y + a.h / 2, 9);
  });
});

/** Conditions of three steps: one longer than an arrow is drawn out for, on two lines, and two it is drawn out to. */
const STEPS = ["4-MeOC6H4CHO, KOH, EtOH, rt, 12 h", "H2O2, NaOH, 3 h", "Pd(OAc)2, PPh3, K2CO3, toluene, 110 °C"];
/** The gap on either side of each arrow, in bonds. */
const EVEN = 1.5;

/** A row of four rings in `style`, an arrow of three bonds between each two, drawn out for the conditions over it, and the same gap on either side of each as it is drawn. */
function row(style: StyleChoice): WorkspaceDocument {
  const drawing = styleOf(style);
  const opts = editorLayoutOptions(drawing);
  const doc = { ...emptyWorkspaceDocument(), style };
  let id = 0;
  const put = (x: number, text: string) => {
    const s = wordsSet({ x: 0, y: 0, text }, opts, labelSetOf(opts));
    const arrow = { id: ++id, x, y: 0, angle: 0, length: 3 * L };
    return { arrow, words: { id: ++id, text, ...captionPlace({ x, y: 0.1 }, { w: s.halfW, h: s.halfH }, [arrow], opts.fontPx) } as Caption };
  };
  const atoms: Atom[] = [];
  const bonds: Bond[] = [];
  const steps: ReturnType<typeof put>[] = [];
  let x = 0;
  for (const text of [...STEPS, null]) {
    const mine = [0, 1, 2, 3, 4, 5].map((i) => ({ id: ++id, el: "C", x: L * Math.cos((i * Math.PI) / 3 + Math.PI / 6), y: L * Math.sin((i * Math.PI) / 3 + Math.PI / 6) }) as Atom);
    const own = mine.map((a, i) => ({ id: ++id, a: a.id, b: mine[(i + 1) % 6].id, order: i % 2 ? 2 : 1 }) as Bond);
    const box = inkBox({ atoms: mine, bonds: own }, drawing);
    atoms.push(...mine.map((a) => ({ ...a, x: a.x + x - box.x0 })));
    bonds.push(...own);
    x += box.x1 - box.x0 + EVEN * L;
    if (text == null) break;
    // (as long as it is drawn with nothing beside it: the gap is more than the least one)
    const alone = put(0, text);
    const [{ length }] = arrowsAsLaid({ ...doc, arrows: [alone.arrow], captions: [alone.words] }, opts);
    steps.push(put(x + length / 2, text));
    x += length + EVEN * L;
  }
  return { ...doc, model: { atoms, bonds }, arrows: steps.map((s) => s.arrow), captions: steps.map((s) => s.words) };
}

/** A row's gaps from left to right, as it is drawn, in bonds; and its words' lines. */
function drawnRow(d: WorkspaceDocument): { gaps: number[]; breaks: (readonly number[] | undefined)[] } {
  const opts = editorLayoutOptions(styleOf(d.style));
  const ends = arrowsAsLaid(d, opts).map((a) => [a.x - a.length / 2, a.x + a.length / 2]);
  const rings = [0, 1, 2, 3].map((k) => inkBox({ atoms: d.model.atoms.slice(6 * k, 6 * k + 6), bonds: d.model.bonds.slice(6 * k, 6 * k + 6) }, styleOf(d.style)));
  return { gaps: ends.flatMap(([from, to], k) => [(from - rings[k].x1) / L, (rings[k + 1].x0 - to) / L]), breaks: wordsAsLaid(d, opts).map((c) => c.breaks) };
}

describe("a row with even gaps, its page's style changed", () => {
  for (const from of STYLES)
    for (const to of STYLES)
      if (from !== to)
        it(`from ${from.preset} to ${to.preset}: the gaps are the same number of bonds, the words in the lines they were in`, () => {
          const was = drawnRow(row(from));
          const now = drawnRow(restyledDocument(row(from), to));
          expect(was.breaks.map((b) => b?.length ?? 0)).toEqual([1, 0, 1]);
          was.gaps.forEach((g) => expect(g).toBeCloseTo(EVEN, 6));
          expect(now.breaks).toEqual(was.breaks);
          // (IBM Plex Sans, Meno's and Slides', is a little narrower than the others' typeface: words set in one that is wider or narrower have their arrow as long as they are; and the bonds' width is the style's)
          const near = styleOf(from).fontFamily === styleOf(to).fontFamily ? 0.02 : 0.15;
          now.gaps.forEach((g) => expect(Math.abs(g - EVEN)).toBeLessThan(near));
        });
});
