import { describe, expect, it } from "vitest";
import type { Atom, Bond, Model } from "../store/types";
import { crossingsApart, crossingsHeld, crossingsOf, crossingsRemapped, gapsLaid, gapsLetGo, gapsOfAll, gapsWhereMoved, gapsWithin, orderBetween, orderedCrossing, turnedOverCrossings, type LaidGaps } from "./crossings";

// Two bonds drawn across each other by hand: 10 from (0, 0) to (2, 2) and 11 from (0, 2) to (2, 0), crossing at (1, 1); a third, 12, from
// atom 4 at (2, 1) to atom 1, that crosses neither; and a bond 13 of another structure (atoms 5 and 6) lying over the crossing.
const atom = (id: number, x: number, y: number, z?: number): Atom => ({ id, x, y, el: "C", r: 0.9, ...(z != null ? { z } : {}) });
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more });
const atoms: Atom[] = [atom(0, 0, 0), atom(1, 2, 2), atom(2, 0, 2), atom(3, 2, 0), atom(4, 2, 1), atom(5, 1, 0), atom(6, 1, 2)];
// (the two crossing bonds made one structure by a bond between their ends: 0-2)
const base: Model = { atoms, bonds: [bond(10, 0, 1), bond(11, 2, 3), bond(12, 4, 1), bond(14, 0, 2), bond(13, 5, 6)] };
const of = (m: Model, id: number) => m.bonds.find((b) => b.id === id)!;

describe("which bond is in front where two cross, said by the chemist", () => {
  it("says a bond behind the other: it keeps the other's id; in front: the other keeps its id; said again, nothing is said", () => {
    const behind = orderedCrossing(base, 10, 11, "behind");
    expect(of(behind, 10).behind).toEqual([11]);
    expect(of(behind, 11).behind).toBeUndefined();
    expect(orderBetween(behind, 10, 11)).toBe("behind");
    expect(orderBetween(behind, 11, 10)).toBe("front");
    const front = orderedCrossing(behind, 10, 11, "front");
    expect(of(front, 10).behind).toBeUndefined();
    expect(of(front, 11).behind).toEqual([10]);
    // (never both ways)
    expect(front.bonds.filter((b) => b.behind?.length)).toHaveLength(1);
    // (the chosen one again: no gap, and that said - then an order said again, and no more of it)
    const off = orderedCrossing(front, 10, 11, "front");
    expect(off.bonds.every((b) => b.behind === undefined)).toBe(true);
    expect(orderBetween(off, 10, 11)).toBeNull();
    expect(off.bonds.filter((b) => b.noGap).map((b) => [b.id, b.noGap])).toEqual([[11, [10]]]);
    expect(orderedCrossing(off, 10, 11, "behind").bonds.some((b) => b.noGap)).toBe(false);
  });

  it("refuses a bond with itself or one that is not there", () => {
    expect(orderedCrossing(base, 10, 10, "behind")).toBe(base);
    expect(orderedCrossing(base, 10, 99, "behind")).toBe(base);
  });

  describe("kept whole after every edit", () => {
    it("takes away the id of a bond that is gone: either bond deleted, the other whole and its field empty", () => {
      const said = orderedCrossing(base, 10, 11, "behind");
      const gone = { ...said, bonds: said.bonds.filter((b) => b.id !== 11) };
      const held = crossingsHeld(gone, said);
      expect(of(held, 10).behind).toBeUndefined();
      expect(held.bonds.some((b) => b.behind)).toBe(false);
    });

    it("keeps one way only where an edit made both: the newer kept, else the one on the smaller id; and drops a bond's own id and a repeat", () => {
      const both: Model = { ...base, bonds: base.bonds.map((b) => (b.id === 10 ? { ...b, behind: [11] } : b.id === 11 ? { ...b, behind: [10] } : b)) };
      const was: Model = { ...base, bonds: base.bonds.map((b) => (b.id === 11 ? { ...b, behind: [10] } : b)) };
      // (10's is the new one: kept)
      const held = crossingsHeld(both, was);
      expect(of(held, 10).behind).toEqual([11]);
      expect(of(held, 11).behind).toBeUndefined();
      // (no before: the smaller id's kept)
      expect(of(crossingsHeld(both), 10).behind).toEqual([11]);
      const odd: Model = { ...base, bonds: base.bonds.map((b) => (b.id === 10 ? { ...b, behind: [10, 11, 11, 99] } : b)) };
      expect(of(crossingsHeld(odd), 10).behind).toEqual([11]);
    });

    it("leaves a model with nothing said as it is, the same object", () => {
      expect(crossingsHeld(base)).toBe(base);
    });
  });

  it("puts a bond's marks on new ids, dropping one whose bond did not come with it", () => {
    const to = (id: number) => (id === 11 ? 111 : undefined);
    expect(crossingsRemapped({ behind: [11, 12], behindLaid: [11], noGap: [12] }, to)).toEqual({ behind: [111], behindLaid: [111] });
    expect(crossingsRemapped({ behind: [12] }, () => undefined)).toEqual({});
    expect(crossingsRemapped({}, () => 1)).toEqual({});
  });

  it("exchanges front and behind for bonds turned over together, as a depth turns; one turned alone keeps what it says", () => {
    const said = orderedCrossing(base, 10, 11, "behind");
    const turned = turnedOverCrossings(said, new Set([0, 1, 2, 3, 4]));
    expect(turned).toEqual(expect.arrayContaining([{ id: 10, behind: [], behindLaid: [] }, { id: 11, behind: [10], behindLaid: [] }]));
    // (bond 11's atoms not turned: nothing exchanged)
    expect(turnedOverCrossings(said, new Set([0, 1]))).toEqual([]);
  });

  describe("the gaps Clean-up lays", () => {
    const gaps = (back: number, front: number): LaidGaps => ({ among: [10, 11, 12, 14], behind: [{ back, front }] });
    const none: LaidGaps = { among: [10, 11, 12, 14], behind: [] };
    const laid = (m: Model, g: LaidGaps): Model => ({ ...m, bonds: [...gapsLaid(m.bonds, g)] });

    it("are laid as Clean-up's own, and each new layout's take the place of the last's", () => {
      const once = laid(base, gaps(10, 11));
      expect(of(once, 10)).toMatchObject({ behind: [11], behindLaid: [11] });
      expect(gapsLaid(once.bonds, gaps(10, 11))).toBe(once.bonds);
      const other = laid(once, gaps(11, 10));
      expect([of(other, 10).behind, of(other, 10).behindLaid, of(other, 11).behind]).toEqual([undefined, undefined, [10]]);
      expect(laid(other, none).bonds.some((b) => b.behind || b.behindLaid)).toBe(false);
      // (a layout of another structure leaves these)
      expect(gapsLaid(once.bonds, { among: [13], behind: [] })).toBe(once.bonds);
    });

    it("give way to the chemist's own word, either order or no gap, and it stays after every new layout", () => {
      const front = orderedCrossing(laid(base, gaps(10, 11)), 10, 11, "front");
      expect([of(front, 11).behind, front.bonds.some((b) => b.behindLaid)]).toEqual([[10], false]);
      expect(gapsLaid(front.bonds, gaps(10, 11))).toBe(front.bonds);
      expect(gapsLaid(front.bonds, none)).toBe(front.bonds);
      // (the order Clean-up gave, chosen again: no gap)
      const off = orderedCrossing(laid(base, gaps(10, 11)), 10, 11, "behind");
      expect(orderBetween(off, 10, 11)).toBeNull();
      expect(gapsLaid(off.bonds, gaps(10, 11))).toBe(off.bonds);
      expect(gapsLaid(off.bonds, gaps(11, 10))).toBe(off.bonds);
    });

    it("go with the configuration they came from: a centre at the crossing or next to it turned; the chemist's own stays, and a centre far off leaves them", () => {
      const m = laid(base, gaps(10, 11));
      expect(gapsLetGo(m, new Set([1])).bonds.some((b) => b.behind || b.behindLaid)).toBe(false);
      // (atom 4, bonded to atom 1 of bond 10)
      expect(gapsLetGo(m, new Set([4])).bonds.some((b) => b.behind)).toBe(false);
      expect(gapsLetGo(m, new Set([5]))).toBe(m);
      // (bond 11, 2-3, in two rings of six that meet at 3 and at 22, five bonds round: 22 turned lets the gap go; 21, a group's centre on one ring, does not)
      const ring = [20, 21, 22, 23, 24, 25].map((id, i) => atom(id, 5 + i, -4));
      const pairs: [number, number][] = [[3, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 3], [22, 25], [25, 2]];
      const ringed: Model = { atoms: [...m.atoms, ...ring], bonds: [...m.bonds, ...pairs.map(([a, b], i) => bond(30 + i, a, b))] };
      expect(gapsLetGo(ringed, new Set([22])).bonds.some((b) => b.behind || b.behindLaid)).toBe(false);
      expect(gapsLetGo(ringed, new Set([21, 5]))).toBe(ringed);
      expect(gapsLetGo(m, new Set())).toBe(m);
      const own = orderedCrossing(base, 10, 11, "behind");
      expect(gapsLetGo(own, new Set([1]))).toBe(own);
    });

    it("where only some atoms are drawn again, a crossing of two bonds that both stay keeps what it has", () => {
      const m = laid(base, gaps(11, 10));
      expect(gapsWhereMoved(m, gaps(10, 11), () => false).behind).toEqual([{ back: 11, front: 10 }]);
      expect(gapsWhereMoved(base, gaps(10, 11), () => false).behind).toEqual([]);
      expect(gapsWhereMoved(m, gaps(10, 11), (id) => id === 0).behind).toEqual([{ back: 10, front: 11 }]);
    });

    it("of several layouts are one, and of a layout put down in pieces those within a piece", () => {
      expect(gapsOfAll([{}, {}])).toEqual({});
      expect(gapsOfAll([{ gaps: gaps(10, 11) }, {}, { gaps: { among: [13], behind: [] } }])).toEqual({ gaps: { among: [10, 11, 12, 14, 13], behind: [{ back: 10, front: 11 }] } });
      expect(gapsWithin(base, gaps(10, 11), [new Set([0, 1, 2, 3])])).toEqual({ among: [10, 11, 14], behind: [{ back: 10, front: 11 }] });
      expect(gapsWithin(base, gaps(10, 11), [new Set([0, 1]), new Set([2, 3])])).toEqual({ among: [10, 11], behind: [] });
    });

    it("are taken along where the structure is turned over, still Clean-up's", () => {
      const turned = turnedOverCrossings(laid(base, gaps(10, 11)), new Set([0, 1, 2, 3, 4]));
      expect(turned).toEqual(expect.arrayContaining([{ id: 10, behind: [], behindLaid: [] }, { id: 11, behind: [10], behindLaid: [10] }]));
    });
  });

  describe("the crossings a bond's menu offers", () => {
    it("finds the bond of its own structure it crosses and where, not one that touches it, not another structure's", () => {
      const found = crossingsOf(base, 10);
      expect(found.map((c) => c.other)).toEqual([11]);
      expect(found[0].at.x).toBeCloseTo(1, 12);
      expect(found[0].at.y).toBeCloseTo(1, 12);
      // (bond 12 shares atom 1 with bond 10: none; bond 13 of the other structure lies over the crossing: none)
      expect(crossingsOf(base, 12)).toEqual([]);
      expect(crossingsOf(base, 13)).toEqual([]);
    });

    it("offers none where all four atoms of the two carry a depth: the depth says it; one atom without depth, the mark is asked", () => {
      const deep: Model = { ...base, atoms: base.atoms.map((a) => (a.id <= 3 ? { ...a, z: a.id } : a)) };
      expect(crossingsOf(deep, 10)).toEqual([]);
      const half: Model = { ...base, atoms: base.atoms.map((a) => (a.id <= 2 ? { ...a, z: a.id } : a)) };
      expect(crossingsOf(half, 10).map((c) => c.other)).toEqual([11]);
    });

    it("gives the crossing nearest the pointer first", () => {
      // (a fourth bond across 10 near its far end: 15 from atom 7 at (1.4, 1.8) to atom 8 at (1.8, 1.4), bonded into the structure by 16)
      const more: Model = { atoms: [...base.atoms, atom(7, 1.4, 1.8), atom(8, 1.8, 1.4)], bonds: [...base.bonds, bond(15, 7, 8), bond(16, 8, 4)] };
      expect(crossingsOf(more, 10, { x: 1.7, y: 1.7 }).map((c) => c.other)).toEqual([15, 11]);
      expect(crossingsOf(more, 10, { x: 0.9, y: 0.9 }).map((c) => c.other)).toEqual([11, 15]);
    });
  });

  describe("nothing silent says it again where nobody said it", () => {
    const marked = orderedCrossing(base, 10, 11, "behind");

    it("takes the mark away where the two no longer cross (what a move does as it ends), and keeps it where they do", () => {
      // (atom 1 moved from (2, 2) to (-1, 0.5): bond 10 runs from (0, 0) to there, clear of 11)
      const apart: Model = { ...marked, atoms: marked.atoms.map((a) => (a.id === 1 ? { ...a, x: -1, y: 0.5 } : a)) };
      expect(of(crossingsApart(apart), 10).behind).toBeUndefined();
      expect(crossingsApart(marked)).toBe(marked);
      expect(crossingsApart(base)).toBe(base);
      // (only where the move moved an atom of either bond: atom 1, of bond 10, moved; atom 5, of neither, moved - the mark left)
      expect(of(crossingsApart(apart, new Set([1])), 10).behind).toBeUndefined();
      expect(crossingsApart(apart, new Set([5]))).toBe(apart);
    });

    it("takes the mark away once all four atoms of the two carry a depth - the depth says it from then on - and keeps it where only some do", () => {
      const deep: Model = { ...marked, atoms: marked.atoms.map((a) => (a.id <= 3 ? { ...a, z: a.id } : a)) };
      expect(of(crossingsHeld(deep, marked), 10).behind).toBeUndefined();
      const some: Model = { ...marked, atoms: marked.atoms.map((a) => (a.id <= 2 ? { ...a, z: a.id } : a)) };
      expect(of(crossingsHeld(some, marked), 10).behind).toEqual([11]);
    });
  });

  it("keeps, of two bonds each said to be behind the other, the one this edit said: a file's mark and a new one the other way", () => {
    const before = orderedCrossing(base, 10, 11, "behind");
    // (the edit adds 11 behind 10 by hand, the file's 10 behind 11 still there: the newer, 11's, kept)
    const both: Model = { ...before, bonds: before.bonds.map((b) => (b.id === 11 ? { ...b, behind: [10] } : b)) };
    const held = crossingsHeld(both, before);
    expect(of(held, 11).behind).toEqual([10]);
    expect(of(held, 10).behind).toBeUndefined();
  });
});
