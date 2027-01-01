import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { layout2D, measureLaidOut, type Flaws } from "./engine";
import type { Point } from "./geometry";
import { perceive } from "./perceive";
import { notAsGiven } from "./readBack";
import { groupOf, movesOf, openedAt, placesWithin, roomWithin, WITHIN } from "./roomWithin";
import { hydrogenWritten } from "./metrics";
import { hydrogenSpot, segmentMeetsBox } from "./names";
import { fromSmiles } from "./testdata/fromSmiles";
import { roomOut, standsAsItMay } from "./testdata/roomOut";

// Room made within 150 degrees for a ring atom's one group out (./roomWithin): where a group beside it fills every place within, that
// group is moved instead. Known answers: the places within by the construction (a ring atom's group on its ring bonds' outward
// bisector stands 180 - a/2 from each ring bond, a the ring's angle at it; turned off it by t, it opens the wider pair by t), and
// the faults a drawing has, measured on it. Atoms by their index in the SMILES.

const root = fileURLToPath(new URL("../../../", import.meta.url));
const lists = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => lists.find((m) => m.name === name)!.smiles!;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
// (a direction in degrees off another, -180 to 180)
const off = (w: number, from: number) => deg(Math.atan2(Math.sin(w - from), Math.cos(w - from)));

describe("the places within 150 degrees for a ring atom's group", () => {
  it("a six-membered ring's atom (ring bonds 120 apart): its bisector, and 10, 20 and 30 degrees off it either way - at 30 two bonds 150 apart", () => {
    // (ring bonds at 90 and 210 degrees: the outward bisector at -30)
    const places = placesWithin(rad(90), rad(210)).map((w) => off(w, rad(-30)));
    expect(places.map((t) => Math.round(t * 1e6) / 1e6).sort((p, q) => p - q)).toEqual([-30, -20, -10, 0, 10, 20, 30]);
  });

  it("a five-membered ring's (108 apart): 10 and 20 off it, and the last place within at 24; a three-membered ring's (60): the bisector only; under 60, none", () => {
    const five = placesWithin(rad(0), rad(108)).map((w) => off(w, rad(234)));
    expect(five.map((t) => Math.round(t * 1e6) / 1e6).sort((p, q) => p - q)).toEqual([-24, -20, -10, 0, 10, 20, 24]);
    expect(placesWithin(rad(0), rad(60)).map((w) => Math.round(off(w, rad(210)) * 1e6) / 1e6)).toEqual([0]);
    expect(placesWithin(rad(0), rad(50))).toEqual([]);
  });

  it(`opened: two of the atom's bonds more than ${WITHIN} degrees apart, or all three to one side; at ${WITHIN} not`, () => {
    // (ring bonds from atom 0 to 1 and 2 at 90 and 210 degrees; its group, 3, turned t off the bisector at -30)
    const at = (t: number) =>
      new Map([
        [0, { x: 0, y: 0 }],
        [1, { x: Math.cos(rad(90)), y: Math.sin(rad(90)) }],
        [2, { x: Math.cos(rad(210)), y: Math.sin(rad(210)) }],
        [3, { x: Math.cos(rad(-30 + t)), y: Math.sin(rad(-30 + t)) }],
      ]);
    expect(openedAt(at(0), 0, [1, 2], 3)).toBe(false);
    expect(openedAt(at(30), 0, [1, 2], 3)).toBe(false);
    expect(openedAt(at(31), 0, [1, 2], 3)).toBe(true);
    expect(openedAt(at(-31), 0, [1, 2], 3)).toBe(true);
    // (turned past the line straight on from a ring bond: no two more than 150 apart, but all three to one side)
    expect(openedAt(at(-90 - 25), 0, [1, 2], 3)).toBe(true);
  });
});

describe("room made within 150 degrees by moving the group in the way", () => {
  // (measured: ouabain 3.3 to 4.0 s with the Mac at a load of 52, 5.9 s at 140 - not yet on a quiet Mac; so given 2 s)
  it(
    "ouabain: C10's OH (the steroid's C-1) within, 90 degrees from C9's bond and 150 from C11's; C-19 drawn 0.3 longer, upright, its O turned 50 degrees off straight on; C25's OH (C-11) 150 from C12's bond; no fault",
    () => {
      const input = fromSmiles(smilesOf("Ouabain"));
      const out = layout2D(input);
      const way = (a: number, b: number) => Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]);
      const apart = (a: number, b: number, c: number) => Math.abs(off(way(a, b), way(a, c)));
      const length = (a: number, b: number) => Math.hypot(out.x[b] - out.x[a], out.y[b] - out.y[a]);
      const L = length(10, 9);
      // (the 1-OH within: its atom's bonds no more than 150 apart and not to one side, clear where it stands)
      const c1 = roomOut(input, out, 10)!;
      expect(c1.o).toBe(37);
      expect(c1.widest).toBeLessThanOrEqual(WITHIN + 1e-9);
      expect(c1.oneSide).toBe(false);
      expect(c1.clearAsDrawn).toBe(true);
      expect(standsAsItMay(c1)).toBe(true);
      expect(apart(10, 9, 37)).toBeCloseTo(90, 6);
      expect(apart(10, 11, 37)).toBeCloseTo(150, 6);
      // (the room made: C-19 upright and 0.3 longer, its O turned from straight on by 50 degrees; the 11-OH within)
      expect(off(way(11, 35), rad(90))).toBeCloseTo(0, 6);
      expect(length(11, 35) / L).toBeCloseTo(1.3, 6);
      expect(180 - apart(35, 11, 36)).toBeCloseTo(50, 6);
      const c11 = roomOut(input, out, 25)!;
      expect(c11.widest).toBeLessThanOrEqual(WITHIN + 1e-9);
      expect(apart(25, 12, 26)).toBeCloseTo(150, 6);
      expect(apart(25, 24, 26)).toBeCloseTo(90, 6);
      expect(standsAsItMay(c11)).toBe(true);
      const m = measureLaidOut(input, out);
      expect({ overlaps: m.overlaps, crossings: m.crossings, clashes: m.clashes, hydrogensInTheWay: m.hydrogensInTheWay, crowdedLabels: m.crowdedLabels }).toEqual({
        overlaps: 0,
        crossings: 0,
        clashes: 0,
        hydrogensInTheWay: 0,
        crowdedLabels: 0,
      });
      expect(notAsGiven(input, out)).toEqual([]);
    },
    measured(2_000),
  );
});

describe("room made within: what is taken, and what never is", () => {
  // (ouabain as drawn, its C10's OH turned back out to 170 degrees, 160 from C11's bond, as it stood before room was made; every
  // drawing but this one said to have no fault and to be less bent, so a way is taken wherever one is tried)
  const input = fromSmiles(smilesOf("Ouabain"));
  const mol = perceive(input);
  const d = layout2D(input);
  const piece = [...mol.el.keys()];
  const start = new Map<number, Point>(d.x.map((x, k) => [k, { x, y: d.y[k] }]));
  const length = Math.hypot(d.x[37] - d.x[10], d.y[37] - d.y[10]);
  start.set(37, { x: d.x[10] + length * Math.cos(rad(170)), y: d.y[10] + length * Math.sin(rad(170)) });
  const outs = new Map([[10, { ring: [9, 11], o: 37 }]]);
  const faults = (n: (pos: Map<number, Point>) => number): Flaws => Object.assign((pos: Map<number, Point>) => [n(pos), 0, 0, 0], { rough: (pos: Map<number, Point>) => [n(pos), 0, 0] });
  const onlyStart = faults((pos) => (pos === start ? 1 : 0));
  const lessBent = (pos: Map<number, Point>) => (pos === start ? 1 : 0);
  const room = (finished: Flaws, opens: () => number[], bend = lessBent, movable: (side: readonly number[]) => boolean = () => true) =>
    roomWithin(mol, piece, start, outs, finished, bend, movable, () => true, opens);

  it(
    "opened, it is set within, its ring system as it was",
    () => {
      expect(openedAt(start, 10, [9, 11], 37)).toBe(true);
      const out = room(onlyStart, () => []);
      expect(out).not.toBe(start);
      expect(openedAt(out, 10, [9, 11], 37)).toBe(false);
      for (const a of [8, 9, 10, 11, 12, 16, 17]) expect(out.get(a), `atom ${a}`).toEqual(start.get(a));
    },
    measured(1_000),
  );

  it(
    "where nothing may be drawn longer, a way is still taken, and no bond in it is drawn longer - though a longer one is said to be less bent",
    () => {
      const length = (pos: Map<number, Point>, a: number, b: number) => Math.hypot(pos.get(b)!.x - pos.get(a)!.x, pos.get(b)!.y - pos.get(a)!.y);
      const longerLessBent = (pos: Map<number, Point>) => (pos === start ? Infinity : -input.bonds.reduce((sum, { a, b }) => sum + length(pos, a, b), 0));
      const out = roomWithin(mol, piece, start, outs, onlyStart, longerLessBent, () => true, () => false, () => []);
      expect(out).not.toBe(start);
      for (const { a, b } of input.bonds) expect(length(out, a, b), `${a}-${b}`).toBeCloseTo(length(start, a, b), 9);
    },
    measured(1_000),
  );

  it("the 19-CH2OH's O, in the way: its group the O alone, hung from C-19, which hangs from C-10 and may be drawn longer along that bond - where it may be", () => {
    const apart = new Set([10, 37, 9, 11]);
    expect(groupOf(mol, piece, 36, apart, () => true, () => true)).toEqual({ side: [36], root: 35, from: 11 });
    expect(groupOf(mol, piece, 36, apart, () => true, () => false)).toEqual({ side: [36], root: 35, from: null });
  });

  it("its moves: turned about C-19 every 10 degrees that leaves 120 at it, each drawn 0.2 and 0.4 longer, and all again with C-19 0.3 longer, upright - none longer where none may be", () => {
    const length = (pos: Map<number, Point>, a: number, b: number) => Math.hypot(pos.get(b)!.x - pos.get(a)!.x, pos.get(b)!.y - pos.get(a)!.y);
    // (as `groupOf` gives the group each way)
    const held = movesOf(mol, start, { side: [36], root: 35, from: null }, outs, () => false);
    const free = movesOf(mol, start, { side: [36], root: 35, from: 11 }, outs, () => true);
    expect(free.length).toBe(6 * held.length);
    for (const pos of held) {
      expect(length(pos, 11, 35)).toBeCloseTo(length(start, 11, 35), 9);
      expect(length(pos, 35, 36)).toBeCloseTo(length(start, 35, 36), 9);
    }
    expect(Math.max(...free.map((pos) => length(pos, 11, 35) - length(start, 11, 35)))).toBeCloseTo(0.3, 9);
    expect(Math.max(...free.map((pos) => length(pos, 35, 36) - length(start, 35, 36)))).toBeCloseTo(0.4, 9);
    const up = (pos: Map<number, Point>) => (Math.atan2(pos.get(35)!.y - pos.get(11)!.y, pos.get(35)!.x - pos.get(11)!.x) * 180) / Math.PI;
    for (const pos of free) expect(up(pos)).toBeCloseTo(up(start), 9);
  });

  it(
    "none is taken that opens another ring atom with one group out, nor one with more faults roughly or in full, nor one no less bent, nor any where its group may not move; not opened, it is left",
    () => {
      expect(room(onlyStart, () => [25])).toBe(start);
      expect(room(faults((pos) => (pos === start ? 0 : 1)), () => [])).toBe(start);
      // (no fault roughly, its H's on centres not drawn, but one more in full: not taken either)
      const worseInFull: Flaws = Object.assign((pos: Map<number, Point>) => [pos === start ? 0 : 1, 0, 0, 0], { rough: (pos: Map<number, Point>) => [pos === start ? 1 : 0, 0, 0] });
      expect(room(worseInFull, () => [])).toBe(start);
      expect(room(onlyStart, () => [], () => 1)).toBe(start);
      expect(room(onlyStart, () => [], lessBent, (side) => !side.includes(37))).toBe(start);
      const within = new Map(start);
      within.set(37, { x: d.x[37], y: d.y[37] });
      expect(roomWithin(mol, piece, within, outs, onlyStart, lessBent, () => true, () => true, () => [])).toBe(within);
    },
    measured(1_000),
  );

  it(
    "ginkgolide B's C22, its OH leaned out of a narrow gap as placed: a way taken, where every way is said to be better, brings no label's H - its whole letter - onto a bond it was clear of",
    () => {
      const gk = fromSmiles(smilesOf("Ginkgolide B"));
      const m = perceive(gk);
      const drawn = layout2D(gk);
      const at = new Map<number, Point>(drawn.x.map((x, k) => [k, { x, y: drawn.y[k] }]));
      const ring = m.neighbours[22].filter((b) => m.ringBonds.has(b < 22 ? `${b},22` : `22,${b}`));
      const o = m.neighbours[22].find((b) => !ring.includes(b) && m.el[b] === "O")!;
      expect([ring.sort((p, q) => p - q), o]).toEqual([[15, 23], 28]);
      expect(openedAt(at, 22, ring, o)).toBe(true);
      const better = faults((pos) => (pos === at ? 1 : 0));
      const out = roomWithin(m, [...m.el.keys()], at, new Map([[22, { ring, o }]]), better, (pos) => (pos === at ? 1 : 0), () => true, () => true, () => []);
      expect(out).not.toBe(at);
      // (each label's H where the drawing writes it, its letter 0.35 of a bond either way, and the bonds it meets)
      const letterOn = (pos: Map<number, Point>) => {
        const hits = new Set<string>();
        gk.atoms.forEach((atom, v) => {
          if (atom.el === "C" || !(m.hs[v] > 0)) return;
          const p = pos.get(v)!;
          const h = hydrogenWritten(hydrogenSpot(m.neighbours[v].map((b) => { const q = pos.get(b)!; const d = Math.hypot(q.x - p.x, q.y - p.y); return { x: (q.x - p.x) / d, y: (q.y - p.y) / d }; })), m.hs[v]);
          const box = { x0: p.x + h.x - 0.35, x1: p.x + h.x + 0.35, y0: p.y + h.y - 0.35, y1: p.y + h.y + 0.35 };
          for (const { a, b } of gk.bonds) if (a !== v && b !== v && segmentMeetsBox(pos.get(a)!, pos.get(b)!, box)) hits.add(`${v}:${a}-${b}`);
        });
        return hits;
      };
      const before = letterOn(at);
      expect([...letterOn(out)].filter((k) => !before.has(k))).toEqual([]);
    },
    measured(1_000),
  );
});
