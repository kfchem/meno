// A charge of one written in a label, wherever its drawing goes: NMe3+ typed and NMe3 with its charge set at it are one drawing on the page,
// as SVG (print's, a slide's and a thumbnail's too) and as a metafile, and as one structure becomes another; its sign is drawn, no letter.
import { describe, expect, it } from "vitest";
import { layoutEmf } from "../../../lib/chem/emf";
import { NOMINAL_BOND_LENGTH as L } from "../../../lib/chem/acs";
import { buildTextLabels, isTail, labelHulls, labelSetOf, markCircle, markExtent, placeLabel, type Atom, type LayoutOptions } from "../../../lib/chem/layout2d";
import { MENO, STYLE_PRESETS, styleOf, type DrawingStyle } from "../../../lib/chem/style";
import { drawingLayout, drawingSvg } from "./fileActions";
import { editorLayoutOptions } from "./layoutOptions";
import type { Model } from "./store/types";
import { becomingOf, drawnAt } from "./utils/becoming";

const NONE = { aromaticRings: new Set(), ringFills: [], relations: [], arrows: [], texts: [] } as unknown as Parameters<typeof drawingSvg>[1];
const PLAIN: DrawingStyle = { ...MENO, chargeCircles: "none" };
/** Two carbons and a label on the second, the bond to it leaving it to the right and down, or to the left. */
const chain = (label: { el: string; charge?: number }, way: 1 | -1 = 1, more = 0): Model => ({
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, ...label },
    { id: 2, x: way * L * 0.866, y: -L / 2, r: 0.9, el: "C" },
    { id: 3, x: way * L * 1.732, y: more, r: 0.9, el: more ? "O" : "C" },
  ],
  bonds: [{ id: 11, a: 1, b: 2, order: 1 }, { id: 12, a: 2, b: 3, order: 1 }],
}) as Model;
/** How far `c` is from a letter's outline; 0 in it. */
const distance = (c: { x: number; y: number }, hull: readonly { x: number; y: number }[]) => {
  const sides = hull.map((p, k) => {
    const q = hull[(k + 1) % hull.length];
    const d = { x: q.x - p.x, y: q.y - p.y };
    const t = Math.min(1, Math.max(0, ((c.x - p.x) * d.x + (c.y - p.y) * d.y) / (d.x * d.x + d.y * d.y || 1)));
    return { off: Math.hypot(c.x - p.x - t * d.x, c.y - p.y - t * d.y), side: Math.sign(d.x * (c.y - p.y) - d.y * (c.x - p.x)) };
  });
  return new Set(sides.map((s) => s.side).filter(Boolean)).size === 1 ? 0 : Math.min(...sides.map((s) => s.off));
};
const emf = (m: Model, style = MENO) => {
  const { layout, opts } = drawingLayout(m, NONE, style);
  return layoutEmf(layout, opts).emf;
};

describe("a sign that has no room at its label's upper right", () => {
  const cases = STYLE_PRESETS.flatMap((p) => ["circles", "none"].map((chargeCircles) => [p.id, chargeCircles] as const));
  it.each(cases)("stands as near its atom as it is clear, whatever the label says after it: %s, charges in %s, the bond at 24 turns", (preset, chargeCircles) => {
    const opts: LayoutOptions = { ...editorLayoutOptions(styleOf({ preset, changes: {} })), circleCharges: chargeCircles !== "none" };
    const set = labelSetOf(opts);
    const em = opts.fontPx;
    /** The sign's middle and half width, whether it stands beside the label, and how far it is off the letters and off the bond's line. */
    const sign = (label: { el: string; charge?: number }, deg: number) => {
      const to = { x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) };
      const items = buildTextLabels([{ id: 1, x: 0, y: 0, ...label }, { id: 2, ...to, el: "C" }] as Atom[], opts, [{ a1: 0, a2: 1, order: 1 }]).filter((t) => t.atom === 0 || t.markOf === 0);
      const own = items.find((t) => t.beside) ?? items[0];
      const [placed] = placeLabel(own, em, set).filter((_, k) => own.beside || isTail(own.runs!, k, own.anchorRun ?? 0));
      const { c, r } = placed.mark ? markCircle(placed) : { c: markExtent([placed], set), r: markExtent([placed], set).halfW };
      const letters = Math.min(...labelHulls(items.find((t) => !t.beside)!, em, set, false).map((h) => distance(c, h))) - r;
      const along = Math.min(L, Math.max(0, (c.x * to.x + c.y * to.y) / L));
      return { beside: !!own.beside, x: c.x, y: c.y, out: Math.hypot(c.x, c.y), letters, bond: Math.hypot(c.x - (along * to.x) / L, c.y - (along * to.y) / L) - r - opts.lineWidthPx / 2 };
    };
    for (let deg = 0; deg < 360; deg += 15) {
      const [own, ...rest] = [{ el: "N", charge: 1 }, { el: "NMe3+" }, { el: "NMe3+ Cl-" }, { el: "Cl- Me3N+" }].map((label) => sign(label, deg));
      for (const s of [own, ...rest]) {
        expect(s.letters, `letters at ${deg}`).toBeGreaterThan(0.05 * em);
        expect(s.bond, `bond at ${deg}`).toBeGreaterThan(0.05 * em);
        // (within an em of its atom: over the N's shoulder)
        if (s.beside) expect(s.out, `out at ${deg}`).toBeLessThan(0.85 * em);
      }
      for (const s of rest) {
        expect(s.beside).toBe(own.beside);
        if (own.beside) expect([s.x, s.y], `at ${deg}`).toEqual([expect.closeTo(own.x, 9), expect.closeTo(own.y, 9)]);
      }
    }
    // (with the bond to the upper right it is beside: over the N)
    expect([30, 45].map((deg) => sign({ el: "NMe3+ Cl-" }, deg).beside)).toEqual([true, true]);
  });
});

describe("a label's charge of one, wherever the drawing goes", () => {
  it.each([["NMe3+", "NMe3", 1], ["CO2-", "CO2", -1], ["SO3-", "SO3", -1], ["OSO3-", "OSO3", -1], ["CH2NMe3+", "CH2NMe3", 1]] as const)("%s typed is drawn as %s with its charge set at it: the page's layout, SVG and metafile, at either end of a bond", (typed, bare, charge) => {
    for (const way of [1, -1] as const) {
      const [a, b] = [chain({ el: typed }, way), chain({ el: bare, charge }, way)];
      expect(drawingSvg(a, NONE, MENO)).toBe(drawingSvg(b, NONE, MENO));
      expect(Buffer.from(emf(a)).equals(Buffer.from(emf(b)))).toBe(true);
    }
  });

  it("is a circle and lines in SVG and in a metafile, no letter; a letter again in a style without circles", () => {
    const m = { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "BF4-" }], bonds: [] } as unknown as Model;
    const minus = /\u2212/;
    const letters = (style: DrawingStyle) => drawingLayout(m, NONE, style).layout.texts.flatMap((t) => t.runs!.filter((r) => !r.mark).map((r) => r.text)).join("");
    expect(letters(MENO)).toBe("BF4");
    expect(letters(PLAIN)).toBe("BF4\u2212");
    expect(minus.test(drawingSvg(m, NONE, MENO).replace(/aria-label="[^"]*"|<(title|desc)>.*?<\/\1>/g, ""))).toBe(false);
    expect(minus.test(drawingSvg(m, NONE, PLAIN))).toBe(true);
    const utf16 = (b: Uint8Array) => Buffer.from(b).includes(Buffer.from("\u2212", "utf16le"));
    expect(utf16(emf(m))).toBe(false);
    expect(utf16(emf(m, PLAIN))).toBe(true);
  });

  it("goes with its own atom as one structure becomes another, however far from it it stands, and is there at every moment", () => {
    const opts = editorLayoutOptions(MENO);
    // (the label's far end is nearer nothing else: its sign some four letters from its atom)
    const [a, b] = [chain({ el: "CH2CH2NMe3+" }, -1), chain({ el: "CH2CH2NMe3+" }, -1, L)];
    const w = becomingOf(a, { ...b, atoms: b.atoms.map((p) => ({ ...p, x: p.x + 3, y: p.y + 1 })) }, opts, 40);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const lines = drawnAt(w, t, t).filter((d) => "line" in d.ink && d.a && "atom" in d.a);
      const sign = lines.flatMap((d) => ("line" in d.ink && d.strength > 0.99 ? [d.ink.line] : []));
      expect(sign, `${t}`).toHaveLength(2);
      const text = drawnAt(w, t, t).flatMap((d) => ("text" in d.ink && d.ink.text.text.startsWith("CH2CH2") ? [d.ink.text] : []))[0];
      const at = { x: (sign[0].x1 + sign[0].x2) / 2 - text.x, y: (sign[0].y1 + sign[0].y2) / 2 - text.y };
      if (t === 0) (w as { at0?: typeof at }).at0 = at;
      const was = (w as unknown as { at0: typeof at }).at0;
      expect(Math.hypot(at.x - was.x, at.y - was.y), `${t}`).toBeLessThan(1e-9);
    }
  });
});
