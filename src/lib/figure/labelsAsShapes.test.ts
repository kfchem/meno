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
const beside = (label: string, alts: string[] = [], bonded = true): FigureRead => ({
  atoms: [{ x: 0, y: 0, label, ...(alts.length ? { alts } : {}) }, { x: -30, y: 0 }],
  bonds: bonded ? [{ a: 0, b: 1, order: 1 }] : [],
  bond: 30,
  left: { letters: [] },
});

describe("a label whose letters are drawn as shapes", () => {
  it("is no hydrogen with a naught before it: 0H is the OH it is as near to", () => {
    expect(readDrawnLabel("0H", reads).read).toBe(false);
    expect(readDrawnLabel("OH", reads).read).toBe(true);
    expect(structureOf(beside("0H", ["OH"]), reads).atoms[0].el).toBe("O");
    // (whoever reads the labels: one that takes the naught for nothing is not asked)
    const loose = (l: string) => (/^[O0]?H$/.test(l) ? { el: l.replace("0", "") } : null);
    expect([readDrawnLabel("0H", loose), readDrawnLabel("OH", loose)]).toEqual([{ el: "0H", read: false }, { el: "OH", read: true }]);
  });

  it("has no count that begins with a naught, and no two deuteriums on a sulfur beside its bond: a sulfonyl", () => {
    const any = (l: string) => ({ el: l });
    for (const l of ["Ph02S", "SD2Ph", "SD2NHPh"]) expect(readDrawnLabel(l, any)).not.toEqual({ el: l, read: true });
    for (const l of ["PhO2S", "SO2Ph", "CD3", "CD2OH", "C10H21", "(CH2)10Me"]) expect(readDrawnLabel(l, any)).toEqual({ el: l, read: true });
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
