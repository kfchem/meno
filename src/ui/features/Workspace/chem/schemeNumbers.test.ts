import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { acetoneEnol, molecule, place } from "../../../../lib/chem/reactionMap.fixtures";
import type { ArrowAtomMap } from "../store/types";
import { closingSaid, notNumberedSaid, numberingWords } from "./atomMap";
import { aloneNumbers, schemeNumbers, type SchemeMap } from "./schemeNumbers";

/**
 * One numbering along a scheme (docs/ATOM-MAPPING.md, *Along a scheme*): maps made here by hand - each side's atoms, the drawn atom each
 * is, and which Before atom each After atom is made from - so that what every number should be is known before the scheme numbers them.
 * Each atom is named after where it comes from: an After atom bears its Before atom's name.
 */

type V = [number, number, number];
type Named = Record<string, [string, V]>;
type Side = { names: string[]; side: ArrowAtomMap["reactant"] };

/** A side from named atoms in 3D, in `order`, each drawn atom by its id in `ids`; the others - hydrogens made for a map - none. */
function sideOf(atoms: Named, bonds: [string, string, number][], ids: Record<string, number>, order: string[] = Object.keys(atoms)): Side {
  const m = molecule(atoms, bonds, order, { jitter: false });
  return { names: order, side: { atoms: m.atoms.map((a) => ({ ...a })), bonds: m.bonds, drawnFrom: order.map((n) => ids[n] ?? null) } };
}

/** Heavy atoms only, drawn: each name its element (its first letters) and its drawn atom; bonds between names. */
function drawn(ids: Record<string, number>, bonds: [string, string, number][] = []): Side {
  const atoms: Named = {};
  Object.keys(ids).forEach((n, i) => (atoms[n] = [n.replace(/[0-9'a-z].*$/, ""), [1.5 * i, 0, 0]]));
  return sideOf(atoms, bonds, ids);
}

/** Two sides put together, one after the other: a side of two structures. */
function both(p: Side, q: Side): Side {
  const n = p.side.atoms.length;
  return {
    names: [...p.names, ...q.names],
    side: {
      atoms: [...p.side.atoms, ...q.side.atoms.map((a) => ({ ...a, x: a.x + 20 }))],
      bonds: [...p.side.bonds, ...q.side.bonds.map((b) => ({ ...b, a1: b.a1 + n, a2: b.a2 + n }))],
      drawnFrom: [...p.side.drawnFrom, ...q.side.drawnFrom],
    },
  };
}

/** A map from Before to After: each After atom made from the Before atom of its name (or of the name `from` gives it); -1 where none is. */
function mapOf(before: Side, after: Side, from: Record<string, string> = {}, more: Partial<ArrowAtomMap> = {}): ArrowAtomMap {
  const mapping = after.names.map((n) => before.names.indexOf(from[n] ?? n));
  return { drawnAs: "", reactant: before.side, product: after.side, maps: [mapping], complete: mapping.every((i) => i >= 0), chosen: 0, shown: true, ...more };
}

/** Where a map stands on the page, in bond lengths: its arrow's middle. */
const at = (map: ArrowAtomMap, x: number, y = 0): SchemeMap => ({ map, at: { x: x * L, y: y * L } });

/** Each named atom's number on a side, by name. */
const byName = (s: Side, numbers: number[]) => Object.fromEntries(s.names.map((n, i) => [n, numbers[i]]));

/** No number twice on one side of any map: different atoms, different numbers. */
function eachOnce(schemes: ReturnType<typeof schemeNumbers>) {
  for (const m of schemes.maps)
    for (const side of [m.before, m.after]) {
      const ns = side.filter((k) => k > 0);
      expect(new Set(ns).size).toBe(ns.length);
    }
}

// ---- acetone -> its enol -> + iodomethane -> 2-methoxypropene + HI, every hydrogen an atom (lib/chem/reactionMap.fixtures `acetoneEnol`)

const R_NAMES = ["C1", "C2", "C3", "O", "Hm0", "Hm1", "Hm2", "Hn0", "Hn1", "Hn2"];
const ENOL_BONDS: [string, string, number][] = [["C1", "C2", 2], ["C2", "C3", 1], ["C2", "O", 1], ["O", "Hm0", 1], ["C1", "Hm1", 1], ["C1", "Hm2", 1], ["C3", "Hn0", 1], ["C3", "Hn1", 1], ["C3", "Hn2", 1]];

/** A molecule of the fixture as named atoms: its `names`, in its order. */
const named = (m: { atoms: { el: string; x: number; y: number; z: number }[] }, names: string[]): Named => Object.fromEntries(names.map((n, i) => [n, [m.atoms[i].el, [m.atoms[i].x, m.atoms[i].y, m.atoms[i].z]]]));

/**
 * Acetone (drawn 1 to 4: C1, C2, C3, O) -> its enol (11 to 14), the enol + iodomethane (21 C, 22 I) -> 2-methoxypropene (31 to 34 as the
 * enol's, 35 its O-methyl's C) + HI (36). The enol's second copy - in the second map - its atoms in another order, where the first has them.
 */
function methylEther(enolBonds = ENOL_BONDS) {
  const ae = acetoneEnol();
  const acetone = sideOf(named(ae.reactant, R_NAMES), [], { C1: 1, C2: 2, C3: 3, O: 4 }, R_NAMES);
  acetone.side.bonds = ae.reactant.bonds;
  const enolAtoms = named(ae.product, ae.productOrder);
  const enol = sideOf(enolAtoms, ENOL_BONDS, { C1: 11, C2: 12, C3: 13, O: 14 }, ae.productOrder);
  const first = mapOf(acetone, enol);
  // (the enol again, its atoms the other way round)
  const enolAgain = sideOf(enolAtoms, enolBonds, { C1: 11, C2: 12, C3: 13, O: 14 }, [...ae.productOrder].reverse());
  const ci: V = [0, 0, 10];
  const iodine: V = [2.14, 0, 10];
  const mei = sideOf(
    { Ci: ["C", ci], I: ["I", iodine], Hi0: ["H", place([0, 1, 10], iodine, ci, 1.09, 109.5, 0)], Hi1: ["H", place([0, 1, 10], iodine, ci, 1.09, 109.5, 120)], Hi2: ["H", place([0, 1, 10], iodine, ci, 1.09, 109.5, 240)] },
    [["Ci", "I", 1], ["Ci", "Hi0", 1], ["Ci", "Hi1", 1], ["Ci", "Hi2", 1]],
    { Ci: 21, I: 22 },
  );
  const ether = sideOf(
    { ...Object.fromEntries(Object.entries(enolAtoms).filter(([n]) => n !== "Hm0")), Ci: ["C", [0, 2.8, 0]], Hi0: ["H", [0.5, 3.3, 0.9]], Hi1: ["H", [0.5, 3.3, -0.9]], Hi2: ["H", [-1, 3.1, 0]] },
    [["C1", "C2", 2], ["C2", "C3", 1], ["C2", "O", 1], ["O", "Ci", 1], ["C1", "Hm1", 1], ["C1", "Hm2", 1], ["C3", "Hn0", 1], ["C3", "Hn1", 1], ["C3", "Hn2", 1], ["Ci", "Hi0", 1], ["Ci", "Hi1", 1], ["Ci", "Hi2", 1]],
    { C1: 31, C2: 32, C3: 33, O: 34, Ci: 35 },
  );
  const hi = sideOf({ I: ["I", [0, 0, -10]], Hm0: ["H", [1.61, 0, -10]] }, [["I", "Hm0", 1]], { I: 36 });
  const second = mapOf(both(enolAgain, mei), both(ether, hi));
  return { acetone, enol, first, enolAgain, mei, ether, hi, second, reagents: both(enolAgain, mei), products: both(ether, hi) };
}

// ---- the same scheme heavy atoms only, and a third step: 2-methoxypropene + water -> acetone (drawn again: 61 to 64) + methanol (65 C, 66 O)

const ACETONE = drawn({ C1: 1, C2: 2, C3: 3, O: 4 });
const ENOL = drawn({ C1: 11, C2: 12, C3: 13, O: 14 });
const ENOL_MEI = both(ENOL, drawn({ Ci: 21, I: 22 }));
const ETHER_HI = both(drawn({ C1: 31, C2: 32, C3: 33, O: 34, Ci: 35 }), drawn({ I: 36 }));
const ETHER_WATER = both(drawn({ C1: 31, C2: 32, C3: 33, O: 34, Ci: 35 }), drawn({ Ow: 51 }));
// (the ketone's O is water's, methanol's O the ether's: its C2 takes water and gives up methanol, O and methyl together)
const ACETONE_METHANOL = both(drawn({ C1: 61, C2: 62, C3: 63, Ow: 64 }), drawn({ Ci: 65, O: 66 }));
const ENOLISED = mapOf(ACETONE, ENOL);
const METHYLATED = mapOf(ENOL_MEI, ETHER_HI);
const HYDROLYSED = mapOf(ETHER_WATER, ACETONE_METHANOL);

describe("one numbering along a scheme", () => {
  it("two steps: acetone's heavy atoms 1 to 4, iodomethane's C and I joining 5 and 6, then every hydrogen of the scheme, 7 to 15", () => {
    const s = methylEther();
    const out = schemeNumbers([at(s.first, 0), at(s.second, 10)]);
    expect(out.schemes).toHaveLength(1);
    expect(out.schemes[0].maps).toEqual([0, 1]);
    const [first, second] = out.maps;
    // (acetone in its own order, heavy atoms first; its hydrogens after every heavy atom of the scheme - iodomethane's C and I among them)
    expect(byName(s.acetone, first.before)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4, Hm0: 7, Hm1: 8, Hm2: 9, Hn0: 10, Hn1: 11, Hn2: 12 });
    // (the enol: each atom its acetone atom's number - in the first map, and in the second's copy of it, the other way round)
    expect(byName(s.enol, first.after)).toEqual(byName(s.acetone, first.before));
    expect(byName(s.reagents, second.before)).toEqual({ ...byName(s.acetone, first.before), Ci: 5, I: 6, Hi0: 13, Hi1: 14, Hi2: 15 });
    // (the ether and HI: the O-methyl iodomethane's C, HI's I its I and its H the enol's O-H - acetone's Hm0)
    expect(byName(s.products, second.after)).toEqual({ ...byName(s.acetone, first.before), Ci: 5, I: 6, Hm0: 7, Hi0: 13, Hi1: 14, Hi2: 15 });
    expect(second.closing).toEqual([]);
    // (a chain: no map closes a ring)
    expect(out.maps.map((m) => m.ring)).toEqual([false, false]);
    expect(second.notNumbered).toEqual({ before: [], after: [] });
    eachOnce(out);
    // (the second step alone numbers itself: the enol's hydrogens as its copy holds them, the O-H 10 - not acetone's 7)
    expect(byName(s.reagents, aloneNumbers(s.second).before).Hm0).toBe(10);
  });

  it("three steps: water joining in the third takes 7 - never 6, the number iodine left with in HI - and acetone drawn again is numbered as made", () => {
    const out = schemeNumbers([at(ENOLISED, 0), at(METHYLATED, 10), at(HYDROLYSED, 20)]);
    expect(out.schemes).toEqual([{ maps: [0, 1, 2], own: null }]);
    const [, second, third] = out.maps;
    expect(byName(ACETONE, out.maps[0].before)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4 });
    expect(byName(ETHER_HI, second.after)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4, Ci: 5, I: 6 });
    expect(byName(ETHER_WATER, third.before)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4, Ci: 5, Ow: 7 });
    // (acetone again: its O water's, 7; methanol the ether's O and methyl, 4 and 5)
    expect(byName(ACETONE_METHANOL, third.after)).toEqual({ C1: 1, C2: 2, C3: 3, Ow: 7, Ci: 5, O: 4 });
    eachOnce(out);
  });

  it("a step taken out of the middle: the later part its own scheme, numbered from its own first reactants", () => {
    const out = schemeNumbers([at(ENOLISED, 0), at(HYDROLYSED, 20)]);
    expect(out.schemes.map((s) => s.maps)).toEqual([[0], [1]]);
    expect(out.maps.map((m) => m.scheme)).toEqual([0, 1]);
    expect(byName(ACETONE, out.maps[0].before)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4 });
    expect(byName(ETHER_WATER, out.maps[1].before)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4, Ci: 5, Ow: 6 });
    // (as each alone: two schemes, each from 1)
    expect(out.maps[1].before).toEqual(aloneNumbers(HYDROLYSED).before);
    // (and put back: one scheme again, as before)
    expect(byName(ETHER_WATER, schemeNumbers([at(ENOLISED, 0), at(METHYLATED, 10), at(HYDROLYSED, 20)]).maps[2].before).Ow).toBe(7);
  });

  it("where the order is open, the page's reading order decides - rows down the page, each from the left - never the order the maps were made in", () => {
    // (X -> Z and Y -> W start one scheme each way, Z + W -> V joins them)
    const X = drawn({ C1: 1, C2: 2 });
    const Z = drawn({ C1: 11, C2: 12 });
    const Y = drawn({ N1: 21, N2: 22 });
    const W = drawn({ N1: 31, N2: 32 });
    const V = both(drawn({ C1: 41, C2: 42 }), drawn({ N1: 43, N2: 44 }));
    const fromX = mapOf(X, Z);
    const fromY = mapOf(Y, W);
    const joined = mapOf(both(Z, W), V);
    const xFirst = (given: SchemeMap[]) => {
      const out = schemeNumbers(given);
      const k = given.findIndex((g) => g.map === fromX);
      eachOnce(out);
      return out.maps[k].before;
    };
    // (X -> Z left of Y -> W in one row: X first, whichever was given first)
    expect(xFirst([at(fromX, 0), at(fromY, 8), at(joined, 16)])).toEqual([1, 2]);
    expect(xFirst([at(joined, 16), at(fromY, 8), at(fromX, 0)])).toEqual([1, 2]);
    // (Y -> W a row above: Y first)
    expect(xFirst([at(fromX, 0), at(fromY, 8, 4), at(joined, 16)])).toEqual([3, 4]);
    // (a little off the row, under half a bond: still one row)
    expect(xFirst([at(fromX, 0, 0.3), at(fromY, 8), at(joined, 16)])).toEqual([1, 2]);
    // (a branch - X to Z, and X to W' - shares X: numbered once, whichever is read first)
    const Wx = drawn({ C1: 51, C2: 52 });
    const branch = mapOf(X, Wx, { C1: "C2", C2: "C1" });
    for (const given of [[at(fromX, 0), at(branch, 0, -4)], [at(branch, 0, 4), at(fromX, 0)]]) {
      const out = schemeNumbers(given);
      expect(out.schemes).toHaveLength(1);
      const n = (m: ArrowAtomMap) => out.maps[given.findIndex((g) => g.map === m)];
      expect(n(fromX).before).toEqual([1, 2]);
      expect(n(branch).before).toEqual([1, 2]);
      expect(n(branch).after).toEqual([2, 1]);
    }
  });

  it("a ring closing back on its first structure: that keeps its numbers; the closing step's numbers that changed places said - and its file numbers each atom as made", () => {
    const X = drawn({ C1: 1, C2: 2, C3: 3 });
    const Y = drawn({ C1: 11, C2: 12, C3: 13 });
    const there = mapOf(X, Y);
    // (back: X's C2 made from Y's C3, its C3 from Y's C2)
    const back = mapOf(Y, X, { C2: "C3", C3: "C2" });
    for (const given of [[at(there, 0), at(back, 0, -4)], [at(back, 0, -4), at(there, 0)]]) {
      const out = schemeNumbers(given);
      const n = (m: ArrowAtomMap) => out.maps[given.findIndex((g) => g.map === m)];
      expect(n(there).before).toEqual([1, 2, 3]);
      expect(n(there).after).toEqual([1, 2, 3]);
      expect(n(back).before).toEqual([1, 2, 3]);
      expect(n(back).after).toEqual([1, 2, 3]);
      expect(n(there).closing).toEqual([]);
      expect(n(back).closing).toEqual([2, 3]);
      // (X -> Y -> X: both maps on the ring)
      expect([n(there).ring, n(back).ring]).toEqual([true, true]);
      expect(closingSaid(n(back).closing, n(back).ring)).toBe("Back at the start: 2 and 3 have changed places");
      expect(n(back).file).toEqual({ before: [1, 2, 3], after: [1, 3, 2] });
    }
    // (the ring started where the page is read first: the closing step there)
    const lower = schemeNumbers([at(there, 0, -4), at(back, 0)]);
    expect(lower.schemes[0].maps).toEqual([1, 0]);
    expect(lower.maps[0].closing).toEqual([2, 3]);
    expect(lower.maps[1].closing).toEqual([]);
  });

  it("says a closing past six atoms by how many, one or a few by their numbers - on a ring's start, or on a structure reached by another route", () => {
    expect(closingSaid([], true)).toBeNull();
    expect(closingSaid([], false)).toBeNull();
    expect(closingSaid([4], true)).toBe("Back at the start: 4 has changed places");
    expect(closingSaid([4, 6], true)).toBe("Back at the start: 4 and 6 have changed places");
    expect(closingSaid([1, 2, 3, 4, 5, 6], true)).toBe("Back at the start: 1, 2, 3, 4, 5 and 6 have changed places");
    expect(closingSaid(Array.from({ length: 14 }, (_, i) => i + 1), true)).toBe("Back at the start: 14 atoms under other numbers");
    expect(closingSaid([4], false)).toBe("Reached by another route: 4 has changed places");
    expect(closingSaid([4, 6], false)).toBe("Reached by another route: 4 and 6 have changed places");
    expect(closingSaid(Array.from({ length: 14 }, (_, i) => i + 1), false)).toBe("Reached by another route: 14 atoms under other numbers");
  });

  it("a structure reached by another route - two routes joined, no ring - keeps both sides' numbers, and its step says so in its own words", () => {
    const X = drawn({ C1: 1, C2: 2, C3: 3 });
    const Y = drawn({ C1: 11, C2: 12, C3: 13 });
    const Z = drawn({ C1: 21, C2: 22, C3: 23 });
    // (X -> Y -> Z, and X -> Z straight: its Z's C2 made from X's C3, its C3 from X's C2)
    const xy = mapOf(X, Y);
    const yz = mapOf(Y, Z);
    const xz = mapOf(X, Z, { C2: "C3", C3: "C2" });
    // (X -> Z read last, a row below: it reaches Z, numbered already by way of Y; read first, a row above: Y -> Z reaches the Z it numbered)
    for (const [y, last] of [[-4, xz], [4, yz]] as const) {
      const given = [at(xy, 0), at(yz, 10), at(xz, 5, y)];
      const out = schemeNumbers(given);
      const n = (m: ArrowAtomMap) => out.maps[given.findIndex((g) => g.map === m)];
      expect(out.schemes).toHaveLength(1);
      expect(n(xy).before).toEqual([1, 2, 3]);
      expect(n(last).closing).toEqual([2, 3]);
      for (const m of [xy, yz, xz]) {
        expect(n(m).ring).toBe(false);
        if (m !== last) expect(n(m).closing).toEqual([]);
      }
      expect(closingSaid(n(last).closing, n(last).ring)).toBe("Reached by another route: 2 and 3 have changed places");
      eachOnce(out);
    }
  });

  it("a change among hydrogens alone is not said: back at acetone with two of a methyl's hydrogens swapped says nothing; with two carbons swapped as well, only the carbons", () => {
    const s = methylEther();
    // (the enol back to acetone - the same two drawings, the same molecules in 3D: a ring of two steps)
    const back = (from: Record<string, string>) => {
      const map = mapOf(s.enol, s.acetone, from);
      const out = schemeNumbers([at(s.first, 0), at(map, 0, -4)]);
      expect(out.schemes[0].maps).toEqual([0, 1]);
      // (no iodomethane here: the hydrogens 5 on)
      expect(byName(s.acetone, out.maps[0].before)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4, Hm0: 5, Hm1: 6, Hm2: 7, Hn0: 8, Hn1: 9, Hn2: 10 });
      expect(out.maps[1].ring).toBe(true);
      return out.maps[1];
    };
    // (C3's hydrogens 8 and 9 made each from the other: a change among hydrogens alone)
    const hydrogens = back({ Hn0: "Hn1", Hn1: "Hn0" });
    expect(hydrogens.closing).toEqual([]);
    expect(closingSaid(hydrogens.closing, hydrogens.ring)).toBeNull();
    // (C1 and C3 too: 1 and 3 said, never 8 and 9)
    const carbons = back({ Hn0: "Hn1", Hn1: "Hn0", C1: "C3", C3: "C1" });
    expect(carbons.closing).toEqual([1, 3]);
    expect(closingSaid(carbons.closing, carbons.ring)).toBe("Back at the start: 1 and 3 have changed places");
  });

  it("two drawings of one compound: two schemes, each from 1, until a map made between them joins them", () => {
    const X = drawn({ C1: 1, C2: 2, O: 3 });
    const Y = drawn({ C1: 11, C2: 12, O: 13 });
    // (Y drawn again, its atoms in another order; and what is made of it)
    const Y2 = drawn({ O: 23, C2: 22, C1: 21 });
    const Z = drawn({ C1: 31, C2: 32, O: 33 });
    const made = mapOf(X, Y);
    const then = mapOf(Y2, Z);
    const apart = schemeNumbers([at(made, 0), at(then, 20)]);
    expect(apart.schemes).toHaveLength(2);
    expect(apart.maps[1].before).toEqual([1, 2, 3]);
    // (a map between the two drawings, a person's: one scheme; the second drawing each atom its first's number)
    const same = mapOf(Y, Y2);
    const joined = schemeNumbers([at(made, 0), at(then, 20), at(same, 10, -4)]);
    expect(joined.schemes).toHaveLength(1);
    expect(byName(Y2, joined.maps[1].before)).toEqual({ C1: 1, C2: 2, O: 3 });
    expect(byName(Z, joined.maps[1].after)).toEqual({ C1: 1, C2: 2, O: 3 });
    eachOnce(joined);
  });

  it("a cycle of structures, mapped each to the next round it: one scheme, each atom one number all the way round", () => {
    const P = drawn({ C1: 1, C2: 2, N: 3 });
    const Q = drawn({ C1: 11, C2: 12, N: 13 });
    const R = drawn({ C1: 21, C2: 22, N: 23 });
    // (round the circle: P at the top, Q lower right, R lower left; each map halfway between its two)
    const out = schemeNumbers([at(mapOf(P, Q), 3, -2), at(mapOf(Q, R), 0, -5), at(mapOf(R, P), -3, -2)]);
    expect(out.schemes).toHaveLength(1);
    // (a ring: started from the map read first - the upper row's left one, R -> P - then on round it)
    expect(out.schemes[0].maps).toEqual([2, 0, 1]);
    for (const m of out.maps) {
      expect(m.before).toEqual([1, 2, 3]);
      expect(m.after).toEqual([1, 2, 3]);
      expect(m.closing).toEqual([]);
      expect(m.ring).toBe(true);
    }
  });

  it("a partial map numbers the atoms it pairs; its Before's others are counted, so another map of that Before numbers them alike", () => {
    // (X's O, between its carbons, paired by the first map with none: an N stands there in Y)
    const X = drawn({ C1: 1, O: 3, C2: 2 });
    const Y = drawn({ C1: 11, N: 13, C2: 12 });
    const Z = drawn({ C1: 21, O: 23, C2: 22 });
    const partial = mapOf(X, Y);
    expect(partial.complete).toBe(false);
    const out = schemeNumbers([at(partial, 0), at(mapOf(X, Z), 0, -4)]);
    expect(out.maps[0].before).toEqual([1, 0, 3]);
    expect(out.maps[0].after).toEqual([1, 0, 3]);
    expect(out.maps[1].before).toEqual([1, 2, 3]);
    expect(out.maps[1].after).toEqual([1, 2, 3]);
  });

  it("hydrogens of a second copy not tied to the first's: not numbered, nor the atoms paired with them - and said", () => {
    // (the second map's enol its O-H on C1: not the first's enol, so its hydrogens cannot be told apart from the first's)
    const s = methylEther(ENOL_BONDS.map(([a, b, o]) => (b === "Hm0" ? ["C1", "Hm0", 1] : [a, b, o])));
    const out = schemeNumbers([at(s.first, 0), at(s.second, 10)]);
    const [first, second] = out.maps;
    expect(byName(s.acetone, first.before)).toEqual({ C1: 1, C2: 2, C3: 3, O: 4, Hm0: 7, Hm1: 8, Hm2: 9, Hn0: 10, Hn1: 11, Hn2: 12 });
    const before = byName(s.reagents, second.before);
    expect([before.C1, before.O, before.Ci, before.I, before.Hi0]).toEqual([1, 4, 5, 6, 13]);
    expect(["Hm0", "Hm1", "Hm2", "Hn0", "Hn1", "Hn2"].map((n) => before[n])).toEqual([0, 0, 0, 0, 0, 0]);
    expect(byName(s.products, second.after).Hm0).toBe(0);
    expect(second.notNumbered).toEqual({ before: ["H", "H", "H", "H", "H", "H"], after: ["H", "H", "H", "H", "H", "H"] });
    expect(notNumberedSaid(second.notNumbered, ["the reactants", "the products"])).toBe("Not numbered: 6 H of the reactants; 6 H of the products");
    expect(notNumberedSaid(first.notNumbered, ["Before", "After"])).toBeNull();
    eachOnce(out);
  });

  it("a closing step that would give an atom a number its side holds already: a new number instead", () => {
    // (X -> Y; Y + methane's C -> Z; Z -> X + V: X's C1 made from Z's C3, and V's C - drawn for the first time - from Z's C1, whose
    //  number, 1, X's C1 holds already)
    const X = drawn({ C1: 1, C2: 2 });
    const Y = drawn({ C1: 11, C2: 12 });
    const Z = drawn({ C1: 21, C2: 22, C3: 23 });
    const XV = both(X, drawn({ C3: 41 }));
    const out = schemeNumbers([at(mapOf(X, Y), 0), at(mapOf(both(Y, drawn({ C3: 31 })), Z), 10), at(mapOf(Z, XV, { C1: "C3", C3: "C1" }), 20)]);
    const last = out.maps[2];
    expect(byName(Z, last.before)).toEqual({ C1: 1, C2: 2, C3: 3 });
    expect(byName(XV, last.after)).toEqual({ C1: 1, C2: 2, C3: 4 });
    expect(last.file.after).toEqual([3, 2, 1]);
    eachOnce(out);
  });

  it("Meno's own order said for the whole scheme only where every map that numbers atoms first was renumbered", () => {
    const own = (map: ArrowAtomMap): ArrowAtomMap => ({ ...map, numbers: map.reactant.atoms.map((_, i) => i + 1), own: map.reactant.atoms.map((_, i) => i) });
    expect(schemeNumbers([at(own(ENOLISED), 0), at(METHYLATED, 10)]).schemes[0].own).toBeNull();
    const whole = schemeNumbers([at(own(ENOLISED), 0), at(own(METHYLATED), 10)]).schemes[0].own;
    expect(whole).toEqual([1, 2, 3, 4, 5, 6]);
    expect(numberingWords(whole)).toBe("IUPAC numbering, except 1, 2, 3, 4, 5 and 6 (Meno's own order)");
    // (only the atoms each numbers first: the enol's in the second map are the first's)
    const some = schemeNumbers([at({ ...own(ENOLISED), own: [3] }, 0), at({ ...own(METHYLATED), own: [0, 4] }, 10)]).schemes[0].own;
    expect(some).toEqual([4, 5]);
  });
});
