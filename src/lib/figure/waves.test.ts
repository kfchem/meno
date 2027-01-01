/** A wavy bond drawn piece by piece - many lines one after another, each shorter than it is wide - is the bond it draws, its atom kept. */
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigureLetter, FigurePath, PathStep } from "./drawn";
import { readFigure } from "./read";

const L = 14.4;
type P = [number, number];
const line = (a: P, b: P, w = 0.6): FigurePath => ({ fill: null, stroke: "#000000ff", width: w, d: [["M", ...a], ["L", ...b]] as PathStep[] });
const hex: P[] = Array.from({ length: 6 }, (_, i) => [60 + L * Math.cos((Math.PI / 3) * i), 60 + L * Math.sin((Math.PI / 3) * i)] as P);
const ring = hex.map((p, i) => line(p, hex[(i + 1) % 6]));
/** Pieces along a line from the ring's right corner, `n` of them, `off` to its side at each part of the way. */
const pieces = (n: number, long: number, off: (t: number) => number, w = 0.6): FigurePath[] => {
  const at = (i: number): P => [hex[0][0] + (long * i) / n, hex[0][1] + off(i / n)];
  return Array.from({ length: n }, (_, i) => line(at(i), at(i + 1), w));
};
const letter = (c: string, x: number, base: number): FigureLetter => ({ c, box: [x, base - 7.2, x + 7, base], at: [x, base], size: 10 });
const OH = [letter("O", hex[0][0] + 11, 63.6), letter("H", hex[0][0] + 18.5, 63.6)];
const figure = (paths: FigurePath[], letters = OH): FigureDrawn => ({ paths: [...ring, ...paths], letters, pictures: [] });
const wave = (swings: number) => (t: number) => 1.4 * Math.sin(Math.PI * swings * t);
const read = (paths: FigurePath[]) => {
  const r = readFigure(figure(paths));
  const at = r.atoms.findIndex((a) => a.label === "OH");
  return r.bonds.filter((b) => b.a === at || b.b === at).map((b) => b.stereo ?? "plain");
};

describe("a wavy bond drawn piece by piece", () => {
  it("is read, its first piece on a ring's corner, however fine its pieces", () => {
    for (const n of [40, 60, 90]) expect(read(pieces(n, 9.4, wave(5))), `${n}`).toEqual(["wavy"]);
  });
  it("is read where its ends lie off the line it goes along", () => {
    expect(read(pieces(60, 9.4, (t) => wave(4.6)(t) + 0.5 * t))).toEqual(["wavy"]);
  });
  it("is no wavy bond where it only bows or turns once", () => {
    for (const swings of [1, 2]) expect(read(pieces(60, 9.4, wave(swings))), `${swings}`).not.toContain("wavy");
  });
  it("reads the ring beside it as it does alone", () => {
    expect(readFigure(figure(pieces(60, 9.4, wave(5)))).atoms.length).toBe(7);
    expect(readFigure(figure([], [])).atoms.length).toBe(6);
  });
});
