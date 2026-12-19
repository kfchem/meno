// What is put on the page comes into view, grown from its middle (utils/appear): known answers for the size at each time, which structures
// grow and which stay, and what a put-down marks.
import { describe, expect, it } from "vitest";
import { APPEAR_FROM, APPEAR_MOST, APPEAR_MS, LEAVE_MOST, LEAVE_MS, LEAVE_TO, LETTERS_TO, type Left, appearLevel, appearedNow, appearedOnClock, grownIn, leaveLevel, leftNow, leftOnClock, lettersAt, lettersLeaving, lettersOf, levelsOf, markStrength, returnedNow, shrunkOut, stillAppearing, stillLeaving } from "./appear";

const atom = (id: number, x: number, y: number, magnified?: number) => ({ id, x, y, ...(magnified != null ? { magnified } : {}) });
const bond = (a: number, b: number) => ({ a, b });

describe("how large a structure is as it comes into view", () => {
  it("takes the drawing's own time to go to a new shape, and starts at a twentieth", () => {
    expect(APPEAR_MS).toBeCloseTo(220, 6);
    expect(APPEAR_FROM).toBe(0.05);
  });
  it("is a twentieth at the start, 0.88125 halfway (eased out: 1 - 0.5^3 of the way), and whole once the time is up", () => {
    expect(appearLevel(1000, 1000)).toBeCloseTo(0.05, 10);
    expect(appearLevel(1000, 1000 + APPEAR_MS / 2)).toBeCloseTo(0.05 + 0.95 * 0.875, 10);
    expect(appearLevel(1000, 1000 + APPEAR_MS)).toBe(1);
    expect(appearLevel(1000, 99999)).toBe(1);
  });
  it("never goes down as time goes on", () => {
    let last = 0;
    for (let t = 0; t <= APPEAR_MS + 10; t += 5) {
      const k = appearLevel(0, t);
      expect(k).toBeGreaterThanOrEqual(last);
      last = k;
    }
  });
});

describe("what a put-down marks", () => {
  it("marks the atoms numbered from where it began, each at the time it came", () => {
    expect(appearedNow({}, 7, 3, 500)).toEqual({ 7: 500, 8: 500, 9: 500 });
  });
  it("drops those whose time is up, and keeps those still coming", () => {
    const was = { 1: 0, 2: 400 };
    expect(appearedNow(was, 10, 1, 500)).toEqual({ 2: 400, 10: 500 });
  });
  it("marks nothing of a put-down of more atoms than are laid out afresh at each frame", () => {
    expect(appearedNow({}, 1, APPEAR_MOST, 0)).not.toEqual({});
    expect(appearedNow({}, 1, APPEAR_MOST + 1, 0)).toEqual({});
  });
  it("says whether any is still coming", () => {
    expect(stillAppearing({ 1: 100 }, 100 + APPEAR_MS - 1)).toBe(true);
    expect(stillAppearing({ 1: 100 }, 100 + APPEAR_MS)).toBe(false);
    expect(stillAppearing({}, 0)).toBe(false);
  });
});

describe("grownIn: each structure wholly new, about its middle", () => {
  const two = [atom(1, 0, 0), atom(2, 2, 0)];
  it("is nothing where none is on its way in", () => {
    expect(grownIn(two, [bond(1, 2)], {}, 0)).toBeNull();
    expect(grownIn(two, [bond(1, 2)], { 1: 0, 2: 0 }, APPEAR_MS)).toBeNull();
  });
  it("draws a structure at its first moment a twentieth of its size about its middle, its letters and lines as small (magnified)", () => {
    const out = grownIn(two, [bond(1, 2)], { 1: 0, 2: 0 }, 0)!;
    expect(out[0]).toMatchObject({ id: 1, y: 0, magnified: 0.05 });
    expect(out[0].x).toBeCloseTo(0.95, 10);
    expect(out[1].x).toBeCloseTo(1.05, 10);
    expect(out[1].magnified).toBeCloseTo(0.05, 10);
  });
  it("multiplies a magnification it was shown at", () => {
    const out = grownIn([atom(1, 0, 0, 2), atom(2, 2, 0, 2)], [bond(1, 2)], { 1: 0, 2: 0 }, 0)!;
    expect(out[0].magnified).toBeCloseTo(0.1, 10);
  });
  it("leaves the structures put down earlier, and those the pointer has hold of, as they are - each its own", () => {
    const atoms = [atom(1, 0, 0), atom(2, 2, 0), atom(3, 10, 0), atom(4, 12, 0), atom(5, 20, 0), atom(6, 22, 0)];
    const bonds = [bond(1, 2), bond(3, 4), bond(5, 6)];
    const out = grownIn(atoms, bonds, { 1: 0, 2: 0, 5: 0, 6: 0 }, 0, new Set([5]))!;
    expect(out[0].magnified).toBeCloseTo(0.05, 10);
    // (3 and 4 came earlier; 5 and 6 are held)
    expect(out[2]).toBe(atoms[2]);
    expect(out[3]).toBe(atoms[3]);
    expect(out[4]).toBe(atoms[4]);
    expect(out[5]).toBe(atoms[5]);
  });
  it("does not grow a structure that is not wholly new: an atom drawn out of one that was there", () => {
    const atoms = [atom(1, 0, 0), atom(2, 2, 0), atom(3, 4, 0)];
    expect(grownIn(atoms, [bond(1, 2), bond(2, 3)], { 3: 0 }, 0)).toBeNull();
  });
  it("brings a lone atom and a structure of several each in about its own middle", () => {
    const atoms = [atom(1, 0, 0), atom(2, 10, 0), atom(3, 12, 0), atom(4, 11, 2)];
    const out = grownIn(atoms, [bond(2, 3), bond(3, 4)], { 1: 0, 2: 0, 3: 0, 4: 0 }, 0)!;
    expect(out[0]).toMatchObject({ x: 0, y: 0 });
    // (the three: their middle is (11, 2/3); the first of them a twentieth of the way from it)
    expect(out[1].x).toBeCloseTo(11 + (10 - 11) * 0.05, 10);
    expect(out[1].y).toBeCloseTo(2 / 3 + (0 - 2 / 3) * 0.05, 10);
  });
  it("is the whole size, at the same atoms, once the time is up", () => {
    const born = { 1: 0, 2: 0 };
    const mid = grownIn(two, [bond(1, 2)], born, APPEAR_MS / 2)!;
    expect(mid[0].x).toBeCloseTo(1 - 0.88125, 10);
    expect(grownIn(two, [bond(1, 2)], born, APPEAR_MS)).toBeNull();
  });
});

describe("the letters of a structure coming into view", () => {
  it("show nothing while it is under half its size, half strength at three quarters, all of it once it is whole", () => {
    expect(lettersAt(0.05)).toBe(0);
    expect(lettersAt(0.5)).toBe(0);
    expect(lettersAt(0.75)).toBeCloseTo(0.5, 10);
    expect(lettersAt(1)).toBe(1);
  });
  it("are given the size of the structure each atom is in, by id, for those that are not at their size", () => {
    const atoms = [atom(1, 0, 0), atom(2, 2, 0), atom(3, 10, 0, 2)];
    const grown = grownIn(atoms, [bond(1, 2)], { 1: 0, 2: 0 }, 0)!;
    const levels = levelsOf(atoms, grown);
    expect([...levels.keys()]).toEqual([1, 2]);
    expect(levels.get(1)).toBeCloseTo(0.05, 10);
    expect(levelsOf(atoms, null).size).toBe(0);
  });
});

describe("the marks of a label - a charge's sign and circle, a radical's dots", () => {
  const growing = new Map([[7, 0.75], [8, 0.875]]);
  it("are as strong as its letters: whole at its size, as the letters coming in and going", () => {
    expect(lettersOf(9, growing)).toBe(1);
    expect(markStrength(9, growing)).toBe(1);
    expect(markStrength(7, growing)).toBeCloseTo(0.5, 10);
    expect(markStrength(8, growing, new Set([8]))).toBeCloseTo(0.5, 10);
  });
  it("wait while its structure comes in and its letters are not drawn yet, not while it goes or is at its size", () => {
    const waiting = new Set([7, 8, 9]);
    expect(markStrength(7, growing, undefined, waiting)).toBe(0);
    expect(markStrength(8, growing, new Set([8]), waiting)).toBeCloseTo(0.5, 10);
    expect(markStrength(9, growing, undefined, waiting)).toBe(1);
  });
});

describe("how large a structure is as it leaves the page: the mirror of coming in", () => {
  it("takes as long as coming in, and ends where coming in starts", () => {
    expect(LEAVE_MS).toBe(APPEAR_MS);
    expect(LEAVE_TO).toBe(APPEAR_FROM);
  });
  it("is whole at the start, 0.88125 at the half (eased in: 1 - 0.95 * 0.5^3), 0.5136 at four fifths, and gone once the time is up", () => {
    expect(leaveLevel(1000, 1000)).toBeCloseTo(1, 10);
    expect(leaveLevel(1000, 1000 + LEAVE_MS / 2)).toBeCloseTo(1 - 0.95 * 0.125, 10);
    expect(leaveLevel(1000, 1000 + LEAVE_MS * 0.8)).toBeCloseTo(1 - 0.95 * 0.512, 10);
    expect(leaveLevel(1000, 1000 + LEAVE_MS - 0.001)).toBeCloseTo(0.05, 3);
    expect(leaveLevel(1000, 1000 + LEAVE_MS)).toBe(0);
  });
  it("is, at each time, the size coming in has at the time that remains", () => {
    for (let t = 0; t < LEAVE_MS; t += 11) expect(leaveLevel(0, t)).toBeCloseTo(appearLevel(0, LEAVE_MS - t), 10);
  });
  it("never goes up as time goes on, and starts from how far a structure still coming in had come", () => {
    let last = 2;
    for (let t = 0; t <= LEAVE_MS; t += 5) {
      const k = leaveLevel(0, t);
      expect(k).toBeLessThanOrEqual(last);
      last = k;
    }
    expect(leaveLevel(0, 0, 0.4)).toBeCloseTo(0.4, 10);
    expect(leaveLevel(0, LEAVE_MS / 2, 0.4)).toBeCloseTo(0.4 * 0.88125, 10);
  });
});

describe("the letters of a structure leaving go before its bonds", () => {
  it("are whole at its size and gone at three quarters of it - a good way before half", () => {
    expect(lettersLeaving(1)).toBe(1);
    expect(lettersLeaving(0.875)).toBeCloseTo(0.5, 10);
    expect(lettersLeaving(LETTERS_TO)).toBe(0);
    expect(lettersLeaving(0.3)).toBe(0);
    expect(LETTERS_TO).toBeGreaterThan(0.5);
  });
  it("are gone, by the clock, before the structure is half its size, and none comes back", () => {
    let half = -1;
    let gone = -1;
    for (let t = 0; t <= LEAVE_MS; t += 1) {
      const k = leaveLevel(0, t);
      if (gone < 0 && lettersLeaving(k) === 0) gone = t;
      if (half < 0 && k <= 0.5) half = t;
      if (gone >= 0) expect(lettersLeaving(k)).toBe(0);
    }
    // (measured: letters gone at 141 ms, half size at 178 ms, of 220)
    expect(gone).toBeGreaterThan(0);
    expect(gone).toBeLessThan(half);
    expect(half).toBeLessThan(LEAVE_MS);
  });
  it("go out where the ones coming in come in later (0.5 against 0.75)", () => {
    expect(lettersAt(0.75)).toBeCloseTo(0.5, 10);
    expect(lettersLeaving(0.75)).toBe(0);
  });
});

describe("leftNow: the structures a step took off the page", () => {
  type TA = { id: number; x: number; y: number };
  type TB = { id: number; a: number; b: number };
  const A = (id: number): TA => ({ id, x: id, y: 0 });
  const B = (id: number, a: number, b: number): TB => ({ id, a, b });
  const two: { atoms: TA[]; bonds: TB[] } = { atoms: [A(1), A(2), A(3), A(4), A(5)], bonds: [B(1, 1, 2), B(2, 2, 3), B(3, 4, 5)] };
  const without = (ids: number[]) => ({ atoms: two.atoms.filter((a) => !ids.includes(a.id)), bonds: two.bonds.filter((b) => !ids.includes(b.a) && !ids.includes(b.b)) });
  it("is what it was where nothing is gone: the same list", () => {
    const was: readonly Left<TA, TB>[] = [];
    expect(leftNow(was, two, two, 0)).toBe(was);
  });
  it("takes each structure none of whose atoms is left, as it was, with when and how large it showed", () => {
    const out = leftNow<TA, TB>([], two, without([4, 5]), 100);
    expect(out).toHaveLength(1);
    expect(out[0].atoms.map((a) => a.id)).toEqual([4, 5]);
    expect(out[0].bonds.map((b) => b.id)).toEqual([3]);
    expect(out[0]).toMatchObject({ at: 100, from: 1 });
    expect(leftNow<TA, TB>([], two, { atoms: [], bonds: [] }, 0).map((l) => l.atoms.length).sort()).toEqual([2, 3]);
  });
  it("takes none of a structure only partly taken: an atom or a bond of it is a change to it, not its going", () => {
    expect(leftNow<TA, TB>([], two, without([1]), 0).map((l) => l.atoms.map((a) => a.id))).toEqual([]);
    expect(leftNow<TA, TB>([], two, { atoms: two.atoms, bonds: two.bonds.slice(1) }, 0)).toEqual([]);
  });
  it("takes none where the step put something on the page: a structure made over is not one that left", () => {
    const over = { atoms: [A(1), A(2), A(3), A(9)], bonds: [B(1, 1, 2), B(2, 2, 3)] };
    expect(leftNow<TA, TB>([], two, over, 0)).toEqual([]);
  });
  it("lets go of those whose time is up, and of those whose atoms are back (an undo, then a redo)", () => {
    const first = leftNow<TA, TB>([], two, without([4, 5]), 100);
    const rest = without([4, 5]);
    expect(leftNow(first, rest, rest, 100 + LEAVE_MS - 1)).toHaveLength(1);
    expect(leftNow(first, rest, rest, 100 + LEAVE_MS)).toEqual([]);
    expect(leftNow(first, without([4, 5]), two, 150)).toEqual([]);
  });
  it("starts a structure still coming in from how far it had come", () => {
    const out = leftNow<TA, TB>([], two, without([4, 5]), 100, { 4: 0, 5: 0 });
    expect(out[0].from).toBeCloseTo(appearLevel(0, 100), 10);
    expect(out[0].from).toBeLessThan(1);
    // (one only partly marked, or whose time is up, shows whole)
    expect(leftNow<TA, TB>([], two, without([4, 5]), 100, { 4: 0 })[0].from).toBe(1);
    expect(leftNow<TA, TB>([], two, without([4, 5]), 1000, { 4: 0, 5: 0 })[0].from).toBe(1);
  });
  it("keeps what was selected of each", () => {
    const out = leftNow<TA, TB>([], two, without([4, 5]), 0, {}, { atoms: new Set([4, 1]), bonds: new Set([3, 1]) });
    expect(out[0].selected).toEqual({ atoms: [4], bonds: [3] });
  });
  it("lets a deletion of more atoms than are laid out afresh at each frame go at once", () => {
    const many: { atoms: TA[]; bonds: TB[] } = { atoms: Array.from({ length: LEAVE_MOST + 1 }, (_, i) => A(i + 1)), bonds: [] };
    expect(leftNow<TA, TB>([], many, { atoms: [], bonds: [] }, 0)).toEqual([]);
    expect(leftNow<TA, TB>([], { atoms: many.atoms.slice(0, LEAVE_MOST), bonds: [] }, { atoms: [], bonds: [] }, 0)).toHaveLength(LEAVE_MOST);
  });
});

describe("shrunkOut: each structure leaving, about its middle", () => {
  const place = (a: ReturnType<typeof atom>) => ({ ...a });
  const left = (at: number, from = 1) => ({ atoms: [atom(1, 0, 0), atom(2, 2, 0)], bonds: [bond(1, 2)], at, from });
  it("is nothing where none is leaving", () => {
    expect(shrunkOut([], 0, place)).toBeNull();
    expect(stillLeaving([], 0)).toBe(false);
    expect(shrunkOut([left(0)], LEAVE_MS, place)).toBeNull();
    expect(stillLeaving([left(0)], LEAVE_MS)).toBe(false);
    expect(stillLeaving([left(0)], LEAVE_MS - 1)).toBe(true);
  });
  it("draws a structure whole at the start, and at the half 0.88125 of its size about its middle, its letters and lines as small (magnified)", () => {
    const first = shrunkOut([left(0)], 0, place)!;
    expect(first.atoms[0]).toMatchObject({ id: 1, x: 0, y: 0, magnified: 1 });
    const half = shrunkOut([left(0)], LEAVE_MS / 2, place)!;
    expect(half.atoms[0].x).toBeCloseTo(1 - 0.88125, 10);
    expect(half.atoms[1].x).toBeCloseTo(1 + 0.88125, 10);
    expect(half.atoms[0].magnified).toBeCloseTo(0.88125, 10);
    expect(half.levels.get(2)).toBeCloseTo(0.88125, 10);
    expect(half.bonds).toEqual([bond(1, 2)]);
  });
  it("draws what is already as small as it is shown smaller still (magnified times its share)", () => {
    const out = shrunkOut([{ ...left(0), atoms: [atom(1, 0, 0, 0.5), atom(2, 2, 0, 0.5)] }], LEAVE_MS / 2, place)!;
    expect(out.atoms[0].magnified).toBeCloseTo(0.5 * 0.88125, 10);
  });
  it("draws each of several by its own time", () => {
    const out = shrunkOut([left(0), { ...left(LEAVE_MS / 2), atoms: [atom(5, 0, 0), atom(6, 2, 0)] }], LEAVE_MS / 2, place)!;
    expect(out.levels.get(1)).toBeCloseTo(0.88125, 10);
    expect(out.levels.get(5)).toBeCloseTo(1, 10);
  });
});

describe("returnedNow: the structures an undo or a redo brought back", () => {
  const A = (id: number) => ({ id, x: id, y: 0 });
  const g = (ids: number[], bonds: { a: number; b: number }[] = []) => ({ atoms: ids.map(A), bonds });
  it("marks each wholly new structure at the time, and keeps those still coming", () => {
    const out = returnedNow({ 9: 500 }, g([9]), g([9, 1, 2, 3, 4], [{ a: 1, b: 2 }, { a: 3, b: 4 }]), 600);
    expect(out).toEqual({ 9: 500, 1: 600, 2: 600, 3: 600, 4: 600 });
  });
  it("is what it was where nothing came, something was taken, or a structure is only partly new", () => {
    const was = {};
    expect(returnedNow(was, g([1, 2]), g([1, 2]), 0)).toBe(was);
    expect(returnedNow(was, g([1, 2]), g([1, 3, 4]), 0)).toBe(was);
    expect(returnedNow(was, g([1]), g([1, 2], [{ a: 1, b: 2 }]), 0)).toBe(was);
  });
  it("marks none of more atoms than are laid out afresh at each frame", () => {
    const many = Array.from({ length: APPEAR_MOST + 1 }, (_, i) => i + 1);
    const was = {};
    expect(returnedNow(was, g([]), g(many), 0)).toBe(was);
    expect(Object.keys(returnedNow(was, g([]), g(many.slice(0, APPEAR_MOST)), 0))).toHaveLength(APPEAR_MOST);
  });
});

describe("appearedOnClock: a put-down's time counted from the frame that first draws it", () => {
  it("starts each put-down at the clock's time the drawing first sees it, however long after it was marked - its first size then", () => {
    const seen = new Map<number, number>();
    // (marked at 128 ms; first seen at 151 ms, the clock at 500: measured, a pasted structure's first frame came 23 ms after its mark)
    const first = appearedOnClock({ 1: 128, 2: 128 }, seen, 500, 151);
    expect(first).toEqual({ appeared: { 1: 500, 2: 500 }, fresh: true });
    expect(appearLevel(first.appeared[1], 500)).toBe(APPEAR_FROM);
    // (seen again: the same time, nothing fresh - the clock goes on, the wall's time counts for nothing)
    const again = appearedOnClock({ 1: 128, 2: 128 }, seen, 500 + 1000 / 60, 9999);
    expect(again).toEqual({ appeared: { 1: 500, 2: 500 }, fresh: false });
  });
  it("keeps each put-down's own: a second one from where the clock is when it is first seen", () => {
    const seen = new Map<number, number>();
    appearedOnClock({ 1: 0 }, seen, 10, 5);
    const out = appearedOnClock({ 1: 0, 7: 90 }, seen, 60, 95);
    expect(out).toEqual({ appeared: { 1: 10, 7: 60 }, fresh: true });
  });
  it("takes one whose time was up before the drawing first saw it as come already: never grown again", () => {
    const seen = new Map<number, number>();
    const out = appearedOnClock({ 1: 0, 2: 0 }, seen, 40, APPEAR_MS);
    expect(out.fresh).toBe(false);
    expect(appearLevel(out.appeared[1], 40)).toBe(1);
    expect(grownIn([atom(1, 0, 0), atom(2, 2, 0)], [bond(1, 2)], out.appeared, 40)).toBeNull();
  });
  it("lets go of what it kept for put-downs no longer marked", () => {
    const seen = new Map<number, number>();
    appearedOnClock({ 1: 0, 2: 50 }, seen, 0, 60);
    appearedOnClock({ 2: 50 }, seen, 0, 60);
    expect([...seen.keys()]).toEqual([50]);
  });
});

describe("leftOnClock: a structure's way out counted from the frame that first draws it going", () => {
  const gone = (at: number, from = 1): Left<{ id: number }, unknown> => ({ atoms: [{ id: 4 }, { id: 5 }], bonds: [], at, from });
  it("starts from the clock's time it is first seen at, from the size it was last drawn at - not the size the store's time gives", () => {
    const seen = new WeakMap();
    const l = gone(100, 0.85);
    const out = leftOnClock([l], seen, 300, 110, (id) => (id === 4 ? 0.73 : undefined));
    expect(out.fresh).toBe(true);
    expect(out.left[0]).toMatchObject({ at: 300, from: 0.73 });
    expect(leaveLevel(out.left[0].at, 300, out.left[0].from)).toBeCloseTo(0.73, 10);
    // (seen again: as it was first seen, the size it was then kept)
    const again = leftOnClock([l], seen, 316, 9999, () => 0.2);
    expect(again.fresh).toBe(false);
    expect(again.left[0]).toMatchObject({ at: 300, from: 0.73 });
  });
  it("takes the store's size where the drawing did not draw it smaller", () => {
    const out = leftOnClock([gone(100, 1)], new WeakMap(), 0, 100, () => undefined);
    expect(out.left[0]).toMatchObject({ at: 0, from: 1 });
  });
  it("takes one whose time was up before the drawing first saw it as gone already", () => {
    const out = leftOnClock([gone(0)], new WeakMap(), 50, LEAVE_MS, () => undefined);
    expect(out.fresh).toBe(false);
    expect(stillLeaving(out.left, 50)).toBe(false);
  });
});
