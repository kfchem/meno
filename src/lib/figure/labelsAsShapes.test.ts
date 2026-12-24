// A label's letters told by their shapes come with their likenesses: an O is as near to a naught, an M to an N, an l to an I. Where the first
// reading cannot be what was drawn, the next is taken; and the sign of a charge in a ring too small to be told is no sign.
import { describe, expect, it } from "vitest";
import { abbreviationOf } from "../chem/abbreviations";
import { chargeMarks } from "./charges";
import type { Shapes, Stroke } from "./drawn";
import type { FigureRead } from "./read";
import { readDrawnLabel, structureOf } from "./structure";

const reads = (l: string) => {
  const el = /^(?:He|Ne|[CHNO])(?=H\d*$|$)/.exec(l)?.[0];
  return abbreviationOf(l) ? { el: l } : el ? { el } : null;
};
const beside = (label: string, alts: string[] = [], bonded = true, more: Partial<FigureRead["atoms"][number]> = {}): FigureRead => ({
  atoms: [{ x: 0, y: 0, label, shaped: true, ...(alts.length ? { alts } : {}), ...more }, { x: -30, y: 0 }],
  bonds: bonded ? [{ a: 0, b: 1, order: 1 }] : [],
  bond: 30,
  left: { letters: [] },
});

describe("a label whose letters are drawn as shapes", () => {
  it("is no hydrogen with a naught before it: 0H is the OH it is as near to", () => {
    expect(readDrawnLabel("0H", reads, false, true).read).toBe(false);
    expect(readDrawnLabel("OH", reads).read).toBe(true);
    expect(structureOf(beside("0H", ["OH"]), reads).atoms[0].el).toBe("O");
    // (whoever reads the labels: one that takes the naught for nothing is not asked)
    const loose = (l: string) => (/^[O0]?H$/.test(l) ? { el: l.replace("0", "") } : null);
    expect([readDrawnLabel("0H", loose, false, true), readDrawnLabel("OH", loose, false, true)]).toEqual([{ el: "0H", read: false }, { el: "OH", read: true }]);
  });

  it("has no count that begins with a naught, and no two deuteriums on a sulfur beside its bond: a sulfonyl", () => {
    const any = (l: string) => ({ el: l });
    for (const l of ["Ph02S", "SD2Ph", "SD2NHPh", "SD2", "D2S", "PhD2S", "TlPS", "OTlPS"]) for (const right of [false, true]) expect(readDrawnLabel(l, any, right, true)).toEqual({ el: l, read: false });
    for (const l of ["PhO2S", "SO2Ph", "CD3", "CD2OH", "CD2SMe", "ND2", "C10H21", "(CH2)10Me", "R0", "R10", "TIPS", "TlOAc"]) expect(readDrawnLabel(l, any, false, true)).toEqual({ el: l, read: true });
    const one = (l: string) => (l === "CH2NHSD2Ph" ? { el: l } : null);
    expect([readDrawnLabel("PhD2NHSH2C", one, false, true).read, readDrawnLabel("PhD2NHSH2C", one).read]).toEqual([false, true]);
    // (turned round, SD2 is a D2S: neither is what was drawn, and the SO2 it is as near to is read, and said)
    const sulfonyl = structureOf(beside("SD2", ["SO2"]), (l) => (/^(D2S|SO2)$/.test(l) ? { el: l } : null)).atoms[0];
    expect([sulfonyl.el, sulfonyl.unsure]).toEqual(["SO2", ['Its letters are drawn as shapes: read as "SO2".']]);
  });

  it("has no D written on it that is no letter of the label it is read as: an SD2 read as SO2 has none, a CD2 its two", () => {
    const heavy = (l: string) => (/^(SD2|D2S)$/.test(l) ? { el: "S", deuterium: 2 } : l === "CD2" ? { el: "C", deuterium: 2 } : l === "SO2" ? { el: l } : null);
    const els = (label: string, more: Partial<FigureRead["atoms"][number]> = {}) => structureOf(beside(label, ["SO2"], true, more), heavy).atoms.map((a) => a.el);
    expect(els("SD2")).toEqual(["SO2", "C"]);
    expect(els("CD2")).toEqual(["C", "C", "H", "H"]);
    // (written as text, it is what it says)
    expect(els("SD2", { shaped: undefined })).toEqual(["S", "C", "H", "H"]);
  });

  it("is read as it is written where it is text: no letter of it is doubted", () => {
    const any = (l: string) => ({ el: l });
    for (const l of ["0H", "SD2", "TlPS", "R0"]) expect(readDrawnLabel(l, any)).toEqual({ el: l, read: true });
    expect(structureOf(beside("SD2Ph", [], true, { shaped: undefined }), any).atoms[0]).toMatchObject({ el: "SD2Ph" });
  });

  it("is said where a letter of it is as near to another that makes another group, and not where the other makes none or the same", () => {
    const any = (l: string) => (/^(iPrD|OiPr|SiPh3|BiPh3)$/.test(l) ? { el: l } : l === "iPrO" ? { el: "OiPr" } : null);
    const of = (label: string, near: string[]) => structureOf(beside(label, near, true, { near }), any).atoms[0];
    // (and BiPh3 and iPrD are molecules of their own: with a bond to one, that is said too)
    const whole = (l: string) => `"${l}" is a whole molecule's name, or a group and its number: what is bonded here is not read.`;
    expect(of("BiPh3", ["SiPh3"])).toMatchObject({ el: "BiPh3", unsure: ['Its letters are drawn as shapes: read as "BiPh3", as near to "SiPh3".', whole("BiPh3")] });
    expect(of("iPrD", ["iPro", "iPrO"])).toMatchObject({ el: "iPrD", unsure: ['Its letters are drawn as shapes: read as "iPrD", as near to "iPrO".', whole("iPrD")] });
    expect(of("BiPh3", ["8iPh3"]).unsure).toEqual([whole("BiPh3")]);
    expect(of("iPrO", ["OiPr"]).unsure).toBeUndefined();
  });

  it("is said where a short line by it is read as a bond to a carbon: a dash after the label", () => {
    // (its atom at its left; a line from its right edge, for a bond of 30: under a half of it, or a quarter where its end is a bond from the atom)
    const dash = (long: number, more: Partial<FigureRead["atoms"][number]> = {}, right = 54): FigureRead => {
      const { atoms, ...rest } = beside("OMe", [], true, { box: [-6, -8, right, 8], ...more });
      return { ...rest, atoms: [...atoms, { x: right + long, y: 0 }], bonds: [...rest.bonds, { a: 0, b: 2, order: 1 }] };
    };
    const any = (l: string) => ({ el: l });
    const short = "Its bond is drawn short, as one to a label is, but no label is read at its end.";
    const said = (...of: Parameters<typeof dash>) => structureOf(dash(...of), any).atoms[2].unsure;
    expect(said(14)).toEqual([short]);
    expect(said(16)).toBeUndefined();
    expect(said(14, { shaped: undefined })).toBeUndefined();
    expect(said(7, {}, 23)).toEqual([short]);
    expect([said(8, {}, 22), said(14, {}, 16), said(14, {}, 20)]).toEqual([undefined, undefined, undefined]);
    expect([said(14, {}, 12), said(14, {}, 21)]).toEqual([[short], [short]]);
  });

  it("is no neon or helium where a bond meets it: the methyl it is as near to, or said", () => {
    expect(structureOf(beside("Ne", ["Me"]), reads).atoms[0].el).toBe("Me");
    const neon = structureOf(beside("Ne"), reads).atoms[0];
    expect([neon.el, neon.unsure]).toEqual(["Ne", ["More bonds meet here than neon has."]]);
    const alone = structureOf(beside("Ne", [], false), reads).atoms[0];
    expect([alone.el, alone.unsure ?? []]).toEqual(["Ne", []]);
  });
});

describe("the sign of a charge drawn in a ring", () => {
  /** A ring of dashes 3 out, and in it one level stroke 3.6 long, `w` wide. */
  const ringed = (w: number): Shapes => {
    const at = (k: number) => ({ x: 3 * Math.cos((k * Math.PI) / 12), y: 3 * Math.sin((k * Math.PI) / 12) });
    const ring = Array.from({ length: 24 }, (_, k): Stroke => ({ a: at(k), b: at(k + 1), w: 0.4, outline: [at(k), at(k + 1)] }));
    return { strokes: [...ring, { a: { x: -1.8, y: 0 }, b: { x: 1.8, y: 0 }, w }], wedges: [], curves: [], blobs: [] };
  };
  it("is a minus where it is a slim bar, and none where it is a third as wide as it is long: a plus run together", () => {
    expect(chargeMarks(ringed(0.5), 14.4).map((m) => m.charge)).toEqual([-1]);
    expect(chargeMarks(ringed(1.5), 14.4)).toEqual([]);
  });
});
