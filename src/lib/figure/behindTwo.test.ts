/**
 * Drawings worked out by hand for three rules of the figure reader: a bond broken behind two others is one bond and no row of dashes; a wedge's
 * wide end cut slantwise comes to the atom that lies in it; a line ending on another bond, in a picture, leaves that bond whole.
 */
import { describe, expect, it } from "vitest";
import type { FigureDrawn, FigurePath, PathStep } from "./drawn";
import { DASHED_ROW, readFigure, type ReadAtom, type ReadBond } from "./read";
import { endsOnBonds } from "./tracedRead";

const L = 14.4;
type P = [number, number];
const stroke = (...pts: P[]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: pts.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]) });
const filled = (...pts: P[]): FigurePath => ({ fill: "#000000ff", stroke: null, width: 0, d: [...pts.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]), ["Z"]] });
const figure = (paths: FigurePath[]): FigureDrawn => ({ paths, letters: [], pictures: [] });
const at = (x: number, y: number): P => [100 + x * L, 100 - y * L];
const bonded = (f: { atoms: ReadAtom[]; bonds: ReadBond[] }, p: P, q: P) => {
  const near = (e: P) => f.atoms.findIndex((a) => Math.hypot(a.x - e[0], a.y - e[1]) < 0.12 * L);
  return f.bonds.some((b) => [b.a, b.b].sort().join() === [near(p), near(q)].sort().join());
};

describe("a bond behind two others, broken at each", () => {
  // an upright bond from (0, 0) to (0, 1), two bonds going on from either end, and two bonds from (0.8, 0.5) across it, at 0.3 and 0.7 of it
  const ends = [stroke(at(0, 1), at(-0.866, 1.5)), stroke(at(-0.866, 1.5), at(-1.732, 1)), stroke(at(0, 0), at(-0.866, -0.5)), stroke(at(-0.866, -0.5), at(-1.732, 0))];
  const methyls = (n = 2) => [stroke(at(0.8, 0.5), at(-0.2, 0.75)), stroke(at(0.8, 0.5), at(-0.2, 0.25))].slice(0, n);
  const pieces = () => [stroke(at(0, 1), at(0, 0.79)), stroke(at(0, 0.6), at(0, 0.4)), stroke(at(0, 0.21), at(0, 0))];
  const rowSaid = (paths: FigurePath[]) => readFigure(figure(paths)).atoms.some((a) => a.unsure?.includes(DASHED_ROW));

  it("is one bond from atom to atom, and no dashed line is said", () => {
    const f = readFigure(figure([...ends, ...methyls(), ...pieces()]));
    expect(bonded(f, at(0, 0), at(0, 1))).toBe(true);
    expect([f.atoms.length, f.bonds.length]).toEqual([9, 7]);
    expect(f.atoms.some((a) => a.unsure?.includes(DASHED_ROW))).toBe(false);
  });

  it("is a row of dashes as before where one of its gaps has no bond in front", () => {
    expect(rowSaid([...ends, ...methyls(1), ...pieces()])).toBe(true);
    expect(rowSaid([...ends, ...pieces()])).toBe(true);
    expect(rowSaid([...ends, ...methyls(), ...pieces()])).toBe(false);
  });

  it("is one bond though its short pieces lean, each end within a fiftieth of a bond of it", () => {
    // (the first piece 0.21 long and 0.018 off its way at the gap: 4.9 degrees; carried on along itself it passes 0.08 beside the last)
    const leaning = [stroke(at(0, 1), at(0.018, 0.79)), stroke(at(0, 0.6), at(0, 0.4)), stroke(at(0, 0.21), at(0, 0))];
    expect(bonded(readFigure(figure([...ends, ...methyls(), ...leaning])), at(0, 0), at(0, 1))).toBe(true);
  });
});

describe("two wedges meeting at a bridge's carbon, their wide ends cut along each other", () => {
  // from (0, 1) and (0, -1) to (-0.3, 0), each a wedge whose wide edge's middle is 0.22 beside that carbon, along the other; two methyls level
  const carbon = at(-0.3, 0);
  const wedge = (s: 1 | -1) => filled(at(0.03, s), at(-0.03, s), at(-0.42, 0), at(-0.28, -0.43 * s));
  const f = (...more: FigurePath[]) => readFigure(figure([wedge(1), wedge(-1), stroke(at(0, 1), at(0.9, 0.5)), stroke(at(0, -1), at(0.9, -0.5)), stroke(at(0.9, 0.5), at(0.9, -0.5)), ...more]));

  it("both come to it, with the two methyls on it", () => {
    const read = f(stroke(carbon, at(-1.2, 0.4)), stroke(carbon, at(-1.2, -0.4)));
    expect([read.atoms.length, read.bonds.length]).toEqual([7, 7]);
    expect([bonded(read, at(0, 1), carbon), bonded(read, at(0, -1), carbon)]).toEqual([true, true]);
    expect(read.bonds.filter((b) => b.stereo === "up")).toHaveLength(2);
  });

  it("neither goes to a line's end that lies beside the wedge and not in it", () => {
    const beside = at(-0.62, -0.1);
    const read = f(stroke(beside, at(-1.5, 0.3)), stroke(beside, at(-1.5, -0.5)));
    expect([bonded(read, at(0, 1), beside), bonded(read, at(0, -1), beside)]).toEqual([false, false]);
  });
});

describe("a line ending on another bond, read from a picture as a joint of three", () => {
  const atom = (x: number, y: number, label?: string): ReadAtom => ({ x: x * L, y: y * L, ...(label ? { label } : {}) }) as ReadAtom;
  const bond = (a: number, b: number, more = {}): ReadBond => ({ a, b, order: 1, ...more }) as ReadBond;
  // 0-1-2 in line, 0.5 and 0.5; 3 on 1; and a chain on 2 that tells how long a bond is
  const read = (mid = 0.5, long = 1, label?: string, more = {}) => ({
    atoms: [atom(0, 0), atom(mid * long, 0, label), atom(long, 0), atom(mid * long, 1), atom(long + 0.866, 0.5), atom(long + 1.732, 0), atom(long + 2.6, 0.5)],
    bonds: [bond(0, 1), bond(1, 2, more), bond(1, 3), bond(2, 4), bond(4, 5), bond(5, 6)],
  });
  const joined = (r: ReturnType<typeof read>) => [endsOnBonds(r), r.bonds.map((b) => [b.a, b.b].sort().join("-")).sort()];
  const whole = [[1], ["0-2", "1-3", "2-4", "4-5", "5-6"]];
  const kept = [[], ["0-1", "1-2", "1-3", "2-4", "4-5", "5-6"]];

  it("leaves that bond whole, and is a carbon there", () => {
    expect(joined(read())).toEqual(whole);
    expect(joined(read(0.3))).toEqual(whole);
  });

  it("is a carbon of three bonds as before: its two in line a bond long each, a label, a wedge", () => {
    expect(joined(read(0.5, 2))).toEqual(kept);
    expect(joined(read(0.5, 1.2))).toEqual(kept);
    expect(joined(read(0.5, 0.8))).toEqual(kept);
    expect(joined(read(0.5, 1, "N"))).toEqual(kept);
    expect(joined(read(0.5, 1, undefined, { stereo: "up" }))).toEqual(kept);
  });

  it("is a carbon of three bonds as before where the two bend by five degrees", () => {
    const r = read();
    r.atoms[1].y = 0.5 * L * Math.tan((2.5 * Math.PI) / 180);
    expect(joined(r)).toEqual(kept);
  });
});
