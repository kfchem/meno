import { describe, expect, it } from "vitest";
import { laidOutWithoutForms, layout2D } from "./engine";
import { layoutMetrics, SCORE_WEIGHTS } from "./metrics";
import { perceive } from "./perceive";
import { firstAndLaid, longAxis, lowerLeft, ringRowsIn, ringRowsOf, rowFalls, rowsLaid, wayRoundBreaches, type RingRows } from "./ringRows";
import { fromSmiles } from "./testdata/fromSmiles";
import type { Grown } from "./assemble";

// The way round of a row of fused rings and of two ring systems on one bond (./ringRows): known answers worked out by hand - a row's
// long axis and whether it falls, which systems are rows and which pairs are judged - and on the engine's drawings, read by the measure
// (`rowRise`, `systemsOrder`) as the layout reads them. The page's y runs up; bond length 1.

/** Points along a line `deg` degrees from level, a bond and a half apart, and a little off it either way. */
const along = (deg: number, k = 3) =>
  Array.from({ length: k }, (_, i) => {
    const t = (deg * Math.PI) / 180;
    const off = i % 2 ? 0.2 : -0.2;
    return { x: 1.5 * i * Math.cos(t) - off * Math.sin(t), y: 1.5 * i * Math.sin(t) + off * Math.cos(t) };
  });

describe("a row's long axis, and whether it falls to the right", () => {
  it("phenanthrene's three ring centres, as IUPAC orients it (rising 30), and mirrored (falling 30)", () => {
    // ring centres of fused hexagons, bond 1: A at 0, B a row's step to the right, C 60 degrees up from B
    const rising = [{ x: 0, y: 0 }, { x: Math.sqrt(3), y: 0 }, { x: 1.5 * Math.sqrt(3), y: 1.5 }];
    expect(longAxis(rising)).toBeCloseTo(30, 6);
    expect(rowFalls(rising)).toBe(false);
    const falling = rising.map((p) => ({ x: -p.x, y: p.y }));
    expect(longAxis(falling)).toBeCloseTo(-30, 6);
    expect(rowFalls(falling)).toBe(true);
  });

  it("level within 15 degrees, falling past it, standing past 75", () => {
    expect(rowFalls(along(-14))).toBe(false);
    expect(rowFalls(along(-16))).toBe(true);
    expect(rowFalls(along(-74))).toBe(true);
    expect(rowFalls(along(-76))).toBe(false);
    expect(rowFalls(along(14))).toBe(false);
    expect(rowFalls(along(60))).toBe(false);
  });

  it("no axis where the centres are near round: three rings round one atom, as phenalene's", () => {
    const round = [0, 120, 240].map((d) => ({ x: Math.cos((d * Math.PI) / 180), y: Math.sin((d * Math.PI) / 180) }));
    expect(longAxis(round)).toBeNull();
    expect(rowFalls(round)).toBe(false);
  });
});

describe("the principal ring at the lower left of the other", () => {
  it("to its left by a quarter of a bond, and not above it by a quarter", () => {
    expect(lowerLeft({ x: 0, y: 0 }, { x: 2, y: 1 })).toBe(true);
    expect(lowerLeft({ x: 0, y: 0 }, { x: 2, y: 0 })).toBe(true);
    expect(lowerLeft({ x: 0, y: 0.3 }, { x: 2, y: 0 })).toBe(false);
    expect(lowerLeft({ x: 1.8, y: 0 }, { x: 2, y: 1 })).toBe(false);
    expect(lowerLeft({ x: 2, y: 0 }, { x: 0, y: 1 })).toBe(false);
    // (the margins in the drawing's own bond length)
    expect(lowerLeft({ x: 0, y: 0 }, { x: 0.4, y: 0 }, 2)).toBe(false);
  });
});

describe("which ring systems are rows, and which pairs are judged", () => {
  const hexagon = (from: number) => [from, from + 1, from + 2, from + 3, from + 4, from + 5];
  const none = () => false;

  it("a row: three rings or more, each of eight or fewer, no two sharing three atoms, none with a metal", () => {
    const three = [hexagon(0), hexagon(4), hexagon(8)];
    expect(ringRowsOf([three], [], none, none, none).rows).toEqual([three]);
    expect(ringRowsOf([three.slice(0, 2)], [], none, none, none).rows).toEqual([]);
    expect(ringRowsOf([[...three.slice(0, 2), [8, 9, 10, 11, 12, 13, 14, 15, 16]]], [], none, none, none).rows).toEqual([]);
    // (two of them sharing three atoms: a bridge)
    expect(ringRowsOf([[hexagon(0), [0, 1, 2, 20, 21], hexagon(8)]], [], none, none, none).rows).toEqual([]);
    expect(ringRowsOf([three], [], none, (a) => a === 9, none).rows).toEqual([]);
  });

  it("a pair judged where its principal one is a lone ring and neither is a sugar's ring", () => {
    const lone = [hexagon(0)];
    const other = [[6, 7, 8, 9, 10]];
    const fused = [hexagon(11), hexagon(15)];
    expect(ringRowsOf([lone, other], [{ principal: 0, other: 1, bond: 0 }], none, none, none).pairs).toEqual([{ principal: hexagon(0), other: [6, 7, 8, 9, 10] }]);
    expect(ringRowsOf([fused, lone], [{ principal: 0, other: 1, bond: 0 }], none, none, none).pairs).toEqual([]);
    expect(ringRowsOf([lone, other], [{ principal: 0, other: 1, bond: 0 }], (r) => r.length === 5, none, none).pairs).toEqual([]);
  });

  it("neither in a piece with a macrocycle, which lies as the macrocycle's drawing sets it", () => {
    const three = [hexagon(0), hexagon(4), hexagon(8)];
    const lone = [hexagon(20)];
    const other = [[26, 27, 28, 29, 30]];
    const onLarge = (a: number) => a < 31;
    expect(ringRowsOf([three, lone, other], [{ principal: 1, other: 2, bond: 0 }], none, none, onLarge)).toEqual({ rows: [], pairs: [] });
    expect(ringRowsOf([three, lone, other], [{ principal: 1, other: 2, bond: 0 }], none, none, (a) => a < 20).pairs).toHaveLength(1);
  });
});

describe("of drawings, those that lie the right way round", () => {
  // (one row of three hexagon centres, by an atom each: where each drawing puts those atoms is where its centres are)
  const rows: RingRows = { rows: [[[0], [1], [2]]], pairs: [] };
  const drawn = (deg: number, score: number) => {
    const pos: Grown = new Map(along(deg).map((p, i) => [i, p]));
    return { pos, score };
  };

  it("the fewest breaches kept, in the order given; all where they are alike", () => {
    const [falls, rises, level] = [drawn(-30, 1), drawn(30, 2), drawn(0, 3)];
    expect(wayRoundBreaches(rows, falls.pos)).toBe(1);
    expect(rowsLaid(rows, [falls, rises, level])).toEqual([rises, level]);
    expect(rowsLaid(rows, [falls, drawn(-40, 2)])).toHaveLength(2);
    expect(rowsLaid({ rows: [], pairs: [] }, [falls, rises])).toEqual([falls, rises]);
  });

  it("the first few carried on, and the first of the rest that lies so where none of them does", () => {
    const list = [drawn(-30, 1), drawn(-45, 2), drawn(30, 3), drawn(0, 4)];
    expect(firstAndLaid(rows, list, 2)).toEqual([list[0], list[1], list[2]]);
    expect(firstAndLaid(rows, list, 3)).toEqual(list.slice(0, 3));
    expect(firstAndLaid({ rows: [], pairs: [] }, list, 2)).toEqual(list.slice(0, 2));
  });
});

/** The measure of a drawing of `smiles`, its x mirrored where asked, its places turned by `turn` degrees. */
function measuredAs(smiles: string, mirrored: boolean, turn = 0) {
  const g = fromSmiles(smiles);
  const d = layout2D(g);
  const t = (turn * Math.PI) / 180;
  const x = d.x.map((v, i) => (mirrored ? -v : v) * Math.cos(t) - d.y[i] * Math.sin(t));
  const y = d.x.map((v, i) => (mirrored ? -v : v) * Math.sin(t) + d.y[i] * Math.cos(t));
  return layoutMetrics({
    x,
    y,
    edges: g.bonds.map((b) => [b.a, b.b] as const),
    orders: g.bonds.map((b) => b.order),
    elements: g.atoms.map((a) => a.el),
  });
}

const ABIETIC_ACID = "CC(C)C1=CC2=CC[C@@H]3[C@@]([C@H]2CC1)(CCC[C@@]3(C)C(=O)O)C";
const NICOTINE = "CN1CCC[C@H]1C2=CN=CC=C2";

describe("the measure reads them on the engine's drawings, weighing nothing", () => {
  it("abietic acid: its row rises as drawn (0), falls mirrored (1)", () => {
    expect(measuredAs(ABIETIC_ACID, false).rowRise).toBe(0);
    expect(measuredAs(ABIETIC_ACID, true).rowRise).toBe(1);
  });

  it("nicotine: its pyridine at the lower left as drawn (0), at the upper right turned end for end (1)", () => {
    expect(measuredAs(NICOTINE, false).systemsOrder).toBe(0);
    expect(measuredAs(NICOTINE, false, 180).systemsOrder).toBe(1);
  });

  it("read only where the drawing is read whole, and weighing nothing in the score", () => {
    const g = fromSmiles(ABIETIC_ACID);
    const d = layout2D(g);
    const m = layoutMetrics({ x: d.x.map((v) => -v), y: d.y, edges: g.bonds.map((b) => [b.a, b.b] as const), elements: g.atoms.map((a) => a.el), bends: false });
    expect(m.rowRise).toBe(0);
    expect(SCORE_WEIGHTS.rowRise).toBe(0);
    expect(SCORE_WEIGHTS.systemsOrder).toBe(0);
  });

  it("neither in a piece with a macrocycle: the layout and the measure leave it to the macrocycle's drawing", () => {
    // (a phenanthrene and a pyridine, each on a ring of six or five, then on a ring of twelve)
    const read = (smiles: string) => {
      const g = fromSmiles(smiles);
      const d = layout2D(g);
      const mol = perceive(g);
      const by = (sx: number, sy: number) =>
        layoutMetrics({ x: d.x.map((v) => sx * v), y: d.y.map((v) => sy * v), edges: g.bonds.map((b) => [b.a, b.b] as const), elements: g.atoms.map((a) => a.el) });
      return { judged: ringRowsIn(mol, mol.pieces[0]), mirrored: by(-1, 1), turned: by(-1, -1) };
    };
    const row = read("C1CCCCC1c1ccc2c(c1)ccc1ccccc12");
    expect([row.judged.rows.length, row.mirrored.rowRise]).toEqual([1, 1]);
    const pair = read("C1CCCC1c1ccccn1");
    expect([pair.judged.pairs.length, pair.turned.systemsOrder]).toEqual([1, 1]);
    for (const smiles of ["C1CCCCCC(CCCCC1)c1ccc2c(c1)ccc1ccccc12", "C1CCCCCCCCCCC1c1ccccn1"]) {
      const large = read(smiles);
      expect(large.judged, smiles).toEqual({ rows: [], pairs: [] });
      expect([large.mirrored.rowRise, large.turned.systemsOrder], smiles).toEqual([0, 0]);
    }
  });

  it("the way round is today's choice too: laid out with the rules or without, the same drawing, the rules not counted as taking part", () => {
    for (const smiles of [ABIETIC_ACID, NICOTINE]) {
      const [on, off] = [laidOutWithoutForms(fromSmiles(smiles), true), laidOutWithoutForms(fromSmiles(smiles), false)];
      expect(on.engaged, smiles).toBe(false);
      expect(on.laid.x.map((v, i) => [v, on.laid.y[i]]), smiles).toEqual(off.laid.x.map((v, i) => [v, off.laid.y[i]]));
    }
  });

  it("the layout's own reading of a drawing is the measure's", () => {
    for (const smiles of [ABIETIC_ACID, NICOTINE]) {
      const g = fromSmiles(smiles);
      const d = layout2D(g);
      const mol = perceive(g);
      const rows = ringRowsIn(mol, mol.pieces[0]);
      // (mirrored and turned end for end: upside down)
      const flipped: Grown = new Map(d.x.map((v, i) => [i, { x: v, y: -d.y[i] }]));
      const m = measuredAs(smiles, true, 180);
      expect(wayRoundBreaches(rows, flipped), smiles).toBe(m.rowRise + m.systemsOrder);
      expect(wayRoundBreaches(rows, new Map(d.x.map((v, i) => [i, { x: v, y: d.y[i] }]))), smiles).toBe(0);
    }
  });
});
