// A Haworth ring read from a figure: its bold front and the two wedge-shaped bonds beside it are its near edge, no configuration at their narrow
// ends, and it is put on the page in the perspective it is drawn in - the compound its groups, up and down, say. Each figure is a drawing of
// Meno's own Haworth tool, made here into the lines and letters a page has.
import { describe, expect, it } from "vitest";
import { identityText } from "../../../../lib/chem/identity";
import type { FigureDrawn, FigureLetter, FigurePath, PathStep } from "../../../../lib/figure/drawn";
import { nearEdgeSides, turnedLevel } from "../../../../lib/figure/nearEdge";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { identityOfDrawn } from "../chem/identityOf";
import { seenPlaces } from "../projections/chair";
import { haworthDrawing } from "../projections/haworth";
import type { Atom, Bond, Model } from "../store/types";
import { figureFrom } from "./figures";

type Group = { at: number; face: 1 | -1; ch2?: true };
/** A Haworth ring with an OH at each of `groups`, or a CH2OH. */
function sugar(size: 5 | 6, groups: Group[]): Model {
  const d = haworthDrawing({ at: { x: 0, y: 0 }, size, firstId: 1, firstBondId: 100 });
  const atoms: Atom[] = [...d.atoms];
  const bonds: Bond[] = [...d.bonds];
  groups.forEach((g, i) => {
    const { place } = seenPlaces(d, g.at).find((p) => p.free.face === g.face)!;
    const id = 50 + 2 * i;
    atoms.push({ id, el: g.ch2 ? "C" : "O", r: 0.9, x: place.x, y: place.y });
    bonds.push({ id: 200 + 2 * i, a: d.ring[g.at], b: id, order: 1 });
    if (!g.ch2) return;
    atoms.push({ id: id + 1, el: "O", r: 0.9, x: place.x - 1.2, y: place.y + 0.7 * g.face });
    bonds.push({ id: 201 + 2 * i, a: id, b: id + 1, order: 1 });
  });
  return { atoms, bonds };
}
/** D-glucopyranose: the ring O, C-1 to C-5; the CH2OH up at C-5, the OH at C-1 up (beta) or down (alpha), C-2 down, C-3 up, C-4 down. */
const glucose = (beta: boolean) => sugar(6, [{ at: 5, face: 1, ch2: true }, { at: 1, face: beta ? 1 : -1 }, { at: 2, face: -1 }, { at: 3, face: 1 }, { at: 4, face: -1 }]);
const furanose = () => sugar(5, [{ at: 4, face: 1, ch2: true }, { at: 1, face: 1 }, { at: 2, face: -1 }, { at: 3, face: -1 }]);

/** The drawing as a page has it: a line 0.6 points thick, the near edge 2, its longest bonds `scale` times as long as a bond of 14.4 points. */
function page(m: Model, more: { paths: FigurePath[]; letters: FigureLetter[] } = { paths: [], letters: [] }, wide = 2): FigureDrawn {
  const k = 8;
  const at = (id: number) => {
    const a = m.atoms.find((x) => x.id === id)!;
    return { x: 200 + a.x * k, y: 200 - a.y * k, o: a.el === "O", ring: id < 50 };
  };
  const line = (d: PathStep[]): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d });
  const filled = (...p: [number, number][]): FigurePath => ({ fill: "#000000ff", stroke: null, width: 0, d: [...p.map(([x, y], i): PathStep => [i ? "L" : "M", x, y]), ["Z"]] });
  const paths = m.bonds.map((b) => {
    const [p, q] = b.narrow === b.b ? [at(b.b), at(b.a)] : [at(b.a), at(b.b)];
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    const [ux, uy] = [(q.x - p.x) / l, (q.y - p.y) / l];
    // (a line ends short of a letter)
    const [s, e] = [p.o ? 5 : 0, q.o ? 5 : 0];
    const h = wide / 2;
    if (b.display === "wedge") return filled([p.x + ux * s, p.y + uy * s], [q.x - uy * h, q.y + ux * h], [q.x + uy * h, q.y - ux * h]);
    if (b.display === "bold") return filled([p.x - uy * h, p.y + ux * h], [q.x - uy * h, q.y + ux * h], [q.x + uy * h, q.y - ux * h], [p.x + uy * h, p.y - ux * h]);
    return line([["M", p.x + ux * s, p.y + uy * s], ["L", q.x - ux * e, q.y - uy * e]]);
  });
  const letters = m.atoms.filter((a) => a.el === "O").flatMap((a): FigureLetter[] => {
    const p = at(a.id);
    return [...(p.ring ? "O" : "OH")].map((c, i) => ({ c, box: [p.x - 3.4 + 6.8 * i, p.y - 3.6, p.x + 3.4 + 6.8 * i, p.y + 3.6], at: [p.x - 3.4 + 6.8 * i, p.y + 3.6], size: 10 }));
  });
  return { paths: [...paths, ...more.paths], letters: [...letters, ...more.letters], pictures: [] };
}
/** A page's drawing turned `deg` degrees about its middle, its letters upright still, each label where its O has gone. */
function turned(f: FigureDrawn, deg: number): FigureDrawn {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const at = (x: number, y: number): [number, number] => [200 + (x - 200) * c + (y - 200) * s, 200 - (x - 200) * s + (y - 200) * c];
  let [dx, dy] = [0, 0];
  const letters = f.letters.map((l): FigureLetter => {
    const [x0, y0, x1, y1] = l.box;
    if (l.c === "O") {
      const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
      const [tx, ty] = at(x, y);
      [dx, dy] = [tx - x, ty - y];
    }
    return { ...l, box: [x0 + dx, y0 + dy, x1 + dx, y1 + dy], at: l.at && [l.at[0] + dx, l.at[1] + dy] };
  });
  return { ...f, paths: f.paths.map((p) => ({ ...p, d: p.d.map((q): PathStep => (q[0] === "M" || q[0] === "L" ? [q[0], ...at(q[1], q[2])] : q)) })), letters };
}
const read = (f: FigureDrawn): Model => {
  const r = figureFrom(f, "a".repeat(64), 0);
  if ("none" in r) throw new Error(r.none);
  return r.model;
};
/** How much wider than tall the ring is. */
const wideToTall = (m: Model, ids: Set<number>) => {
  const at = m.atoms.filter((a) => ids.has(a.id));
  const span = (v: number[]) => Math.max(...v) - Math.min(...v);
  return span(at.map((a) => a.x)) / span(at.map((a) => a.y));
};
const ringOf = (m: Model) => {
  const ids = new Set(m.atoms.map((a) => a.id));
  for (let n = -1; n !== ids.size; ) {
    n = ids.size;
    for (const i of [...ids]) if (m.bonds.filter((b) => (b.a === i && ids.has(b.b)) || (b.b === i && ids.has(b.a))).length < 2) ids.delete(i);
  }
  return ids;
};

describe("a Haworth ring read from a figure", () => {
  it("is the compound it draws, both anomers of D-glucopyranose apart, and a furanose", () => {
    expect(identityOfDrawn(read(page(glucose(true)))).text).toBe(identityText(fromSmiles("OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O")));
    expect(identityOfDrawn(read(page(glucose(false)))).text).toBe(identityText(fromSmiles("OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O")));
    expect(identityOfDrawn(read(page(furanose()))).text).toBe(identityOfDrawn(furanose()).text);
  });

  it("stands in the perspective it is drawn in, its near edge bold and wedge-shaped with no wedge of a configuration, and no centre said to be open", () => {
    for (const drawn of [glucose(true), furanose()]) {
      const m = read(page(drawn));
      const ring = ringOf(m);
      expect(ring.size).toBe(drawn.atoms.filter((a) => a.id < 50).length);
      expect(wideToTall(m, ring)).toBeCloseTo(wideToTall(drawn, ringOf(drawn)), 1);
      expect(m.bonds.filter((b) => b.stereo)).toEqual([]);
      expect(m.bonds.flatMap((b) => (b.display ? [b.display] : [])).sort()).toEqual(["bold", "wedge", "wedge"]);
      const front = m.bonds.find((b) => b.display === "bold")!;
      for (const b of m.bonds.filter((x) => x.display === "wedge")) expect([front.a, front.b]).not.toContain(b.narrow);
      expect(m.atoms.filter((a) => a.unsure)).toEqual([]);
    }
  });

  it("has a front that is no bar beside the structure: thick, and longer than the bonds of the molecule beside it, nothing of it is doubted", () => {
    // (beside it a chain of six, its bonds of 14.4, 9 or 7 points: the front of the ring is up to three of them long)
    const chain = (l: number): FigurePath => ({ fill: null, stroke: "#000000ff", width: 0.6, d: [0, 1, 2, 3, 4, 5].map((i): PathStep => [i ? "L" : "M", 300 + i * l * Math.cos(Math.PI / 6), i % 2 ? 200 - l / 2 : 200]) });
    for (const drawn of [glucose(true), furanose()])
      for (const wide of [2, 3])
        for (const l of [0, 14.4, 9, 7]) {
          const m = read(page(drawn, { paths: l ? [chain(l)] : [], letters: [] }, wide));
          expect([wide, l, m.bonds.filter((b) => b.display === "bold").length, m.bonds.filter((b) => b.unsure).length]).toEqual([wide, l, 1, 0]);
        }
    // (a line as thick across a molecule with no such ring is doubted still)
    const bar: FigurePath = { fill: null, stroke: "#000000ff", width: 3, d: [["M", 300, 200], ["L", 300, 225]] };
    const m = read({ paths: [chain(14.4), bar], letters: [], pictures: [] });
    expect(m.bonds.filter((b) => b.unsure)).toHaveLength(1);
  });

  it("turned on the page, 12 degrees or 30 either way, is the same compound, stood level, nothing said to be open", () => {
    for (const drawn of [glucose(true), glucose(false), furanose()])
      for (const deg of [12, -12, 30, -30]) {
        const m = read(turned(page(drawn), deg));
        expect([deg, identityOfDrawn(m).text]).toEqual([deg, identityOfDrawn(drawn).text]);
        expect(m.atoms.filter((a) => a.unsure)).toEqual([]);
        const front = m.bonds.find((b) => b.display === "bold")!;
        const [p, q] = [front.a, front.b].map((id) => m.atoms.find((a) => a.id === id)!);
        expect(Math.abs(p.y - q.y)).toBeLessThan(0.01 * Math.abs(p.x - q.x));
        expect(wideToTall(m, ringOf(m))).toBeCloseTo(wideToTall(drawn, ringOf(drawn)), 1);
      }
  });

  it("is left as it stands where it is level within ten degrees, where a bond out of it goes neither up nor down of it, and where two rings of one structure are turned unlike", () => {
    // (as the figure's reader has it, y up: each side a wedge narrow at its `a`)
    const plain = (m: Model, deg: number, from = 0) => {
      const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
      const i = (id: number) => from + m.atoms.findIndex((a) => a.id === id);
      return {
        places: m.atoms.map((a) => ({ x: a.x * c - a.y * s, y: a.x * s + a.y * c })),
        bonds: m.bonds.map((b) => ({ a: i(b.narrow ?? b.a), b: i(b.narrow === b.b ? b.a : b.b), order: 1, ...(b.display === "wedge" ? { stereo: "up" } : {}), ...(b.display === "bold" ? { bold: true } : {}) })),
      };
    };
    const lean = (at: readonly { x: number; y: number }[], m: Model, from = 0) => {
      const b = m.bonds.find((x) => x.display === "bold")!;
      const [p, q] = [b.a, b.b].map((id) => at[from + m.atoms.findIndex((a) => a.id === id)]);
      const l = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
      return Math.round((l > 90 ? l - 180 : l < -90 ? l + 180 : l) * 10) / 10;
    };
    const one = (m: Model, deg: number) => {
      const { places, bonds } = plain(m, deg);
      return lean(turnedLevel(places, bonds), m);
    };
    const g = glucose(true);
    expect([12, -40, 9, -9].map((d) => one(g, d))).toEqual([0, 0, 9, -9]);
    // (its OH at C-1 drawn 30 degrees off the ring's own up)
    const oh = g.bonds.find((b) => b.id === 202)!;
    const c1 = g.atoms.find((a) => a.id === oh.a)!;
    const slanted = { ...g, atoms: g.atoms.map((a) => (a.id === oh.b ? { ...a, x: c1.x + 0.75, y: c1.y + 1.3 } : a)) };
    expect(one(slanted, 20)).toBe(20);
    // (two rings in one structure, a bond from an OH of one to an OH of the other: turned alike, and one of them 30 degrees more)
    const two = (d1: number, d2: number) => {
      const [p, q] = [plain(g, d1), plain(g, d2, g.atoms.length)];
      const at = turnedLevel([...p.places, ...q.places.map((v) => ({ x: v.x + 20, y: v.y }))], [...p.bonds, ...q.bonds, { a: g.atoms.length - 1, b: 2 * g.atoms.length - 1, order: 1 }]);
      return [lean(at, g), lean(at, g, g.atoms.length)];
    };
    expect(two(20, 20)).toEqual([0, 0]);
    expect(two(20, 50)).toEqual([20, 50]);
  });

  it("leaves another molecule of the figure to be made regular", () => {
    // (beside it, a chain of four with corners of 100 degrees)
    const at = (i: number): [number, number] => [300 + i * 11, i % 2 ? 190.8 : 200];
    const chain: FigurePath = { fill: null, stroke: "#000000ff", width: 0.6, d: [0, 1, 2, 3].map((i): PathStep => [i ? "L" : "M", ...at(i)]) };
    const m = read(page(glucose(true), { paths: [chain], letters: [] }));
    const mid = m.atoms.filter((a) => a.seen!.x > 305 && a.seen!.x < 330);
    expect(mid).toHaveLength(2);
    for (const a of mid) {
      const ways = m.bonds.flatMap((b) => (b.a === a.id ? [b.b] : b.b === a.id ? [b.a] : [])).map((id) => m.atoms.find((x) => x.id === id)!).map((n) => Math.atan2(n.y - a.y, n.x - a.x));
      const gap = Math.abs(ways[0] - ways[1]) * (180 / Math.PI);
      expect(Math.min(gap, 360 - gap)).toBeCloseTo(120, 3);
    }
    expect(wideToTall(m, ringOf(m))).toBeCloseTo(wideToTall(glucose(true), ringOf(glucose(true))), 1);
  });

  it("takes a line somewhat thicker than the rest for no bold bond where only a joint's small filled pieces meet its ends", () => {
    // (a chain of six, its middle bond 1.3 points thick, a small filled piece, as a drawing rounds off a joint with, at each end of it)
    const at = (i: number): [number, number] => [300 + i * 12.47, i % 2 ? 192.8 : 200];
    const line = (i: number): FigurePath => ({ fill: null, stroke: "#000000ff", width: i === 2 ? 1.3 : 0.6, d: [["M", ...at(i)], ["L", ...at(i + 1)]] });
    const kite = [[0, 0], [0.15, -0.26], [0.67, 0.05], [0.11, 0.28]];
    const piece = (i: number): FigurePath => ({ fill: "#000000ff", stroke: null, width: 0, d: [...kite.map(([x, y], j): PathStep => [j ? "L" : "M", at(i)[0] + x, at(i)[1] + y]), ["Z"]] });
    const m = read({ paths: [...[0, 1, 2, 3, 4].map(line), piece(2), piece(3)], letters: [], pictures: [] });
    expect(m.atoms).toHaveLength(6);
    expect(m.bonds.filter((b) => b.display || b.stereo)).toEqual([]);
  });

  it("knows the near edge only by all three of its bonds, in one ring of five or six: any other wedge says a configuration", () => {
    const ring = (n: number, change: (b: { a: number; b: number; order: number; stereo?: string; bold?: boolean }[]) => void = () => {}) => {
      const bonds = Array.from({ length: n }, (_, i) => ({ a: i, b: (i + 1) % n, order: 1 }) as { a: number; b: number; order: number; stereo?: string; bold?: boolean });
      bonds[1].bold = true;
      bonds[0].stereo = "up";
      bonds[2] = { a: 3, b: 2, order: 1, stereo: "up" };
      change(bonds);
      return [...nearEdgeSides(bonds)].sort();
    };
    expect(ring(5)).toEqual([0, 2]);
    expect(ring(6)).toEqual([0, 2]);
    expect(ring(4)).toEqual([]);
    expect(ring(7)).toEqual([]);
    // (the front not bold; one side a hash, or plain; one side's broad end away from the front; the wedges out of the ring)
    expect(ring(6, (b) => delete b[1].bold)).toEqual([]);
    expect(ring(6, (b) => (b[0].stereo = "down"))).toEqual([]);
    expect(ring(6, (b) => delete b[2].stereo)).toEqual([]);
    expect(ring(6, (b) => (b[2] = { a: 2, b: 3, order: 1, stereo: "up" }))).toEqual([]);
    expect([...nearEdgeSides([{ a: 0, b: 1, order: 1, bold: true }, { a: 2, b: 0, order: 1, stereo: "up" }, { a: 3, b: 1, order: 1, stereo: "up" }])]).toEqual([]);
  });
});
