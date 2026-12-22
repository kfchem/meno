import { beforeEach, describe, expect, it, vi } from "vitest";

// How much is worked out while a long peptide is laid out, counted: the lengths and directions worked out, and the places read.
const work = vi.hoisted(() => ({ ways: 0 }));
vi.mock("../ownMath", async (original) => {
  const own = await original<typeof import("../ownMath")>();
  const counted = <A extends unknown[], T>(f: (...a: A) => T) => (...a: A) => (work.ways++, f(...a));
  return { ...own, hypot: counted(own.hypot), atan2: counted(own.atan2) };
});

import { cellsOf } from "./cells";
import { layout2D, roomForHydrogens, scorer } from "./engine";
import { labelsCrowding, labelsOnVertices, layoutMetrics, readingsChosen, scoreUnder, type Geometry } from "./metrics";
import { perceive, type LayoutInput } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";

type At = { x: number; y: number };

/** A peptide of serine, asparagine and alanine, `n` residues long, laid out, as it is measured. */
function peptide(n: number): Omit<Geometry, "reads"> {
  const input = fromSmiles(Array.from({ length: n }, (_, i) => ["N[C@@H](CO)C(=O)", "N[C@@H](CC(N)=O)C(=O)", "N[C@@H](C)C(=O)"][i % 3]).join("") + "O");
  const out = layout2D(input);
  const heavy = input.atoms.length;
  return {
    x: out.x.slice(0, heavy),
    y: out.y.slice(0, heavy),
    edges: input.bonds.map((b) => [b.a, b.b] as const),
    orders: input.bonds.map((b) => b.order),
    elements: input.atoms.map((a) => a.el),
    hydrogens: input.atoms.map((a) => a.hs ?? 0),
    labelled: input.atoms.map((a) => a.el !== "C"),
    rings: [],
    hydrogenRoom: 1,
    labelRoom: 1,
    inkRoom: 1,
    bends: false,
  };
}
const peptides = new Map([12, 24, 48].map((n) => [n, peptide(n)]));

/** The drawing with atom `a` moved. */
const moved = (g: Omit<Geometry, "reads">, a: number, dx: number, dy: number) => ({ ...g, x: g.x.map((v, i) => (i === a ? v + dx : v)), y: g.y.map((v, i) => (i === a ? v + dy : v)) });
const measured = (g: Omit<Geometry, "reads">, under = Infinity) => scoreUnder(g, under, (cells) => readingsChosen(g, cells));

/** How many places of a drawing's atoms are read while it is measured. */
function placesRead(g: Omit<Geometry, "reads">, under = Infinity): number {
  let read = 0;
  const watched = (v: readonly number[]) =>
    new Proxy(v as number[], {
      get: (on, k) => {
        if (typeof k === "string" && /^\d+$/.test(k)) read++;
        return Reflect.get(on, k);
      },
    });
  measured({ ...g, x: watched(g.x), y: watched(g.y) }, under);
  return read;
}
const endOxygens = (g: Omit<Geometry, "reads">) => g.elements!.flatMap((el, a) => (el === "O" && g.edges.filter((e) => e.includes(a)).length === 1 ? [a] : []));

/** A drawing with its atoms strewn a little off their places, by a fixed draw: labels on bonds, vertices and one another. */
function strewn(g: Omit<Geometry, "reads">, by: number, seed: number): Omit<Geometry, "reads"> {
  let z = seed;
  const off = () => ((z = (z * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5) * by;
  return { ...g, x: g.x.map((v) => v + off()), y: g.y.map((v) => v + off()) };
}

describe("the work of laying out a long peptide", () => {
  beforeEach(() => void (work.ways = 0));

  it("measures a drawing by what lies near each part of it: as much for each residue, however long the peptide", () => {
    const each = [12, 24, 48].map((n) => {
      const g = peptides.get(n)!;
      measured(g);
      // (what is kept of its structure is worked out by now)
      return placesRead(g) / n;
    });
    // (567 or 568 at each length; one look at every atom for each label would come to over 1000 a residue at 48)
    expect(each[2]).toBeLessThan(1.05 * each[0]);
    expect(each[0]).toBeLessThan(700);
  });

  it("works out again only what a move touches, of a drawing measured before", () => {
    for (const n of [12, 24, 48]) {
      const g = peptides.get(n)!;
      layoutMetrics(g);
      work.ways = 0;
      layoutMetrics(g);
      const still = work.ways;
      work.ways = 0;
      layoutMetrics(moved(g, endOxygens(g)[2], 0.1, 0.05));
      // (the lengths and directions round the atom moved: 5, of some 25 for each residue)
      expect(work.ways - still).toBeLessThan(12);
      expect(still).toBeLessThan(8 * n);
    }
  });

  it("leaves a drawing no better than the best so far once that shows, with a part of it measured", () => {
    const g = peptides.get(24)!;
    const best = measured(g);
    for (const a of endOxygens(g).slice(0, 12)) {
      const worse = moved(g, a, 0.3, 0.3);
      expect(measured(worse)).toBeGreaterThan(best);
      expect(placesRead(worse, best)).toBeLessThan(placesRead(worse) / 3);
    }
  });

  it("scores a drawing under its limit as measured whole, to the last digit, and any other as past the limit", () => {
    const g = peptides.get(12)!;
    let [passed, left] = [0, 0];
    for (let k = 1; k <= 40; k++) {
      const trial = strewn(g, k / 40, k);
      const whole = layoutMetrics({ ...trial, reads: readingsChosen(trial) }).score;
      expect(measured(trial)).toBe(whole);
      for (const part of [0.2, 0.5, 0.8, 0.95, 0.999, 1, 1.001, 1.5]) {
        const under = part * whole;
        const s = measured(trial, under);
        if (under >= whole) expect(s).toBe(whole);
        else expect(s).toBeGreaterThan(under);
        if (s === whole) passed++;
        else left++;
      }
    }
    // (some of each)
    expect(passed).toBeGreaterThan(40);
    expect(left).toBeGreaterThan(40);
  });

  it("finds the same labels near one another and on vertices as a look at all of them", () => {
    const g = peptides.get(12)!;
    const [elements, hydrogens, labelled] = [g.elements!, g.hydrogens!, g.labelled!];
    const neighbours = g.x.map((_, a) => g.edges.flatMap(([p, q]) => (p === a ? [q] : q === a ? [p] : [])));
    const bonded = (a: number, b: number) => neighbours[a].includes(b);
    let found = 0;
    for (let k = 1; k <= 30; k++) {
      const { x, y } = strewn(g, k / 10, k);
      // (cells of a drawing whose bonds have no length find all of it)
      const all = cellsOf(x, y, g.edges, 0);
      const vertices = labelsOnVertices(x, y, 1, labelled, bonded, neighbours);
      expect([...vertices]).toEqual([...labelsOnVertices(x, y, 1, labelled, bonded, neighbours, all)]);
      const crowding = labelsCrowding(x, y, 1, elements, hydrogens, labelled, neighbours, bonded);
      expect(crowding).toEqual(labelsCrowding(x, y, 1, elements, hydrogens, labelled, neighbours, bonded, undefined, all));
      expect(readingsChosen({ ...g, x, y })).toEqual(readingsChosen({ ...g, x, y }, all));
      found += vertices.size + crowding.length;
    }
    expect(found).toBeGreaterThan(100);
  });
});

describe("making room for labels", () => {
  // a chain of seven carbons bent round, an OH at each end and one on its middle: the end OH's face to face, their H's running into
  // each other (OH HO), drawn by hand
  const input: LayoutInput = {
    atoms: [{ el: "O", hs: 1 }, ...Array.from({ length: 7 }, () => ({ el: "C" })), { el: "O", hs: 1 }, { el: "O", hs: 1 }],
    bonds: [...Array.from({ length: 8 }, (_, a) => ({ a, b: a + 1, order: 1 })), { a: 4, b: 9, order: 1 }],
  };
  const places: At[] = [[0, 0], [-0.866, -0.5], [-0.866, -1.5], [0, -2], [0.8, -2.6], [1.6, -2], [2.466, -1.5], [2.466, -0.5], [1.6, 0], [0.8, -1.6]].map(([x, y]) => ({ x, y }));
  const mol = perceive(input);
  const piece = places.map((_, a) => a);
  const whole = scorer(mol, piece, [], [], 1, undefined, undefined, 1, 0.3);
  type Drawing = Map<number, At>;
  const written = (p: ReadonlyMap<number, At>) => piece.map((a) => `${p.get(a)!.x} ${p.get(a)!.y}`).join();
  /** The drawing with its atoms strewn up to `by` off their places. */
  const from = (by: number, seed: number): Drawing => {
    const g = strewn({ x: places.map((p) => p.x), y: places.map((p) => p.y), edges: [] }, by, seed);
    return new Map(piece.map((a) => [a, { x: g.x[a], y: g.y[a] }]));
  };
  const room = (start: Drawing, score: (p: Drawing, under?: number) => number, landing: (p: ReadonlyMap<number, At>) => ReadonlySet<string>) =>
    roomForHydrogens(mol, piece, start, whole(start), score, () => false, () => false, () => true, whole.readings, undefined, undefined, landing);
  // (each drawing lands a glyph no other does: of those made with the moves for two H's that meet and without, the second is kept)
  const lands = (p: ReadonlyMap<number, At>) => new Set([written(p)]);

  it("measures no move whole twice, made again without the moves for two labels' H's that meet", () => {
    const seen = new Map<string, number>();
    let again = 0;
    for (let k = 0; k < 20; k++) {
      seen.clear();
      let kept = 0;
      room(
        from(k / 40, k + 1),
        (p, under) => {
          const s = whole(p, under);
          // (one left before it was measured whole may be asked for again, with more allowed it)
          if (s <= (under ?? Infinity)) seen.set(written(p), (seen.get(written(p)) ?? 0) + 1);
          return s;
        },
        (p) => (kept++, lands(p)),
      );
      expect([...seen.values()].filter((n) => n > 1)).toEqual([]);
      if (kept) again++;
    }
    // (where a move for two H's that meet was taken, the drawing was made again, to judge it by)
    expect(again).toBeGreaterThan(5);
  });

  it("measures a move again that was left under a lower limit than it is later asked with", () => {
    // (a score made up: 1 with the first OH moved, 5 with the second, and past the limit no more than that it is past it. With the
    // first OH free, its moves are the best and the second's are left; held, the second's are the best there are)
    const start: Drawing = new Map(places.map((p, a) => [a, p]));
    const off = (p: Drawing, a: number) => p.get(a)!.x !== places[a].x || p.get(a)!.y !== places[a].y;
    let left = 0;
    const score = (p: Drawing, under = Infinity) => {
      const s = off(p, 0) ? (off(p, 8) ? 30 : 1) : off(p, 8) ? 5 : 30;
      if (s <= under) return s;
      left++;
      return under + 1;
    };
    const kept: NonNullable<Parameters<typeof roomForHydrogens>[16]> = new WeakMap();
    const made = (held: number) =>
      roomForHydrogens(mol, piece, start, 20, score, (atoms) => atoms.includes(held), undefined, undefined, undefined, undefined, undefined, undefined, true, false, false, undefined, kept);
    expect(made(-1).score).toBe(1);
    expect(left).toBeGreaterThan(20);
    const second = made(0);
    expect(second.score).toBe(5);
    expect([off(second.pos as Drawing, 0), off(second.pos as Drawing, 8)]).toEqual([false, true]);
  });

  it("makes the drawing it makes with every move measured whole and nothing kept", () => {
    // (a short peptide too, laid out and strewn: moves that bend nothing, a chain atom's angle and one drawn by rule, all in one round)
    const chain = "N[C@@H](CO)C(=O)N[C@@H](CC(N)=O)C(=O)N[C@@H](CO)C(=O)O";
    const short = fromSmiles(chain);
    const laid = layout2D(short);
    const cases = [
      { mol, piece, places, by: 0.05, runs: 20 },
      { mol: perceive(short), piece: short.atoms.map((_, a) => a), places: short.atoms.map((_, a) => ({ x: laid.x[a], y: laid.y[a] })), by: 0.1, runs: 16 },
    ];
    // (a store that keeps nothing: every move made and measured each time it is asked for)
    const forgets = { get: () => undefined, set: () => forgets } as unknown as Parameters<typeof roomForHydrogens>[16];
    const never = () => false;
    let bettered = 0;
    for (const c of cases) {
      const score = scorer(c.mol, c.piece, [], [], 1, undefined, undefined, 1, 0.3);
      const inWords = (p: ReadonlyMap<number, At>) => c.piece.map((a) => `${p.get(a)!.x} ${p.get(a)!.y}`).join();
      for (let k = 0; k < c.runs; k++) {
        const g = strewn({ x: c.places.map((p) => p.x), y: c.places.map((p) => p.y), edges: [] }, k * c.by, k + 1);
        const start: Drawing = new Map(c.piece.map((a) => [a, { x: g.x[a], y: g.y[a] }]));
        const first = score(start);
        for (const landing of [(p: ReadonlyMap<number, At>) => new Set([inWords(p)]), () => new Set<string>()]) {
          const made = (by: typeof whole | ((p: Drawing) => number), kept?: typeof forgets) =>
            roomForHydrogens(c.mol, c.piece, start, first, by, never, never, () => true, score.readings, undefined, undefined, landing, true, false, false, undefined, kept);
          const limited = made(score);
          const all = made((p: Drawing) => score(p), forgets);
          expect(inWords(limited.pos)).toBe(inWords(all.pos));
          expect(limited.score).toBe(all.score);
          if (limited.score < first) bettered++;
        }
      }
    }
    expect(bettered).toBeGreaterThan(40);
  }, 30_000);
});
