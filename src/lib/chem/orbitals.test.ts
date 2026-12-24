import { describe, expect, it } from "vitest";
import { atomLobes, backShare, bondLobes, laidWayNear, orbitalCatches, orbitalsSettled, turnedByHand, turnWithin, twoPhased, type Lobe, type OrbitalForm, type OrbitalPage } from "./orbitals";
import { orbitalShape, relationRead, type Relation } from "./relation";

// Orbital lobes on a structure (docs/EDITOR-2D.md, *Orbital lobes*): what each kind is drawn as, and which way it points, against what
// a chemist draws - each known answer written by hand from the rules of the drawing and of hybridization.

const COS30 = Math.cos(Math.PI / 6);
type P = { x: number; y: number };

/** A page of atoms at `at`, numbered from 1, joined by `pairs`, whose bonds are numbered from 101. */
const page = (at: readonly (readonly [number, number])[], pairs: readonly (readonly [number, number])[]): OrbitalPage => ({
  atoms: at.map(([x, y], i) => ({ id: i + 1, x, y })),
  bonds: pairs.map(([a, b], i) => ({ id: 101 + i, a, b })),
});

/** `p` turned by `deg` about the origin. */
const turned = (p: OrbitalPage, deg: number): OrbitalPage => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return { ...p, atoms: p.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
};

const on = (id: number, atom: number, form: OrbitalForm, more: Partial<NonNullable<Relation["shape"]>> = {}): Relation => ({ id, kind: "orbital", ends: [{ atom }], shape: orbitalShape({ form, ...more }) });

/** The ways orbitals of `forms` - each on its atom - are laid when put on `p` together. */
const laid = (p: OrbitalPage, forms: readonly (readonly [number, OrbitalForm])[]) =>
  orbitalsSettled(
    forms.map(([atom, form], i) => on(i + 1, atom, form)),
    p,
    [],
    p,
  ).map((r) => Math.round(r.shape!.way! * 10) / 10);

/** The ends of a lobe's segments: points of its edge. */
const knots = (l: Lobe): P[] => l.curve.filter((_, i) => i % 3 === 0);
const far = (l: Lobe, from: P) => Math.max(...knots(l).map((q) => Math.hypot(q.x - from.x, q.y - from.y)));

const ETHENE = page([[0, 0], [1, 0]], [[1, 2]]);
/** s-trans butadiene, its middle bond falling: C1 low, C2 high, C3 low, C4 high. */
const BUTADIENE = page(
  [
    [0, 0],
    [COS30, 0.5],
    [2 * COS30, 0],
    [3 * COS30, 0.5],
  ],
  [
    [1, 2],
    [2, 3],
    [3, 4],
  ],
);

describe("what each orbital is drawn as", () => {
  const at = { x: 0, y: 0 };

  it("an s: one lobe, a circle round its atom, in one phase", () => {
    const [s, ...rest] = atomLobes("s", { at, way: 40, bond: 1, size: 1 });
    expect(rest).toEqual([]);
    expect(s.first).toBe(true);
    const r = knots(s).map((q) => Math.hypot(q.x, q.y));
    for (const x of r) expect(x).toBeCloseTo(r[0], 12);
  });

  it("a p: two lobes alike, either side of its atom, meeting there, of the two phases", () => {
    const [a, b] = atomLobes("p", { at, way: 90, bond: 1, size: 1 });
    expect([a.first, b.first]).toEqual([true, false]);
    expect(a.tip.x).toBeCloseTo(0, 12);
    expect(a.tip.y).toBeGreaterThan(0.5);
    // (each the other's image through the atom)
    a.curve.forEach((q, i) => {
      expect(b.curve[i].x).toBeCloseTo(-q.x, 12);
      expect(b.curve[i].y).toBeCloseTo(-q.y, 12);
    });
    expect(knots(a).some((q) => Math.hypot(q.x, q.y) < 1e-12)).toBe(true);
  });

  it("a hybrid: a large lobe the way it points and a small one of the other phase behind, the smaller the more s it has", () => {
    // (the angular part of a hybrid with s character s, along its axis: sqrt(3(1 - s)) +- sqrt(s))
    expect(backShare("sp")).toBeCloseTo((Math.sqrt(3) - 1) / (Math.sqrt(3) + 1), 12);
    expect(backShare("sp2")).toBeCloseTo((Math.sqrt(2) - Math.sqrt(1 / 3)) / (Math.sqrt(2) + Math.sqrt(1 / 3)), 12);
    expect(backShare("sp3")).toBeCloseTo(0.5, 12);
    const backs = (["sp", "sp2", "sp3"] as const).map((form) => {
      const [front, back] = atomLobes(form, { at, way: 0, bond: 1, size: 1 });
      expect([front.first, back.first]).toEqual([true, false]);
      expect(front.tip.x).toBeGreaterThan(0);
      expect(back.tip.x).toBeLessThan(0);
      return -back.tip.x / front.tip.x;
    });
    expect(backs[0]).toBeCloseTo(backShare("sp"), 12);
    expect(backs[1]).toBeCloseTo(backShare("sp2"), 12);
    expect(backs[2]).toBeCloseTo(0.5, 12);
  });

  it("a sigma: one lobe along its bond, over both atoms; a pi: two, one along each side, of the two phases", () => {
    const bond = { a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, bond: 1, size: 1 };
    const [sigma, ...none] = bondLobes("sigma", bond);
    expect(none).toEqual([]);
    const xs = knots(sigma).map((q) => q.x);
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(1);
    const [over, under] = bondLobes("pi", bond);
    expect([over.first, under.first]).toEqual([true, false]);
    // (clear of the bond: a node lies along it)
    expect(Math.min(...knots(over).map((q) => q.y))).toBeGreaterThan(0.1);
    expect(Math.max(...knots(under).map((q) => q.y))).toBeLessThan(-0.1);
    expect(over.middle.x).toBeCloseTo(0.5, 12);
  });

  it("has two phases to tell apart where it has two lobes, and one where it has one", () => {
    const lobes = (form: OrbitalForm) => (form === "sigma" || form === "pi" ? bondLobes(form, { a: at, b: { x: 1, y: 0 }, bond: 1, size: 1 }) : atomLobes(form, { at, way: 90, bond: 1, size: 1 }));
    for (const form of ["s", "p", "sp", "sp2", "sp3", "sigma", "pi"] as const) {
      expect([form, lobes(form).length, lobes(form).map((l) => l.first)]).toEqual([form, twoPhased(form) ? 2 : 1, twoPhased(form) ? [true, false] : [true]]);
    }
  });

  it("is drawn larger and smaller by its size, and begins past its atom's label", () => {
    const one = atomLobes("p", { at, way: 0, bond: 1, size: 1 });
    const small = atomLobes("p", { at, way: 0, bond: 1, size: 0.65 });
    expect(far(small[0], at)).toBeCloseTo(0.65 * far(one[0], at), 12);
    const past = atomLobes("p", { at, way: 0, bond: 1, size: 1, clear: (u) => (u.x > 0 ? 0.3 : 0.2) });
    expect(Math.min(...knots(past[0]).map((q) => q.x))).toBeCloseTo(0.3, 12);
    expect(Math.max(...knots(past[1]).map((q) => q.x))).toBeCloseTo(-0.2, 12);
    expect(past[0].tip.x).toBeCloseTo(0.3 + one[0].tip.x, 12);
  });
});

describe("the way each points as it is put down", () => {
  it("the p orbitals of ethene: side by side across the double bond, the first phase up on both", () => {
    expect(laid(ETHENE, [[1, "p"], [2, "p"]])).toEqual([90, 90]);
    // (the bond upright: across it still, both the same way)
    expect(laid(turned(ETHENE, 90), [[1, "p"], [2, "p"]])).toEqual([0, 0]);
  });

  it("butadiene's four: side by side, all across the line of the chain, not of each bond of its zigzag", () => {
    expect(laid(BUTADIENE, [[1, "p"], [2, "p"], [3, "p"], [4, "p"]])).toEqual([90, 90, 90, 90]);
    expect(laid(turned(BUTADIENE, 30), [[1, "p"], [2, "p"], [3, "p"], [4, "p"]])).toEqual([120, 120, 120, 120]);
  });

  it("an allyl's three stand upright on its bend", () => {
    const allyl = page([[0, 0], [COS30, 0.5], [2 * COS30, 0]], [[1, 2], [2, 3]]);
    expect(laid(allyl, [[1, "p"], [2, "p"], [3, "p"]])).toEqual([90, 90, 90]);
  });

  it("the lone pairs of a carbonyl's oxygen: two sp2 where the other two bonds of a trigonal atom would be", () => {
    // (C=O to the right: at 60 and -60 of the way on from the bond)
    const carbonyl = page([[0, 0], [1, 0]], [[1, 2]]);
    expect(laid(carbonyl, [[2, "sp2"], [2, "sp2"]]).sort((a, b) => a - b)).toEqual([60, 300]);
  });

  it("an sp straight on from its atom's one bond - a nitrile's lone pair", () => {
    expect(laid(ETHENE, [[2, "sp"]])).toEqual([0]);
    expect(laid(ETHENE, [[1, "sp"]])).toEqual([180]);
  });

  it("the two sp3 pairs of an ether's oxygen: evenly in the room its bonds leave; one alone, opposite them", () => {
    // (an oxygen at the top of its bend: its bonds at 210 and 330, 240 of room between)
    const ether = page([[0, 0], [COS30, 0.5], [2 * COS30, 0]], [[1, 2], [2, 3]]);
    expect(laid(ether, [[2, "sp3"], [2, "sp3"]]).sort((a, b) => a - b)).toEqual([50, 130]);
    expect(laid(ether, [[2, "sp3"]])).toEqual([90]);
  });

  it("two p on one atom - an alkyne's: across one another", () => {
    const [a, b] = laid(ETHENE, [[1, "p"], [1, "p"]]);
    expect(turnWithin(a - b) % 180).toBe(90);
  });
});

describe("the way each points through an edit", () => {
  const settled = (rs: readonly Relation[], was: OrbitalPage, now: OrbitalPage) => orbitalsSettled(rs, now, rs, was);
  const put = (p: OrbitalPage, rs: readonly Relation[]) => orbitalsSettled(rs, p, [], p);
  const ways = (rs: readonly Relation[]) => rs.map((r) => Math.round(r.shape!.way! * 10) / 10);

  it("turned with its drawing: across the bond still, each phase on the side it was", () => {
    const rs = put(ETHENE, [on(1, 1, "p"), on(2, 2, "p")]);
    expect(ways(settled(rs, ETHENE, turned(ETHENE, 40)))).toEqual([130, 130]);
    // (all the way over: its first phase now down, as the drawing's upper side is)
    let [at, held] = [ETHENE, rs];
    for (let deg = 20; deg <= 180; deg += 20) {
      const next = turned(ETHENE, deg);
      held = settled(held, at, next);
      at = next;
    }
    expect(ways(held)).toEqual([270, 270]);
  });

  it("one turned by hand keeps its angle to the bonds of its atom", () => {
    const [r] = put(ETHENE, [on(1, 1, "p", { way: 60 })]);
    expect(turnedByHand(r, [r], ETHENE)).toBe(true);
    const [then] = settled([r], ETHENE, turned(ETHENE, 40));
    expect(ways([then])).toEqual([100]);
  });

  it("one as Meno lays it is laid again where its atom gains a bond; one turned by hand is not", () => {
    // (an sp3 alone on a chain's end, then on its bend)
    const end = page([[0, 0], [COS30, 0.5], [2 * COS30, 0]], [[1, 2]]);
    const bend: OrbitalPage = { ...end, bonds: [...end.bonds, { id: 102, a: 2, b: 3 }] };
    const rs = put(end, [on(1, 2, "sp3")]);
    expect(ways(rs)).toEqual([90]);
    const one = put(end, [on(1, 2, "sp3", { way: 10 })]);
    expect(ways(settled(one, end, bend))).toEqual([10]);
    const p = put(end, [on(1, 2, "p")]);
    expect(ways(p)).toEqual([120]);
    expect(ways(settled(p, end, bend))).toEqual([90]);
  });

  it("is the same list where nothing of it changes, an s and a pi's among it", () => {
    const rs = put(ETHENE, [on(1, 1, "s"), { id: 2, kind: "orbital", ends: [{ bond: 101 }], shape: { form: "pi" } }, on(3, 2, "p")]);
    expect(orbitalsSettled(rs, ETHENE, rs, ETHENE)).toBe(rs);
    expect(rs[0].shape).toEqual({ form: "s" });
    expect(rs[1].shape).toEqual({ form: "pi" });
  });

  it("says the way Meno would lay one, nearest the way it points", () => {
    const r = on(1, 1, "p", { way: 250 });
    expect(laidWayNear(r, [r], ETHENE)).toBe(270);
  });
});

describe("an orbital read from a file", () => {
  const data = (more: object) => ({ id: 4, kind: "orbital", ends: [{ atom: 3 }], shape: { form: "p", way: 90 }, ...more });

  it("is what was kept: its form, way, size, phases and colours", () => {
    const whole = data({ shape: { form: "sp2", way: 60, size: 0.65, swapped: true, other: "#aa3344" }, color: "#317689" });
    expect(relationRead(whole)).toEqual(whole);
    expect(relationRead({ ...data({}), ends: [{ bond: 7 }], shape: { form: "pi" } })).toEqual({ id: 4, kind: "orbital", ends: [{ bond: 7 }], shape: { form: "pi" } });
  });

  it("is none where its form is not known, or not one of what it is on", () => {
    expect(relationRead(data({ shape: { form: "d" } }))).toBeNull();
    expect(relationRead(data({ shape: { form: "pi" } }))).toBeNull();
    expect(relationRead({ ...data({}), ends: [{ bond: 7 }] })).toBeNull();
    expect(relationRead(data({ ends: [{ atom: 3 }, { atom: 4 }] }))).toBeNull();
    expect(relationRead(data({ ends: [{ atom: 3, h: true }] }))).toBeNull();
  });

  it("lets go what is not a value it could have", () => {
    expect(relationRead(data({ shape: { form: "p", way: 450, size: 40, swapped: 1, other: "red" } }))).toEqual(data({ shape: { form: "p", way: 90 } }));
  });

  it("is one free on the page where it has no end and a place: any form, its way kept; none with no place", () => {
    const free = (more: object) => ({ id: 4, kind: "orbital", ends: [], at: { x: 3, y: -4 }, shape: { form: "p", way: 20 }, ...more });
    expect(relationRead(free({}))).toEqual(free({}));
    expect(relationRead(free({ shape: { form: "sigma", way: 60, size: 0.65 } }))).toEqual(free({ shape: { form: "sigma", way: 60, size: 0.65 } }));
    // (a round one points no way)
    expect(relationRead(free({ shape: { form: "s", way: 60 } }))).toEqual(free({ shape: { form: "s" } }));
    for (const at of [undefined, null, { x: 3 }, { x: 3, y: "4" }, { x: Infinity, y: 0 }]) expect(relationRead(free({ at }))).toBeNull();
    expect(relationRead({ ...free({}), kind: "link" })).toBeNull();
    // (on an atom, it is where its atom is: a place beside is let go)
    expect(relationRead({ ...data({}), at: { x: 3, y: -4 } })).toEqual(data({}));
  });
});

describe("what an orbital turned or sized by hand catches at", () => {
  // Ethene, its bond level, a methyl up from its first carbon at 120 degrees; a p on each carbon of the double bond.
  const ethene = page([[0, 0], [1.5, 0], [-0.75, 0.75 * Math.sqrt(3)], [9, 9]], [[1, 2], [1, 3]]);
  const p = (id: number, atom: number, way: number, size?: number): Relation => ({ id, kind: "orbital", ends: [{ atom }], shape: { form: "p", way, ...(size ? { size } : {}) } });

  it("the bonds of its atom, the ways its neighbours' orbitals point, level and upright; the regular size and theirs", () => {
    const { ways, sizes } = orbitalCatches(p(21, 1, 90), [p(21, 1, 90), p(22, 2, 75, 0.65), p(23, 4, 33, 1.35)], ethene);
    expect(ways.map((w) => Math.round(w)).sort((a, b) => a - b)).toEqual([0, 75, 120]);
    expect([...sizes].sort((a, b) => a - b)).toEqual([0.65, 1]);
  });

  it("free on the page: level and upright, and every size there; a bond's on its bond, no way", () => {
    const free: Relation = { id: 24, kind: "orbital", ends: [], at: { x: 0, y: 5 }, shape: { form: "p", way: 10 } };
    const all = [free, p(22, 2, 75, 0.65)];
    expect(orbitalCatches(free, all, ethene)).toEqual({ ways: [0], sizes: [1, 0.65] });
    expect(orbitalCatches({ id: 25, kind: "orbital", ends: [{ bond: 101 }], shape: { form: "pi" } }, all, ethene)).toEqual({ ways: [], sizes: [1, 0.65] });
  });
});
