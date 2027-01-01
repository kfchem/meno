// What is put on the page comes into view, grown from its middle (utils/appear): known answers for the size at each time, which structures
// grow and which stay, and what a put-down marks.
import { describe, expect, it } from "vitest";
import {
  APPEAR_FROM,
  APPEAR_MOST,
  APPEAR_MS,
  FADE_MOST,
  HELD_MOST_MS,
  LEAVE_MOST,
  LEAVE_MS,
  LEAVE_TO,
  MARK_KEPT_MS,
  type Appeared,
  type Left,
  appearLevel,
  appearTime,
  appearedNow,
  appearedOnClock,
  bringingNow,
  broughtWith,
  comingIntoView,
  fadedLeft,
  fadedOf,
  grownIn,
  NONE_BROUGHT,
  arrowsLeft, shrunkAbout, leaveLevel,
  leftNow,
  leftOnClock,
  returnedNow,
  ringsLeft,
  shrunkOut,
  stillAppearing,
  stillLeaving,
  strengthAt,
  strengthOf,
} from "./appear";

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
  it("is told the other way round: the time a size is reached at", () => {
    expect(appearTime(APPEAR_FROM)).toBe(0);
    expect(appearTime(1)).toBeCloseTo(APPEAR_MS, 10);
    expect(appearTime(0.05 + 0.95 * 0.875)).toBeCloseTo(APPEAR_MS / 2, 6);
    for (let t = 0; t <= APPEAR_MS; t += 20) expect(appearTime(appearLevel(0, t))).toBeCloseTo(t, 6);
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
  it("keeps those put down lately - past their time by the page's own, which the drawing does not count by - and drops those marked long ago", () => {
    const now = MARK_KEPT_MS + 400;
    expect(appearedNow({ 1: 0, 2: 401, 3: now - APPEAR_MS - 1 }, 10, 1, now)).toEqual({ 2: 401, 3: now - APPEAR_MS - 1, 10: now });
    // (longer than a structure is held for its letters and its way in after)
    expect(MARK_KEPT_MS).toBeGreaterThan(2 * (HELD_MOST_MS + APPEAR_MS));
  });
  it("marks a put-down of more atoms than are laid out afresh at each frame too, and none of one too large to be written afresh at each", () => {
    expect(Object.keys(appearedNow({}, 1, APPEAR_MOST + 1, 0))).toHaveLength(APPEAR_MOST + 1);
    expect(Object.keys(appearedNow({}, 1, FADE_MOST, 0))).toHaveLength(FADE_MOST);
    expect(appearedNow({}, 1, FADE_MOST + 1, 0)).toEqual({});
  });
  it("tells which come at their size, by their strength alone: those of a put-down of more atoms than grow - each put-down by itself", () => {
    const small = appearedNow({}, 1, APPEAR_MOST, 0);
    expect(fadedOf(small).size).toBe(0);
    const both = appearedNow(small, 1000, APPEAR_MOST + 1, 50);
    expect(fadedOf(both).size).toBe(APPEAR_MOST + 1);
    expect(fadedOf(both).has(1)).toBe(false);
    expect(fadedOf(both).has(1000)).toBe(true);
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

/** Ferrocene as the drawing holds it: its iron (1), each ring of five (10 to 14, 20 to 24), and a bond from the iron to a star (2, 3) at each ring's middle, that ring's atoms its endpoints. */
const ferrocene = () => {
  const ring = (first: number, y: number) => Array.from({ length: 5 }, (_, i) => atom(first + i, Math.cos((2 * Math.PI * i) / 5), y + Math.sin((2 * Math.PI * i) / 5)));
  const round = (first: number) => Array.from({ length: 5 }, (_, i) => bond(first + i, first + ((i + 1) % 5)));
  const held = (star: number, first: number) => ({ ...bond(1, star), endpoints: [0, 1, 2, 3, 4].map((i) => first + i) });
  const atoms = [atom(1, 0, 0), atom(2, 0, 3), atom(3, 0, -5), ...ring(10, 3), ...ring(20, -5)];
  const bonds = [...round(10), ...round(20), held(2, 10), held(3, 20)].map((b, i) => ({ ...b, id: 100 + i }));
  return { atoms, bonds };
};

describe("a metal and the rings bound to it as a whole are one structure", () => {
  const { atoms, bonds } = ferrocene();
  const marks = (ids: readonly number[], at = 0): Appeared => Object.fromEntries(ids.map((id) => [id, at]));
  const all = atoms.map((a) => a.id);
  // (the middle of its thirteen atoms: across, 0; up, (0 + 3 - 5 + 15 - 25) / 13)
  const middle = -12 / 13;

  it("ferrocene grows from its one middle, not each ring from its own", () => {
    const out = grownIn(atoms, bonds, marks(all), 0)!;
    for (const [i, a] of out.entries()) {
      expect(a.x).toBeCloseTo(0.05 * atoms[i].x, 10);
      expect(a.y).toBeCloseTo(middle + 0.05 * (atoms[i].y - middle), 10);
      expect(a.magnified).toBeCloseTo(0.05, 10);
    }
  });
  it("one of its rings new, the rest in view already: it stays as it is, as any part drawn on a structure", () => {
    expect(grownIn(atoms, bonds, marks([10, 11, 12, 13, 14]), 0)).toBeNull();
  });
  it("a bond or a ring to an atom that is not among those drawn is none: the structure grows without it", () => {
    const [iron, star, , ...rings] = atoms;
    const drawn = [iron, star, ...rings.slice(0, 5)];
    const out = grownIn(drawn, bonds, marks(drawn.map((a) => a.id)), 0)!;
    expect(out.map((a) => a.magnified)).toEqual(drawn.map(() => expect.closeTo(0.05, 10)));
  });
  it("leaves as one, all its bonds with it, and comes back as one", () => {
    const empty = { atoms: [], bonds: [] };
    const left = leftNow([], { atoms, bonds }, empty, 5);
    expect(left).toHaveLength(1);
    expect(left[0].atoms).toHaveLength(13);
    expect(left[0].bonds).toHaveLength(12);
    expect(Object.keys(returnedNow({}, empty, { atoms, bonds }, 5))).toHaveLength(13);
  });
});

describe("grownIn: one too large to grow", () => {
  const two = [atom(1, 0, 0), atom(2, 2, 0)];
  it("is at its size, laid out apart, on the clock the others grow on: as strong at each moment", () => {
    const apart = (a: ReturnType<typeof atom>) => ({ ...a, apart: 7 });
    const levels = new Map<number, number>();
    const atoms = [...two, atom(3, 10, 0), atom(4, 12, 0)];
    const out = grownIn<ReturnType<typeof atom> & { apart?: number }>(atoms, [bond(1, 2), bond(3, 4)], { 1: 0, 2: 0, 3: 0, 4: 0 }, APPEAR_MS / 2, undefined, { ids: new Set([1, 2]), apart }, levels)!;
    expect(out[0]).toEqual({ id: 1, x: 0, y: 0, apart: 7 });
    expect(out[1]).toEqual({ id: 2, x: 2, y: 0, apart: 7 });
    expect(out[2].magnified).toBeCloseTo(0.88125, 10);
    expect([1, 2, 3, 4].map((id) => levels.get(id)!.toFixed(5))).toEqual(["0.88125", "0.88125", "0.88125", "0.88125"]);
  });
});

describe("how strong a structure is drawn as it comes into view and leaves: one curve for all of it", () => {
  it("is the square root of its size: 0.2236 at its first size, a half at a quarter, whole at its size", () => {
    expect(strengthAt(APPEAR_FROM)).toBeCloseTo(0.2236068, 6);
    expect(strengthAt(0.25)).toBeCloseTo(0.5, 10);
    expect(strengthAt(0.81)).toBeCloseTo(0.9, 10);
    expect(strengthAt(1)).toBe(1);
    expect(strengthAt(0)).toBe(0);
  });
  it("is seen from the first frame coming in, frame by frame at 60 a second 0.2236, 0.5000, 0.6478, 0.7494, 0.8236 ... 1, never going down", () => {
    const want = [0.2236068, 0.4999654, 0.6478392, 0.7494457, 0.8236283];
    want.forEach((w, f) => expect(strengthAt(appearLevel(0, (f * 1000) / 60))).toBeCloseTo(w, 6));
    let last = 0;
    for (let t = 0; t <= APPEAR_MS; t += 1000 / 60) {
      const s = strengthAt(appearLevel(0, t));
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
    expect(strengthAt(appearLevel(0, APPEAR_MS))).toBe(1);
  });
  it("goes out by the mirror: at each time leaving, as strong as coming in at the time that remains", () => {
    for (let t = 0; t < LEAVE_MS; t += 11) expect(strengthAt(leaveLevel(0, t))).toBeCloseTo(strengthAt(appearLevel(0, LEAVE_MS - t)), 10);
  });
  it("is given each atom by its structure's size: its letters, its marks and its bonds alike - whole at its size, naught while held", () => {
    const growing = new Map([[7, 0.25], [8, 0.81]]);
    expect(strengthOf(9, growing)).toBe(1);
    expect(strengthOf(7, growing)).toBeCloseTo(0.5, 10);
    expect(strengthOf(8, growing)).toBeCloseTo(0.9, 10);
    expect(strengthOf(7, growing, new Set([7]))).toBe(0);
    expect(strengthOf(9)).toBe(1);
  });
  it("is told the size of the structure each atom is in, by id, for those that are not at their size", () => {
    const atoms = [atom(1, 0, 0), atom(2, 2, 0), atom(3, 10, 0, 2)];
    const levels = new Map<number, number>();
    grownIn(atoms, [bond(1, 2)], { 1: 0, 2: 0 }, 0, undefined, undefined, levels);
    expect([...levels.keys()]).toEqual([1, 2]);
    expect(levels.get(1)).toBeCloseTo(0.05, 10);
  });
});

describe("a structure put down held till its letters are drawn (appearedOnClock)", () => {
  it("has its clock where the clock is while held, starts it as it is let go - first seen then - and runs on from there", () => {
    const seen = new Map<number, number>();
    const holding = new Set<number>();
    const appeared = { 1: 500, 2: 500 };
    // (seen first held: not started)
    let on = appearedOnClock(appeared, seen, 1000, 500, new Set([500]), holding);
    expect(on.appeared[1]).toBe(1000);
    expect(holding.has(500)).toBe(true);
    // (still held two frames on: still where the clock is)
    on = appearedOnClock(appeared, seen, 1033, 533, new Set([500]), holding);
    expect(on.appeared[2]).toBe(1033);
    expect(on.fresh).toEqual([]);
    // (let go: started now, and told as first seen, so that the frame shows it at its first size)
    on = appearedOnClock(appeared, seen, 1050, 550, new Set(), holding);
    expect(on.appeared[1]).toBe(1050);
    expect(on.appeared[2]).toBe(1050);
    expect(on.fresh).toEqual([500]);
    expect(holding.size).toBe(0);
    expect(grownIn([atom(1, 0, 0), atom(2, 2, 0)], [bond(1, 2)], on.appeared, 1050)![0].magnified).toBeCloseTo(APPEAR_FROM, 10);
    // (and on by its clock from there, not held again)
    on = appearedOnClock(appeared, seen, 1066, 566, new Set(), holding);
    expect(on.appeared[1]).toBe(1050);
    expect(on.fresh).toEqual([]);
  });
  it("tells those it holds, and holds none whose way in is done - asked again as its letters are set anew, it stays in view", () => {
    const seen = new Map<number, number>();
    const holding = new Set<number>();
    const appeared = { 1: 500, 2: 500 };
    let on = appearedOnClock(appeared, seen, 1000, 500, new Set([500]), holding);
    expect([...on.held]).toEqual([500]);
    on = appearedOnClock(appeared, seen, 1050, 550, new Set(), holding);
    expect(on.held.size).toBe(0);
    // (on its way still, a frame short of its time: held again, started again)
    on = appearedOnClock(appeared, seen, 1050 + APPEAR_MS - 1, 550 + APPEAR_MS - 1, new Set([500]), holding);
    expect([...on.held]).toEqual([500]);
    on = appearedOnClock(appeared, seen, 1050 + APPEAR_MS, 550 + APPEAR_MS, new Set(), holding);
    // (its way in done: asked to hold it, it does not - its clock where it was, nothing new)
    on = appearedOnClock(appeared, seen, 2000 + APPEAR_MS, 1500 + APPEAR_MS, new Set([500]), holding);
    expect(on.held.size).toBe(0);
    expect(on.appeared[1]).toBe(1050 + APPEAR_MS);
    expect(on.fresh).toEqual([]);
    expect(holding.size).toBe(0);
  });
  it("is held no longer than its longest - a last resort, many times the way in: the letters at a start are not waited out", () => {
    // (a structure's first letters at a fresh start were drawn 39 to 70 ms after it was put down, measured in the built app; the
    //  hold is a last resort for a text library that has stopped answering, never a time a working one runs into)
    expect(HELD_MOST_MS).toBeGreaterThanOrEqual(10 * APPEAR_MS);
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
  it("takes what an undo, a redo or a step of its own took even where it put something on the page - not one that stands there still under other numbers", () => {
    // (1-2-3 gone, 9 come where nothing stood)
    const other = { atoms: [A(4), A(5), A(9)], bonds: [B(3, 4, 5)] };
    expect(leftNow<TA, TB>([], two, other, 0).map((l) => l.atoms.length)).toEqual([]);
    expect(leftNow<TA, TB>([], two, other, 0, {}, undefined, true).map((l) => l.atoms.map((a) => a.id))).toEqual([[1, 2, 3]]);
    // (4-5 worked out again: the same places, new numbers)
    const again = { atoms: [A(1), A(2), A(3), { id: 14, x: 4, y: 0 }, { id: 15, x: 5, y: 0 }], bonds: [B(1, 1, 2), B(2, 2, 3), B(9, 14, 15)] };
    expect(leftNow<TA, TB>([], two, again, 0, {}, undefined, true)).toEqual([]);
    // (and elsewhere: gone from where it was)
    const moved = { ...again, atoms: again.atoms.map((a) => (a.id > 10 ? { ...a, y: 3 } : a)) };
    expect(leftNow<TA, TB>([], two, moved, 0, {}, undefined, true).map((l) => l.atoms.map((a) => a.id))).toEqual([[4, 5]]);
    // (as many atoms on the page after as before)
    const swapped = { atoms: [A(1), A(2), A(3), A(8), A(9)], bonds: [B(1, 1, 2), B(2, 2, 3), B(9, 8, 9)] };
    expect(leftNow<TA, TB>([], two, swapped, 0, {}, undefined, true).map((l) => l.atoms.map((a) => a.id))).toEqual([[4, 5]]);
  });
  it("lets go of those long gone - not by the page's time for the way out, which the drawing does not count by - and of those whose atoms are back (an undo, then a redo)", () => {
    const first = leftNow<TA, TB>([], two, without([4, 5]), 100);
    const rest = without([4, 5]);
    expect(leftNow(first, rest, rest, 100 + LEAVE_MS)).toBe(first);
    expect(leftNow(first, rest, rest, 100 + MARK_KEPT_MS - 1)).toHaveLength(1);
    expect(leftNow(first, rest, rest, 100 + MARK_KEPT_MS)).toEqual([]);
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
  it("lets a deletion of more atoms than are laid out afresh at each frame leave at its size, by its strength alone, and one too large to be written afresh at each go at once", () => {
    const many = (n: number): { atoms: TA[]; bonds: TB[] } => ({ atoms: Array.from({ length: n }, (_, i) => A(i + 1)), bonds: [] });
    const none = { atoms: [], bonds: [] };
    const small = leftNow<TA, TB>([], many(LEAVE_MOST), none, 0);
    expect(small).toHaveLength(LEAVE_MOST);
    expect(fadedLeft(small).size).toBe(0);
    const large = leftNow<TA, TB>([], many(LEAVE_MOST + 1), none, 0);
    expect(large).toHaveLength(LEAVE_MOST + 1);
    expect(fadedLeft(large).size).toBe(LEAVE_MOST + 1);
    // (a small one beside it, gone at another step, shrinks)
    const beside = [...large, { atoms: [A(9999)], bonds: [], at: 5, from: 1 }];
    expect(fadedLeft(beside).size).toBe(LEAVE_MOST + 1);
    expect(leftNow<TA, TB>([], many(FADE_MOST + 1), none, 0)).toEqual([]);
  });
});

describe("ringsLeft: the circles and fills that went with a structure's rings", () => {
  const ring = (at: number): Left<{ id: number }, unknown> => ({ atoms: [{ id: 1 }, { id: 2 }, { id: 3 }], bonds: [], at, from: 1 });
  const had = { circles: { "1-2-3": true, "7-8-9": true }, fills: { "1-2-3": "#ff0000" } };
  it("are told of the structure whose rings they are, where the step took them from the document", () => {
    const l = ring(0);
    expect(ringsLeft([l], [], had, { circles: { "7-8-9": true }, fills: {} })).toEqual([{ ...l, circles: ["1-2-3"], fills: { "1-2-3": "#ff0000" } }]);
  });
  it("are left to the document where it keeps them, and to what had left before", () => {
    const l = ring(0);
    const list = [l];
    expect(ringsLeft(list, [], had, had)).toBe(list);
    expect(ringsLeft([l, ring(5)], [l], had, { circles: {}, fills: {} })[0]).toBe(l);
    const same: readonly Left<{ id: number }, unknown>[] = [l];
    expect(ringsLeft(same, same, had, { circles: {}, fills: {} })).toBe(same);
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
  it("draws one too large to shrink at its size, laid out apart, as strong as one that shrinks", () => {
    const out = shrunkOut([left(0)], LEAVE_MS / 2, (a): ReturnType<typeof atom> & { apart?: number } => ({ ...a }), { ids: new Set([1, 2]), apart: (a) => ({ ...a, apart: -3 }) })!;
    expect(out.atoms).toEqual([{ id: 1, x: 0, y: 0, apart: -3 }, { id: 2, x: 2, y: 0, apart: -3 }]);
    expect(out.levels.get(1)).toBeCloseTo(0.88125, 10);
  });
  it("draws each of several by its own time", () => {
    const out = shrunkOut([left(0), { ...left(LEAVE_MS / 2), atoms: [atom(5, 0, 0), atom(6, 2, 0)] }], LEAVE_MS / 2, place)!;
    expect(out.levels.get(1)).toBeCloseTo(0.88125, 10);
    expect(out.levels.get(5)).toBeCloseTo(1, 10);
  });
});

describe("an edit that brings structures by itself (comingIntoView)", () => {
  it("is one while it runs, and not after - however it ends, and within another", () => {
    expect(bringingNow()).toBe(false);
    expect(comingIntoView(() => [bringingNow(), comingIntoView(bringingNow), bringingNow()])).toEqual([true, true, true]);
    expect(bringingNow()).toBe(false);
    expect(() =>
      comingIntoView(() => {
        throw new Error("no");
      }),
    ).toThrow("no");
    expect(bringingNow()).toBe(false);
  });
});

describe("returnedNow: the structures an undo, a redo or a step of its own brought", () => {
  const A = (id: number) => ({ id, x: id, y: 0 });
  const g = (ids: number[], bonds: { a: number; b: number }[] = []) => ({ atoms: ids.map(A), bonds: bonds.map((b, i) => ({ id: i + 1, ...b })) });
  it("marks each wholly new structure at the time, and keeps those still coming", () => {
    const out = returnedNow({ 9: 500 }, g([9]), g([9, 1, 2, 3, 4], [{ a: 1, b: 2 }, { a: 3, b: 4 }]), 600);
    expect(out).toEqual({ 9: 500, 1: 600, 2: 600, 3: 600, 4: 600 });
  });
  it("marks what came where something was taken in the same step, and none of one that stood there under other numbers", () => {
    expect(returnedNow({}, g([1, 2]), g([1, 3, 4]), 7)).toEqual({ 3: 7, 4: 7 });
    // (12 stands where 2 stood; 13 where nothing did)
    const after = { atoms: [A(1), { id: 12, x: 2, y: 0 }, A(13)], bonds: [] };
    expect(returnedNow({}, g([1, 2]), after, 7)).toEqual({ 13: 7 });
  });
  it("is what it was where nothing came, or a structure is only partly new", () => {
    const was: Appeared = {};
    expect(returnedNow(was, g([1, 2]), g([1, 2]), 0)).toBe(was);
    expect(returnedNow(was, g([1, 2]), g([1]), 0)).toBe(was);
    expect(returnedNow(was, g([1]), g([1, 2], [{ a: 1, b: 2 }]), 0)).toBe(was);
  });
  it("marks none of more atoms than are written afresh at each frame", () => {
    const many = Array.from({ length: FADE_MOST + 1 }, (_, i) => i + 1);
    const was = {};
    expect(returnedNow(was, g([]), g(many), 0)).toBe(was);
    expect(Object.keys(returnedNow(was, g([]), g(many.slice(0, FADE_MOST)), 0))).toHaveLength(FADE_MOST);
  });
});

describe("appearedOnClock: a put-down's time counted from the frame that first draws it", () => {
  it("starts each put-down at the clock's time the drawing first sees it, however long after it was marked - its first size then", () => {
    const seen = new Map<number, number>();
    // (marked at 128 ms; first seen at 151 ms, the clock at 500: measured, a pasted structure's first frame came 23 ms after its mark)
    const first = appearedOnClock({ 1: 128, 2: 128 }, seen, 500, 151);
    expect(first).toEqual({ appeared: { 1: 500, 2: 500 }, fresh: [128], held: new Set() });
    expect(appearLevel(first.appeared[1], 500)).toBe(APPEAR_FROM);
    // (seen again: the same time, nothing fresh - the clock goes on, the wall's time counts for nothing)
    const again = appearedOnClock({ 1: 128, 2: 128 }, seen, 500 + 1000 / 60, 9999);
    expect(again).toEqual({ appeared: { 1: 500, 2: 500 }, fresh: [], held: new Set() });
  });
  it("keeps each put-down's own: a second one from where the clock is when it is first seen", () => {
    const seen = new Map<number, number>();
    appearedOnClock({ 1: 0 }, seen, 10, 5);
    const out = appearedOnClock({ 1: 0, 7: 90 }, seen, 60, 95);
    expect(out).toEqual({ appeared: { 1: 10, 7: 60 }, fresh: [90], held: new Set() });
  });
  it("goes on from the size it was last drawn at, where it was still leaving as it came back", () => {
    const seen = new Map<number, number>();
    const out = appearedOnClock({ 1: 900 }, seen, 500, 0, undefined, undefined, () => 0.6);
    expect(out.fresh).toEqual([900]);
    expect(appearLevel(out.appeared[1], 500)).toBeCloseTo(0.6, 10);
    expect(appearLevel(out.appeared[1], 520)).toBeGreaterThan(0.6);
  });
  it("shows one put down since the drawing was made all the way in, however long after its mark it is first seen", () => {
    const out = appearedOnClock({ 1: 1000 }, new Map(), 40, 900);
    expect(out.fresh).toEqual([1000]);
    expect(appearLevel(out.appeared[1], 40)).toBe(APPEAR_FROM);
  });
  it("takes one whose time was up as the drawing was made as come already: never grown again", () => {
    const seen = new Map<number, number>();
    const out = appearedOnClock({ 1: 0, 2: 0 }, seen, 40, APPEAR_MS);
    expect(out.fresh).toEqual([]);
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
    expect(out.fresh).toEqual([l]);
    expect(out.left[0]).toMatchObject({ at: 300, from: 0.73 });
    expect(leaveLevel(out.left[0].at, 300, out.left[0].from)).toBeCloseTo(0.73, 10);
    // (seen again: as it was first seen, the size it was then kept)
    const again = leftOnClock([l], seen, 316, 9999, () => 0.2);
    expect(again.fresh).toEqual([]);
    expect(again.left[0]).toMatchObject({ at: 300, from: 0.73 });
  });
  it("takes the store's size where the drawing did not draw it smaller", () => {
    const out = leftOnClock([gone(100, 1)], new WeakMap(), 0, 100, () => undefined);
    expect(out.left[0]).toMatchObject({ at: 0, from: 1 });
  });
  it("takes one whose time was up as the drawing was made as gone already", () => {
    const out = leftOnClock([gone(0)], new WeakMap(), 50, LEAVE_MS, () => undefined);
    expect(out.fresh).toEqual([]);
    expect(stillLeaving(out.left, 50)).toBe(false);
  });
});

describe("the reaction arrows that go with a structure", () => {
  const structure = (id: number, x: number) => ({ atoms: [{ id, x, y: 0 }], bonds: [], at: 0, from: 1 });
  const arrow = (id: number, x: number) => ({ id, x, y: 0, angle: 0, length: 4 });
  it("leave with the one that left in the same step, each with the nearest of them", () => {
    const [early, a, b] = [structure(1, 0), structure(2, 10), structure(3, 30)];
    const arrows = [arrow(1, 5), arrow(2, 13), arrow(3, 26), arrow(4, 1)];
    const left = arrowsLeft([early, a, b], [early], arrows, [arrows[0]]);
    // (the one gone before them takes none, though the last stood nearest it)
    expect(left.map((l) => l.arrows?.map((x) => x.id))).toEqual([undefined, [2, 4], [3]]);
    // (nothing left with it, or nothing went: as it was)
    const [was, none] = [[early], [early, a]];
    expect(arrowsLeft(was, was, arrows, [])).toBe(was);
    expect(arrowsLeft(none, was, arrows, arrows)).toBe(none);
    expect(arrowsLeft([early], [early, a], arrows, []).map((l) => l.arrows)).toEqual([undefined]);
  });

  it("are as large and strong as it, about their own middle; with one that goes by its strength alone, at their own size", () => {
    expect(shrunkAbout({ x: 10, y: -4 }, 0.25, false)).toEqual({ size: 0.25, at: { x: 7.5, y: -3 }, strength: 0.5 });
    expect(shrunkAbout({ x: 10, y: -4 }, 0.25, true)).toEqual({ size: 1, at: { x: 0, y: -0 }, strength: 0.5 });
  });
});

describe("what came onto the page with a structure (broughtWith)", () => {
  const at = (id: number, x: number) => ({ id, x, y: 0 });
  const pageOf = (atoms: { id: number; x: number; y: number }[], arrows: object[] = [], pluses: object[] = [], captions: object[] = [], relations: object[] = [], bonds: object[] = []) => ({ model: { atoms, bonds }, arrows, pluses, captions, relations, shapes: [] }) as never;
  const arrow = (id: number, x: number) => ({ id, x, y: 0, angle: 0, length: 4 });

  it("is each arrow, + and words new in the step, by the nearest new atom or the one they belong to", () => {
    const before = pageOf([at(1, -20)], [arrow(1, -10)]);
    const after = pageOf([at(1, -20), at(2, 0), at(3, 10)], [arrow(1, -10), { ...arrow(2, 4), length: 5 }], [at(1, 9)], [{ ...at(1, 4), arrow: 2 }, { ...at(2, 0), of: { atom: 3 } }, { ...at(3, 0), of: { atom: 1 } }]);
    expect([...broughtWith(NONE_BROUGHT, before, after)]).toEqual([["arrow:2", 2], ["plus:1", 3], ["caption:1", 2], ["caption:2", 3]]);
  });

  it("is not the arrow of a step put in, which comes out of the one that moved on", () => {
    const got = broughtWith(NONE_BROUGHT, pageOf([at(1, 0)], [arrow(1, 5)]), pageOf([at(1, 0), at(2, 10)], [arrow(1, 15), arrow(2, 5)], [], [{ ...at(1, 5), arrow: 2 }]));
    expect(got.size).toBe(0);
  });

  it("is what it was where no atom came or went, and nothing of an arrow drawn by itself", () => {
    const page = [at(1, 0)];
    const was = new Map([["arrow:1", 1]]);
    expect(broughtWith(was, pageOf(page, [arrow(1, 3)]), pageOf(page, [arrow(1, 3), arrow(2, 5)]))).toBe(was);
  });

  it("is each arrow between atoms and orbital new on an atom new, or on a bond of one; not one new on what stood there", () => {
    const on = (id: number, ...ends: object[]) => ({ id, kind: "push", ends });
    const page = (atoms: number[], relations: object[]) => pageOf(atoms.map((n) => at(n, n)), [], [], [], relations, [{ id: 7, a: 2, b: 3 }]);
    const got = broughtWith(NONE_BROUGHT, page([1], []), page([1, 2, 3], [on(1, { atom: 1 }, { atom: 3 }), on(2, { bond: 7 }), on(3, { atom: 1 })]));
    expect([...got]).toEqual([["relation:1", 3], ["relation:2", 2]]);
  });

  it("is no more what was taken off by itself: back, it comes by itself", () => {
    const page = [at(1, 0)];
    const both = pageOf(page, [arrow(1, 5)], [at(1, 3)]);
    const without = broughtWith(new Map([["arrow:1", 1], ["plus:1", 1]]), both, pageOf(page, [], [at(1, 3)]));
    expect([...without]).toEqual([["plus:1", 1]]);
    expect(broughtWith(without, pageOf(page, [], [at(1, 3)]), both)).toBe(without);
  });
});

describe("a page not seen yet (`made` Infinity)", () => {
  it("has all that was put down there at once: one just put down, one held for its letters, one on its way", () => {
    const appeared = { 1: 500, 2: 490, 3: 480 };
    const seen = new Map([[480, 990]]);
    const holding = new Set([490]);
    const on = appearedOnClock(appeared, seen, 1000, Infinity, new Set([490]), holding);
    expect(on.appeared).toEqual({ 1: 1000 - APPEAR_MS, 2: 1000 - APPEAR_MS, 3: 1000 - APPEAR_MS });
    expect([on.fresh, [...on.held], [...holding]]).toEqual([[], [], []]);
    expect(stillAppearing(on.appeared, 1000)).toBe(false);
    // (seen from now on: none of them comes again, and one put down since does)
    const then = appearedOnClock({ ...appeared, 4: 1010 }, seen, 1016, 0, new Set(), holding);
    expect(then.fresh).toEqual([1010]);
    expect(stillAppearing({ 1: then.appeared[1], 2: then.appeared[2], 3: then.appeared[3] }, 1016)).toBe(false);
  });

  it("has all that left it gone at once, one on its way too", () => {
    const [now, onItsWay] = [500, 480].map((at) => ({ atoms: [{ id: at }], bonds: [], at, from: 1 }));
    const seen = new WeakMap([[onItsWay, { at: 990, from: 1 }]]);
    const { left, fresh } = leftOnClock([now, onItsWay], seen, 1000, Infinity, () => undefined);
    expect(left.map((l) => l.at)).toEqual([1000 - LEAVE_MS, 1000 - LEAVE_MS]);
    expect(fresh).toEqual([]);
    expect(leftOnClock([now, onItsWay], seen, 1016, 0, () => undefined).left.map((l) => l.at)).toEqual([1000 - LEAVE_MS, 1000 - LEAVE_MS]);
  });
});
