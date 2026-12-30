/**
 * A label written in the middle of a chain (./layout2d `buildTextLabels`): an atom with what it carries - NBoc, CMe2, CO2Me - keeps its symbol on
 * its atom, and where its row would lie over the chain's next bond the rest stands on a line of its own, under the symbol in a valley and over it
 * at a peak, as a CH2's H do (IUPAC GR-2.1.7). Known answer: no letter lies on a line drawn, in any of the styles. One whose atom has an H of
 * its own - CHPh, CHOH - is one row wherever it stands, told to lie on a bond where it does.
 */
import { describe, expect, it } from "vitest";
import { buildTextLabels, labelHulls, labelSetOf, layoutMolecule, placeLabel, type Atom, type Bond, type LayoutOptions } from "./layout2d";
import { NOMINAL_BOND_LENGTH as L } from "./acs";
import { insidePolygon } from "../layout/geometry";
import { labelRows, rowsOverBonds } from "./layoutStructures";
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
const ATOMS_WITH = ["CMe2", "CF2", "SiMe2", "NBoc", "NiPr", "NMe", "SO2", "CO", "CO2Me", "PPh3Br"];
/** With an H of the atom's own. */
const WITH_H = ["CHPh", "CHOMe", "CHCO2Me", "CHOH", "CHMe", "CHNH2", "CHiPr", "CH(OMe)", "SiHMe"];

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
    for (const el of [...ATOMS_WITH, ...WITH_H])
      for (const d of [chain(el, false), chain(el, true), ring(el), ring(el, true)])
        for (const deg of [0, 25, 50, 75, 100]) {
          const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
          const turned = { ...d, atoms: d.atoms.map((a) => ({ ...a, x: a.x * cos - a.y * sin, y: a.x * sin + a.y * cos })) };
          const i = d.atoms.findIndex((a) => a.el === el);
          const rows = labelRows(turned.atoms, turned.bonds, o, [i]).get(i)!;
          expect(rows, `${el} ${deg}`).toBe(labelOf(turned, el, o).stack ?? "row");
          told.add(rows);
          // (and it is drawn so where it is told to be: Atom.rows - but a salt, whose cation is no symbol and a rest)
          if (el === "PPh3Br") continue;
          const other = rows === "row" ? "above" : "row";
          expect(labelOf({ ...turned, atoms: turned.atoms.map((a, j) => (j === i ? { ...a, rows: other } : a)) }, el, o).stack ?? "row", `${el} ${deg} told ${other}`).toBe(other);
        }
    expect([...told].sort()).toEqual(["above", "below", "row"]);
    // (an element's label, and a group of one name, are set one way: not told)
    expect(labelRows(chain("N", true).atoms, chain("N", true).bonds, o, [2]).size).toBe(0);
  });

  it("stands in two lines, read from the symbol on: under it in a valley, over it at a peak", () => {
    const o = STYLES[0][1];
    for (const [el, symbol, rest] of [["CO2Me", "C", "O2Me"], ["CMe2", "C", "Me2"], ["SiMe2", "Si", "Me2"], ["NBoc", "N", "Boc"], ["SO2", "S", "O2"]]) {
      expect(lines(chain(el, false), el, o)).toEqual([symbol, rest]);
      expect(lines(chain(el, true), el, o)).toEqual([rest, symbol]);
    }
  });

  it.each(STYLES)("stands in two lines in %s where its row's letters or count would touch the chain's bonds", (_, o) => {
    for (const [el, symbol, rest] of [["CMe2", "C", "Me2"], ["SO2", "S", "O2"], ["CF2", "C", "F2"]]) {
      expect(lines(chain(el, false), el, o)).toEqual([symbol, rest]);
      expect(lines(chain(el, true), el, o)).toEqual([rest, symbol]);
    }
  });

  it.each(STYLES)("lies on no bond in %s while the atom beside it is dragged round it, and takes no form a second time but its row", (_, o) => {
    // (the atom at its right, a bond's length off, from under it to over it; the atom after that one where it was)
    const at = (deg: number) => ({ x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) });
    for (const el of ["CMe2", "NBoc"]) {
      const forms: string[] = [];
      for (let deg = -60; deg <= 60; deg += 4) {
        const d = chain(el, false);
        d.atoms[3] = { ...d.atoms[3], ...at(deg) };
        d.atoms[1] = { ...d.atoms[1], ...at(210) };
        expect(lettersMet(d, el, o), `${el} ${deg}`).toBe(0);
        const form = lines(d, el, o).join("/");
        if (forms[forms.length - 1] !== form) forms.push(form);
      }
      expect(forms.filter((f, k) => forms.indexOf(f) < k && f !== el), `${el}: ${forms.join(" ")}`).toEqual([]);
    }
  });

  it.each(STYLES)("with an H of its atom's own is one row in %s wherever it stands, told to lie on a bond where it does", (_, o) => {
    for (const el of WITH_H) {
      for (const d of [chain(el, false), chain(el, true), ring(el), ring(el, true)])
        for (let deg = 0; deg < 360; deg += 15) {
          const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
          const turned = { ...d, atoms: d.atoms.map((a) => ({ ...a, x: a.x * cos - a.y * sin, y: a.x * sin + a.y * cos })) };
          expect(labelOf(turned, el, o).stack, `${el} ${deg}`).toBeUndefined();
          const i = d.atoms.findIndex((a) => a.el === el);
          expect(rowsOverBonds(turned.atoms, turned.bonds, o, [i]), `${el} ${deg}`).toEqual(labelOf(turned, el, o).overBond ? [i] : []);
        }
      // (in a level chain it lies on the next bond, in an upright one on none)
      for (const peak of [false, true]) {
        const d = chain(el, peak);
        expect(lines(d, el, o)).toEqual([el]);
        // (a CHiPr clear of it in the styles of the smallest letters)
        if (el !== "CHiPr") expect(rowsOverBonds(d.atoms, d.bonds, o, [2]), el).toEqual([2]);
        const upright = d.atoms.map((a) => ({ ...a, x: a.y, y: a.x }));
        expect(rowsOverBonds(upright, d.bonds, o, [2]), el).toEqual([]);
      }
      // (set over or under its symbol by hand, it is drawn there)
      const by = (side: "above" | "below") => chain(el, side === "above").atoms.map((a) => (a.el === el ? { ...a, labelSide: side } : a));
      for (const side of ["above", "below"] as const) expect(labelOf({ atoms: by(side), bonds: chain(el, true).bonds }, el, o).stack, el).toBe(side);
    }
    // (one with no H there is never told so, on two lines or a row, and an H that begins a name is none)
    for (const el of [...ATOMS_WITH, "CHex2"]) expect(rowsOverBonds(chain(el, true).atoms, chain(el, true).bonds, o, [2]), el).toEqual([]);
    expect(labelOf(chain("CHex2", true), "CHex2", o).stack).toBe("above");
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
});
