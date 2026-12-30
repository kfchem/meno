/** A wedge drawn broken where another bond passes in front of it is one wedge, to the atom at its wide end. */
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigurePath, PathStep } from "./drawn";
import { readFigure } from "./read";

const INK = "#000000ff";
type P = [number, number];
const L = 14.4;
const line = (a: P, b: P): FigurePath => ({ fill: null, stroke: INK, width: 0.6, d: [["M", ...a], ["L", ...b]] as PathStep[] });
const filled = (pts: P[]): FigurePath => ({ fill: INK, stroke: null, width: 0, d: [...pts.map((p, i): PathStep => [i ? "L" : "M", ...p]), ["Z"]] });
/** A wedge from 40, 60 to 40 + a bond, drawn from `from` to `to` of its way. */
const part = (from: number, to: number, widens = 2.6, tip = 0.15): FigurePath => {
  const half = (t: number) => tip + (widens / 2) * t;
  const x = (t: number) => 40 + L * t;
  return filled([[x(from), 60 - half(from)], [x(from), 60 + half(from)], [x(to), 60 + half(to)], [x(to), 60 - half(to)]]);
};
/** Its atom's two other bonds, and one from its wide end. */
const rest = [line([40, 60], [32.8, 47.5]), line([40, 60], [32.8, 72.5]), line([40 + L, 60], [40 + L + 7.2, 72.5])];
/** A bond of another part, across the gap. */
const front = line([46.5, 53], [47.5, 67]);
const read = (paths: FigurePath[]) => {
  const r = readFigure({ paths, letters: [], pictures: [] } as FigureDrawn);
  const at = r.atoms.findIndex((a) => Math.hypot(a.x - 40, a.y - 60) < 1.5);
  return r.bonds.filter((b) => b.stereo && b.a === at).map((b) => `${b.stereo} ${Math.round(r.atoms[b.b].x)}`);
};

describe("a wedge broken by a bond in front of it", () => {
  it("is one wedge, to its far end", () => {
    expect(read([...rest, part(0, 1)])).toEqual(["up 54"]);
    expect(read([...rest, front, part(0, 0.34), part(0.62, 1)])).toEqual(["up 54"]);
  });
  it("is one where its narrow piece is cut so short that its ends are near as wide", () => {
    expect(read([...rest, front, part(0, 0.26, 2.4, 0.32), part(0.62, 0.9, 2.4, 0.32)])).toEqual(["up 54"]);
  });
  it("is not made of two pieces with no bond between them, nor of a piece that does not go on widening", () => {
    expect(read([...rest, part(0, 0.34), part(0.62, 1)])).not.toEqual(["up 54"]);
    const bar = filled([[49, 59.2], [49, 60.8], [54.4, 60.4], [54.4, 59.6]]);
    expect(read([...rest, front, part(0, 0.34), bar])).not.toEqual(["up 54"]);
  });
});
