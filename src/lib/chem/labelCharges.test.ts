// Held beside wholeIonLabel.test.ts and layout2d.test.ts: a charge of one written in a label (BF4-, NMe3+) drawn as an atom's is, a sign in
// a circle where the style circles charges, off the bonds; one of two or more, and any in a style without circles, set raised as before.
import { describe, expect, it } from "vitest";
import { chargeOfOne, labelRuns } from "./abbreviations";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";
import { captionRuns } from "./captions";
import { buildTextLabels, isTail, labelHulls, labelSetOf, layoutMolecule, markCircle, markExtent, placeLabel, type Atom, type Bond, type LayoutOptions, type TextItem } from "./layout2d";

const minus = "\u2212";
const opts = (circleCharges = true): LayoutOptions => ({ ...acsWorldOptions([], [], { units: "world" }), circleCharges });
/** A label at the end of one bond that comes in from `deg`, the carbon's way from it; alone where none is given. */
const drawn = (at: Partial<Atom>, deg: number | null, circles = true): TextItem[] => {
  const atoms = [{ id: 1, x: 0, y: 0, ...at }, ...(deg === null ? [] : [{ id: 2, x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180), el: "C" }])] as Atom[];
  const bonds: Bond[] = deg === null ? [] : [{ a1: 0, a2: 1, order: 1 }];
  return buildTextLabels(atoms, opts(circles), bonds).filter((t) => t.atom === 0 || t.markOf === 0);
};
/** Its letters as one line: counts after "_", raised after "^", a sign in its circle in round brackets of its own. */
const said = (ts: readonly TextItem[]) => ts.map((t) => (t.beside ? "beside " : "") + t.runs!.map((r) => (r.mark ? `{${r.text}}` : r.sup ? `^${r.text}` : r.sub ? `_${r.text}` : r.text)).join("")).join(" ");

const ONE = ["BF4-", "PF6-", "SbF6-", "NMe3+", "CO2-", "SO3-", "OSO3-", "N2+", "NEt3+", "PPh3+", "SMe2+", "CH2NMe3+", "CH2SO3-", "B(C6F5)4-", "[Cu(MeCN)4]+", "[PF6]-", "Nu-", "E+", "C60-", "CO2 -"];
const MORE = ["SO4 2-", "SO42-", "PO43-", "PO3(2-)", "[SiF6]2-", "[Fe(CN)6]4-", "PdL2 2+", "Fe3+", "M2+", "Ln3+", "SO4--", "SO4^2-"];

describe("a charge of one in a label", () => {
  it.each(ONE)("%s has its sign in a circle, wherever its bond is, and raised and plain in a style without circles", (el) => {
    expect(chargeOfOne(el)).toBe(true);
    for (const deg of [null, 180, 0, 90, 150, 30, -30]) {
      const [on, off] = [drawn({ el }, deg), drawn({ el }, deg, false)];
      const marks = on.flatMap((t) => t.runs!.filter((r) => r.mark));
      expect(marks, `${el} at ${deg}`).toEqual([{ text: /\+$/.test(el) ? "+" : minus, mark: "charge" }]);
      expect(on.flatMap((t) => t.runs!.filter((r) => r.sup))).toEqual([]);
      expect(off.flatMap((t) => t.runs!.filter((r) => r.mark))).toEqual([]);
      expect(off.flatMap((t) => t.runs!.filter((r) => r.sup)).map((r) => r.text)).toEqual([marks[0].text]);
      // (the same letters either way)
      const letters = (ts: readonly TextItem[]) => ts.flatMap((t) => t.runs!.filter((r) => !r.mark && !r.sup).map((r) => r.text)).join("");
      expect(letters(on)).toBe(letters(off));
    }
  });

  it.each(MORE)("%s is of more than one: no circle", (el) => {
    expect(chargeOfOne(el)).toBe(false);
    for (const deg of [null, 180, 0]) expect(said(drawn({ el }, deg)), `${el} at ${deg}`).toBe(said(drawn({ el }, deg, false)));
  });

  it("is circled within the label's brackets too: CH(NH3+)CO2-, a zwitterion of two circles", () => {
    expect(said(drawn({ el: "CH(NH3+)CO2-" }, 180))).toBe(`CH(NH_3{+})CO_2{${minus}}`);
    expect(said(drawn({ el: "CH(NH3+)CO2-" }, 180, false))).toBe(`CH(NH_3+)CO_2^${minus}`);
  });

  it("circles each of one of ions side by side, NMe3+ Cl-, and leaves plain a sign that ends words with another on their line and nothing between", () => {
    expect(said(drawn({ el: "NMe3+ Cl-" }, 180))).toBe(`NMe_3{+} Cl{${minus}}`);
    expect(said(drawn({ el: "NMe3+ Cl-" }, 180, false))).toBe(`NMe_3^+ Cl^${minus}`);
    for (const el of ["NMe3+Cl-", "CO2-Na+"]) expect(said(drawn({ el }, 180)), el).toBe(said(drawn({ el }, 180, false)));
  });

  it("has the size, the height and the circle of an atom's: NMe3+ typed is NMe3 with its charge set, and NH3+'s sign is as high", () => {
    const place = (at: Partial<Atom>) => {
      const run = placeLabel(drawn(at, 180)[0], opts().fontPx, labelSetOf(opts())).find((r) => r.mark)!;
      return { ...markCircle(run), size: run.size };
    };
    const [typed, atoms] = [place({ el: "NMe3+" }), place({ el: "N", charge: 1 })];
    expect(typed.r).toBe(atoms.r);
    expect(typed.size).toBe(atoms.size);
    expect(typed.c.y).toBe(atoms.c.y);
    for (const [el, bare, charge] of [["NMe3+", "NMe3", 1], ["PPh3+", "PPh3", 1], ["SO3-", "SO3", -1], ["CO2-", "CO2", -1], ["OSO3-", "OSO3", -1], ["CH2NMe3+", "CH2NMe3", 1], ["CH2SO3-", "CH2SO3", -1]] as const)
      for (let deg = 0; deg < 360; deg += 15) expect(drawn({ el }, deg).map(({ runs, x, y, beside }) => ({ runs, x, y, beside })), `${el} at ${deg}`).toEqual(drawn({ el: bare, charge }, deg).map(({ runs, x, y, beside }) => ({ runs, x, y, beside })));
  });

  it("stands where a hand put it, as an atom's does, in a circle or plain", () => {
    const [plain] = drawn({ el: "NMe3+", chargeAt: { x: 0, y: 1.2 } }, 180, false).filter((t) => t.beside);
    expect([plain.x, plain.y, plain.runs]).toEqual([0, 1.2 * opts().fontPx, [{ text: "+", sup: true }]]);
    const [typed] = drawn({ el: "NMe3+", chargeAt: { x: 0, y: 1.2 } }, 180).filter((t) => t.beside);
    expect([typed.x, typed.y, typed.runs]).toEqual([0, 1.2 * opts().fontPx, [{ text: "+", mark: "charge" }]]);
  });

  it("in a style without circles too is on no line of its bond, at any of 24 turns: NMe3+, and Me3N+ typed so", () => {
    for (const el of ["NMe3+", "Me3N+", "CO2-", "SO3-", "N2+", "OSO3-", "CH2NMe3+", "NMe3+ Cl-"])
      for (let deg = 0; deg < 360; deg += 15) {
        const dir = { x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) };
        const signs = drawn({ el }, deg, false).flatMap((t) => placeLabel(t, opts().fontPx, labelSetOf(opts())).filter((_, k) => t.runs![k].sup && !t.runs![k].part));
        expect(signs, `${el} at ${deg}`).toHaveLength(1);
        // (the sign's ink, as wide as it is, off the line from the atom out)
        const { x, y, halfW } = markExtent(signs, labelSetOf(opts()));
        const along = Math.min(L, Math.max(0, x * dir.x + y * dir.y));
        expect(Math.hypot(x - along * dir.x, y - along * dir.y), `${el} at ${deg}`).toBeGreaterThan(halfW + opts().lineWidthPx / 2);
      }
  });

  it("a sign no hand moves is of the label's own letters, which a bond stops short of: SO42-'s, PO3(2-)'s, the chloride's of NMe3+ Cl-", () => {
    for (const circles of [true, false])
      for (const deg of [0, 180]) {
        const raised = (el: string) => drawn({ el }, deg, circles).flatMap((t) => t.runs!.filter((r) => r.sup || r.mark).map((r) => [r.text, !!r.part]));
        for (const el of ["SO42-", "PO3(2-)", "[SiF6]2-", "PO32-"]) expect(raised(el), `${el} ${circles} ${deg}`).toEqual([[expect.stringMatching(/2/), true]]);
        expect(raised("NMe3+ Cl-").sort()).toEqual([["+", false], [minus, true]]);
        expect(raised("NMe3+")).toEqual([["+", false]]);
        // (so nothing of it is taken hold of: what is, is what `isTail` says)
        for (const t of drawn({ el: "SO42-" }, deg, circles)) expect(t.runs!.some((_, k) => isTail(t.runs!, k, t.anchorRun ?? 0))).toBe(false);
      }
  });

  it("is on no line of its bond, at any turn of it", () => {
    for (const el of ["NMe3+", "CO2-", "SO3-", "N2+", "OSO3-", "CH2NMe3+"])
      for (let deg = 0; deg < 360; deg += 15) {
        const atoms = [{ id: 1, x: 0, y: 0, el }, { id: 2, x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180), el: "C" }] as Atom[];
        const [dx, dy] = [atoms[1].x / L, atoms[1].y / L];
        for (const t of buildTextLabels(atoms, opts(), [{ a1: 0, a2: 1, order: 1 }])) for (const run of placeLabel(t, opts().fontPx, labelSetOf(opts()))) {
          if (!run.mark) continue;
          const { c, r } = markCircle(run);
          const along = Math.min(L, Math.max(0, c.x * dx + c.y * dy));
          expect(Math.hypot(c.x - along * dx, c.y - along * dy) - r, `${el} at ${deg}`).toBeGreaterThan(opts().lineWidthPx / 2);
        }
      }
  });

  it("is drawn with the drawing's lines, a minus one line and a plus two, its circle round it, and counted in the label's room", () => {
    const signs = (el: string, circles = true) => {
      const l = layoutMolecule([{ id: 1, x: 0, y: 0, el } as Atom], [], opts(circles), 40);
      return { lines: l.lines.length, ring: l.polys.length, right: l.bounds.max.x };
    };
    const [on, off] = [signs("BF4-"), signs("BF4-", false)];
    expect([on.lines, on.ring]).toEqual([1, 40]);
    expect([off.lines, off.ring]).toEqual([0, 0]);
    expect(signs("NMe4+").lines).toBe(2);
    expect(on.right).toBeGreaterThan(off.right);
    // (the circle is ink of the label's: what keeps clear of the label keeps clear of it)
    const t = drawn({ el: "BF4-" }, null)[0];
    const { c, r } = markCircle(placeLabel(t, opts().fontPx, labelSetOf(opts())).find((run) => run.mark)!);
    expect(Math.max(...labelHulls(t, opts().fontPx, labelSetOf(opts())).flat().map((p) => p.x))).toBeCloseTo(c.x + r, 9);
  });

  it("is a text's sign as before in words: over an arrow, on the page, in a table, in a name", () => {
    for (const el of ["BF4-", "NMe3+", "CO2-"]) {
      expect(labelRuns(el).some((r) => r.mark)).toBe(false);
      expect(captionRuns(el).some((r) => r.mark)).toBe(false);
      expect(captionRuns(el).slice(-1)[0]).toMatchObject({ sup: true });
    }
  });
});
