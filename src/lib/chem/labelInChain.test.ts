/**
 * A label written in the middle of a chain (./layout2d `buildTextLabels`): an atom with what it carries - CHPh, CMe2, CO2Me - keeps its symbol on
 * its atom, and where its row would lie over the chain's next bond the rest stands on a line of its own, under the symbol in a valley and over it
 * at a peak, as a CH2's H do (IUPAC GR-2.1.7). Known answer: no letter lies on a line drawn, in any of the styles.
 */
import { describe, expect, it } from "vitest";
import { buildTextLabels, labelHulls, labelSetOf, layoutMolecule, placeLabel, rowsOf, type Atom, type Bond, type LayoutOptions } from "./layout2d";
import { NOMINAL_BOND_LENGTH as L } from "./acs";
import { insidePolygon } from "../layout/geometry";
import { twoLineBoxes } from "../layout/names";
import { labelRows } from "./layoutStructures";
import { layoutOptionsFor, STYLE_PRESETS } from "./style";

type Drawn = { atoms: Atom[]; bonds: Bond[] };
/** A zigzag of five atoms, the label in its middle: in a valley, or at a peak. */
const chain = (el: string, peak: boolean): Drawn => ({
  atoms: [0, 1, 2, 3, 4].map((i) => ({ id: i + 1, x: (i - 2) * L * Math.cos(Math.PI / 6), y: i % 2 ? (peak ? -L / 2 : L / 2) : 0, el: i === 2 ? el : "C" })),
  bonds: [0, 1, 2, 3].map((i) => ({ a1: i, a2: i + 1, order: 1 })),
});
/** A six-membered ring, the label at its foot; `beside`, a methyl on the atom at its right. */
const ring = (el: string, beside = false): Drawn => {
  const at = (deg: number) => ({ x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) });
  const atoms: Atom[] = [0, 1, 2, 3, 4, 5].map((i) => ({ id: i + 1, ...at(60 * i - 90), el: i ? "C" : el }));
  const bonds: Bond[] = [0, 1, 2, 3, 4, 5].map((i) => ({ a1: i, a2: (i + 1) % 6, order: 1 }));
  if (!beside) return { atoms, bonds };
  return { atoms: [...atoms, { id: 7, x: atoms[1].x * 2, y: atoms[1].y - L / 2, el: "C" }], bonds: [...bonds, { a1: 1, a2: 6, order: 1 }] };
};
const labelOf = (d: Drawn, el: string, o: LayoutOptions) => {
  const i = d.atoms.findIndex((a) => a.el === el);
  return buildTextLabels(d.atoms, o, d.bonds).find((t) => t.atom === i)!;
};
/** The letters of the label `el` a line of the drawing runs over: any but the near ends of its own bonds, which may touch them where a third of the bond is seen. */
const lettersMet = (d: Drawn, el: string, o: LayoutOptions): number => {
  const at = d.atoms.find((a) => a.el === el)!;
  const l = layoutMolecule(d.atoms, d.bonds, o, 40);
  const points = l.lines.flatMap((s) => Array.from({ length: 81 }, (_, k) => ({ x: s.x1 + ((s.x2 - s.x1) * k) / 80, y: s.y1 + ((s.y2 - s.y1) * k) / 80 }))).filter((p) => Math.hypot(p.x - at.x, p.y - at.y) > (5 / 6) * L);
  return l.texts.flatMap((t) => labelHulls(t, o.fontPx, labelSetOf(o)).map((hull) => hull.map((p) => ({ x: p.x + t.x, y: p.y + t.y })))).filter((hull) => points.some((p) => insidePolygon(p, hull))).length;
};
/** A label as it is set, line by line. */
const lines = (d: Drawn, el: string, o: LayoutOptions): string[] => {
  const runs = placeLabel(labelOf(d, el, o), o.fontPx, labelSetOf(o));
  const rows: { y: number; text: string }[] = [];
  for (const r of runs) {
    const row = rows.find((q) => Math.abs(q.y - r.y) < 0.4 * o.fontPx);
    if (row) row.text += r.text;
    else rows.push({ y: r.y, text: r.text });
  }
  return rows.sort((p, q) => q.y - p.y).map((r) => r.text);
};

const STYLES = STYLE_PRESETS.map((p) => [p.id, layoutOptionsFor(p.style, L)] as const);
const ATOMS_WITH = ["CHPh", "CHOMe", "CHCO2Me", "CMe2", "CF2", "SiMe2", "NBoc", "NiPr", "NMe", "SO2", "CO", "CHOH", "CO2Me", "PPh3Br"];

describe("a label in the middle of a chain", () => {
  it.each(STYLES)("lies clear of the chain's bonds in %s, in a valley and at a peak, its symbol on its atom", (_, o) => {
    for (const el of ATOMS_WITH)
      for (const peak of [false, true]) {
        const d = chain(el, peak);
        expect(lettersMet(d, el, o), `${el} ${peak}`).toBe(0);
        const t = labelOf(d, el, o);
        const symbol = placeLabel(t, o.fontPx, labelSetOf(o))[t.anchorRun!];
        expect(el.startsWith(symbol.text[0]), el).toBe(true);
        // (its first letter centred on the atom, as every label's is: as an element's own there)
        const alone = placeLabel({ x: 0, y: 0, text: symbol.text, fontPx: o.fontPx, runs: [{ text: symbol.text }], anchorRun: 0 }, o.fontPx, labelSetOf(o))[0];
        expect(symbol.x).toBeCloseTo(alone.x, 6);
        expect(symbol.y).toBeCloseTo(alone.y, 6);
        // (and a third of each of its bonds is seen)
        for (const l of layoutMolecule(d.atoms, d.bonds, o, 40).lines) expect(Math.hypot(l.x2 - l.x1, l.y2 - l.y1)).toBeGreaterThan(L / 3 - 1e-6);
      }
  });

  it.each(STYLES)("is told by itself, by the bonds near it alone, as the whole drawing sets it, in %s (./layoutStructures `labelRows`)", (_, o) => {
    const told = new Set<string>();
    for (const el of ATOMS_WITH)
      for (const d of [chain(el, false), chain(el, true), ring(el), ring(el, true)])
        for (const deg of [0, 25, 50, 75, 100]) {
          const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
          const turned = { ...d, atoms: d.atoms.map((a) => ({ ...a, x: a.x * cos - a.y * sin, y: a.x * sin + a.y * cos })) };
          const i = d.atoms.findIndex((a) => a.el === el);
          const rows = labelRows(turned.atoms, turned.bonds, o, [i]).get(i)!;
          expect(rows, `${el} ${deg}`).toBe(rowsOf(labelOf(turned, el, o)));
          told.add(rows);
          // (told so, it is set so, its H on the side they were)
          if (el !== "PPh3Br") expect(rowsOf(labelOf({ ...turned, atoms: turned.atoms.map((a, j) => (j === i ? { ...a, rows } : a)) }, el, o)), `${el} ${deg} told ${rows}`).toBe(rows);
          // (and it is drawn so where it is told to be: Atom.rows - but a salt, whose cation is no symbol and a rest)
          if (el === "PPh3Br") continue;
          const other = rows === "row" ? "above" : "row";
          expect(labelOf({ ...turned, atoms: turned.atoms.map((a, j) => (j === i ? { ...a, rows: other } : a)) }, el, o).stack ?? "row", `${el} ${deg} told ${other}`).toBe(other);
        }
    expect([...told].sort()).toEqual(expect.arrayContaining(["above", "above, H after", "below", "below, H after", "row"]));
    // (an element's label, and a group of one name, are set one way: not told)
    expect(labelRows(chain("N", true).atoms, chain("N", true).bonds, o, [2]).size).toBe(0);
  });

  it("stands in two lines, read from the symbol on: under it in a valley, over it at a peak", () => {
    const o = STYLES[0][1];
    for (const [el, symbol, rest] of [["CHPh", "CH", "Ph"], ["CO2Me", "C", "O2Me"], ["CMe2", "C", "Me2"], ["SiMe2", "Si", "Me2"], ["NBoc", "N", "Boc"], ["CHiPr", "CH", "iPr"], ["SO2", "S", "O2"]]) {
      expect(lines(chain(el, false), el, o)).toEqual([symbol, rest]);
      expect(lines(chain(el, true), el, o)).toEqual([rest, symbol]);
    }
  });

  it.each(STYLES)("stands in two lines in %s where its row's letters or count would touch the chain's bonds", (_, o) => {
    for (const [el, symbol, rest] of [["CHPh", "CH", "Ph"], ["SO2", "S", "O2"], ["CF2", "C", "F2"]]) {
      expect(lines(chain(el, false), el, o)).toEqual([symbol, rest]);
      expect(lines(chain(el, true), el, o)).toEqual([rest, symbol]);
    }
  });

  it.each(STYLES)("keeps each H beside its own atom in %s, in a valley and at a peak: CHOH is CH and OH, never C and HOH", (_, o) => {
    for (const [el, first, rest] of [["CHOH", "CH", "OH"], ["CHMe", "CH", "Me"], ["CHNH2", "CH", "NH2"], ["CHCO2H", "CH", "CO2H"], ["CHOMe", "CH", "OMe"], ["CHNHBoc", "CH", "NHBoc"], ["CH(OH)", "CH", "(OH)"], ["CHSiMe3", "CH", "SiMe3"], ["CHtBu", "CH", "tBu"], ["CHs-Bu", "CH", "s-Bu"], ["CDPh", "CD", "Ph"], ["SiHPh", "SiH", "Ph"]])
      for (const peak of [false, true]) {
        const d = chain(el, peak);
        // (a row where that lies on no bond, as ever)
        // (a wide symbol's, whose H would reach along the bond at its right, before it: HSi)
        const shown = labelOf(d, el, o);
        const own = shown.ownHydrogens?.side === "before" && first === "SiH" ? "HSi" : first;
        if (shown.stack) expect(lines(d, el, o), `${el} ${peak}`).toEqual(peak ? [rest, own] : [own, rest]);
        // (whatever is written is the label, letter for letter)
        expect(lines(d, el, o).join("").length, el).toBe(el.length);
        expect(labelOf(d, el, o).text, el).toBe(el);
        expect(lettersMet(d, el, o), `${el} ${peak}`).toBe(0);
      }
    expect(lines(chain("CHOH", false), "CHOH", o)).toEqual(["CH", "OH"]);
    expect(lines(chain("CHOH", true), "CHOH", o)).toEqual(["OH", "CH"]);
  });

  it("sets the H before its atom where only that side is clear of the bonds, and with the rest of the label where neither is", () => {
    const o = STYLES[0][1];
    /** A label between bonds that leave it at these angles, in degrees. */
    const between = (el: string, ...degs: number[]): Drawn => ({
      atoms: [{ id: 1, x: 0, y: 0, el }, ...degs.map((deg, k) => ({ id: k + 2, x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180), el: "C" }))],
      bonds: degs.map((_, k) => ({ a1: 0, a2: k + 1, order: 1 })),
    });
    const told = (el: string, ...degs: number[]) => {
      const d = between(el, ...degs);
      return lines({ ...d, atoms: d.atoms.map((a, i) => (i ? a : { ...a, labelSide: "below" as const })) }, el, o);
    };
    expect(told("CHOH", 30, 150)).toEqual(["CH", "OH"]);
    expect(told("CHOH", 5, 120)).toEqual(["HC", "OH"]);
    expect(told("CHOH", 60, 175)).toEqual(["CH", "OH"]);
    expect(told("CHOH", 0, 180)).toEqual(["C", "HOH"]);
    // (its count goes with the H, on either side)
    expect(told("SiH2Me", 30, 150)).toEqual(["SiH2", "Me"]);
    expect(told("SiH2Me", 5, 120)).toEqual(["H2Si", "Me"]);
  });

  it("leaves an atom with hydrogens and nothing more as it is: NH and CH2 in a chain have their H under or over", () => {
    const o = STYLES[0][1];
    for (const [el, symbol, h] of [["CH2", "C", "H2"], ["SiH2", "Si", "H2"]]) {
      expect(lines(chain(el, false), el, o), el).toEqual([symbol, h]);
      expect(lines(chain(el, true), el, o), el).toEqual([h, symbol]);
    }
    expect(lines(chain("N", false), "N", o)).toEqual(["N", "H"]);
    // (nor is an element whose symbol starts with H one of its H: a thiolate's mercury)
    expect(lines(chain("SHgPh", false), "SHgPh", o).join("/")).not.toContain("SH/");
  });

  it.each(STYLES)("lies on no bond in %s while the atom beside it is dragged round it, and takes no form a second time but its row", (_, o) => {
    // (the atom at its right, a bond's length off, from under it to over it; the atom after that one where it was)
    const at = (deg: number) => ({ x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) });
    for (const el of ["CHPh", "CHOH", "NBoc"]) {
      const forms: string[] = [];
      for (let deg = -60; deg <= 60; deg += 4) {
        const d = chain(el, false);
        d.atoms[3] = { ...d.atoms[3], ...at(deg) };
        d.atoms[1] = { ...d.atoms[1], ...at(210) };
        expect(lettersMet(d, el, o), `${el} ${deg}`).toBe(0);
        // (its H changes sides as the bond comes through where it stands, and again once that is past)
        const form = lines(d, el, o).join("/").replace("HC", "CH");
        if (forms[forms.length - 1] !== form) forms.push(form);
      }
      expect(forms.filter((f, k) => forms.indexOf(f) < k && f !== el), `${el}: ${forms.join(" ")}`).toEqual([]);
    }
  });

  it("stays in a row where that lies on no bond: NMe and CO in a chain, NBoc at a ring's foot, and any at a chain's end", () => {
    const o = STYLES[0][1];
    for (const el of ["NMe", "CO"]) expect(lines(chain(el, false), el, o)).toEqual([el]);
    expect(lines(ring("NBoc"), "NBoc", o)).toEqual(["NBoc"]);
    // (not where a bond leaves the atom beside it into the row)
    expect(lines(ring("NBoc", true), "NBoc", o)).toEqual(["N", "Boc"]);
    const end: Drawn = { atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: L, y: 0, el: "CHPh2" }], bonds: [{ a1: 0, a2: 1, order: 1 }] };
    expect(lines(end, "CHPh2", o)).toEqual(["CHPh2"]);
  });

  it("is one row where it is a piece of the chain, whose last atom has the bond at the row's end, and where it is a name of its own", () => {
    const o = STYLES[0][1];
    for (const el of ["OCH2O", "CONH", "C(O)O", "CH2CH2", "Boc", "Ph"]) expect(lines(chain(el, false), el, o)).toEqual([el]);
  });

  it("has its H on the side the layout reckons it on, put over or under by hand (lib/layout/names `twoLineBoxes`)", () => {
    const sides = new Set<string | undefined>();
    for (const [, o] of STYLES)
      for (let deg = -90; deg <= 90; deg += 3)
        for (const other of [90, 150, 180, 210]) {
          const ways = [deg, other].map((d) => ({ x: Math.cos((d * Math.PI) / 180), y: Math.sin((d * Math.PI) / 180) }));
          const d: Drawn = { atoms: [{ id: 1, x: 0, y: 0, el: "CHOH", labelSide: "below" }, ...ways.map((w, k) => ({ id: k + 2, x: w.x * L, y: w.y * L, el: "C" }))], bonds: [0, 1].map((k) => ({ a1: 0, a2: k + 1, order: 1 })) };
          const t = labelOf(d, "CHOH", o);
          if (!t.stack) continue;
          const { symbol, rest } = twoLineBoxes("CHOH", "below", ways);
          const reckoned = symbol.x1 > 0.5 ? "after" : symbol.x0 < -0.5 ? "before" : undefined;
          expect(t.ownHydrogens?.side, `${deg} ${other}`).toBe(reckoned);
          expect(rest.x1).toBeCloseTo(reckoned ? 0.67 : 1.09, 6);
          sides.add(reckoned);
        }
    expect(sides).toEqual(new Set(["after", "before", undefined]));
  });
});
