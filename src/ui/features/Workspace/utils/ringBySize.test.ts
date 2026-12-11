import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { layout2D } from "../../../../lib/layout/engine";
import { layoutJob } from "../chem/engineLayout";
import type { Model } from "../store/types";
import { ringAimOf, ringAtPoint, ringOnAtom, ringOnBond, ringRadius, ringRefused, ringSizeTyped, type RingJoined } from "./ringBySize";

type Pt = { x: number; y: number };
const L = NOMINAL_BOND_LENGTH;
const dist = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);
const middleOf = (ps: readonly Pt[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });

/**
 * Whether corners in order round a ring make a regular polygon of sides `side` (a hand-derived known answer): every
 * side that long, every corner as far from the middle - the circumradius, side / (2 sin(pi/n)) - and every angle
 * inside (n - 2) 180 / n degrees, each within 1e-6.
 */
function expectRegular(corners: readonly Pt[], side: number) {
  const n = corners.length;
  const middle = middleOf(corners);
  const inside = ((n - 2) * Math.PI) / n;
  corners.forEach((p, i) => {
    const next = corners[(i + 1) % n];
    const before = corners[(i + n - 1) % n];
    expect(Math.abs(dist(p, next) - side)).toBeLessThan(1e-6);
    expect(Math.abs(dist(p, middle) - ringRadius(n, side))).toBeLessThan(1e-6);
    const turn = Math.acos(((before.x - p.x) * (next.x - p.x) + (before.y - p.y) * (next.y - p.y)) / (dist(before, p) * dist(next, p)));
    expect(Math.abs(turn - inside)).toBeLessThan(1e-6);
  });
}

/** A ring of `n` carbons drawn as Meno's own Clean-up would, regular, sides a bond long, its middle at the origin; ids 1..n, bonds 101.. from atom i to i + 1. */
function ring(n: number, at: Pt = { x: 0, y: 0 }): Model {
  const corners = ringAtPoint(n, at);
  return {
    atoms: corners.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, r: 0.9, el: "C" })),
    bonds: corners.map((_, i) => ({ id: 101 + i, a: i + 1, b: ((i + 1) % n) + 1, order: 1, stereo: "none" })),
  };
}

/** The corners of the ring a join made, in order round it: the drawn atoms it is fused at or closes on, and its new ones. */
function cornersOf(drawing: Model, made: RingJoined, extra = 0): Pt[] {
  const ends = made.lines.slice(extra).map(([p]) => p);
  // (each line runs from a corner to the next: the first ends are the corners, in order)
  for (const p of ends) expect(made.atoms.some((q) => dist(p, q) < 1e-9) || drawing.atoms.some((q) => dist(p, q) < 1e-9)).toBe(true);
  return ends;
}

/** The model a join makes, the new atoms given ids from 1000 and the new bonds from 2000. */
function joinedModel(drawing: Model, made: RingJoined): Model {
  const id = (e: { id: number } | { new: number }) => ("id" in e ? e.id : 1000 + e.new);
  return {
    atoms: [...drawing.atoms, ...made.atoms.map((p, i) => ({ id: 1000 + i, x: p.x, y: p.y, r: 0.9, el: "C" }))],
    bonds: [...drawing.bonds, ...made.bonds.map((b, i) => ({ id: 2000 + i, a: id(b.a), b: id(b.b), order: 1 as const, stereo: "none" as const }))],
  };
}

describe("a ring's size typed in Quick Add's field", () => {
  it("is a whole number alone, 3 to 20 - in digits of either width; anything else is read as before", () => {
    expect(ringSizeTyped("8")).toBe(8);
    expect(ringSizeTyped("3")).toBe(3);
    expect(ringSizeTyped("20")).toBe(20);
    expect(ringSizeTyped(" 12 ")).toBe(12);
    // (an input method's digits, as one types them with a Japanese input method on)
    expect(ringSizeTyped("８")).toBe(8);
    expect(ringSizeTyped("2")).toBeNull();
    expect(ringSizeTyped("21")).toBeNull();
    expect(ringSizeTyped("0")).toBeNull();
    // (a SMILES after the number - or before it - is a SMILES: not a ring)
    expect(ringSizeTyped("8C")).toBeNull();
    expect(ringSizeTyped("8 C")).toBeNull();
    expect(ringSizeTyped("C8")).toBeNull();
    expect(ringSizeTyped("C1CCCCCCC1")).toBeNull();
    expect(ringSizeTyped("8.0")).toBeNull();
    expect(ringSizeTyped("-8")).toBeNull();
    expect(ringSizeTyped("")).toBeNull();
  });
});

describe("a ring on its own", () => {
  it.each([3, 5, 8, 12])("of %i is a regular polygon, every side a bond long, its middle where it is put", (n) => {
    const corners = ringAtPoint(n, { x: 4, y: -2 });
    expect(corners).toHaveLength(n);
    expectRegular(corners, L);
    const m = middleOf(corners);
    expect(Math.abs(m.x - 4)).toBeLessThan(1e-9);
    expect(Math.abs(m.y + 2)).toBeLessThan(1e-9);
  });

  it("lies with a side flat at the bottom - a three, a five, an eight - and a twelve with a corner straight up", () => {
    const flatBottom = (corners: Pt[]) => {
      const ys = corners.map((p) => p.y).sort((p, q) => p - q);
      return Math.abs(ys[0] - ys[1]) < 1e-9 && ys[2] - ys[1] > 1e-3;
    };
    expect(flatBottom(ringAtPoint(3, { x: 0, y: 0 }))).toBe(true);
    expect(flatBottom(ringAtPoint(5, { x: 0, y: 0 }))).toBe(true);
    expect(flatBottom(ringAtPoint(8, { x: 0, y: 0 }))).toBe(true);
    const twelve = ringAtPoint(12, { x: 0, y: 0 });
    expect(twelve.some((p) => Math.abs(p.x) < 1e-9 && Math.abs(p.y - ringRadius(12, L)) < 1e-9)).toBe(true);
  });

  it.each([4, 5, 6, 7, 8])("of %i is turned as Clean-up lays that ring out alone", (n) => {
    // (the known answer: Meno's own layout engine, given the ring drawn any way, gives its corners at these turns)
    const drawn = ring(n);
    const tilted = { ...drawn, atoms: drawn.atoms.map((a) => ({ ...a, x: a.x * Math.cos(0.4) - a.y * Math.sin(0.4), y: a.x * Math.sin(0.4) + a.y * Math.cos(0.4) })) };
    const out = layout2D(layoutJob(tilted).input);
    const turnsOf = (ps: Pt[]) => {
      const m = middleOf(ps);
      return ps.map((p) => Math.atan2(p.y - m.y, p.x - m.x)).sort((p, q) => p - q);
    };
    const engine = turnsOf(out.x.map((x, i) => ({ x, y: out.y[i] })));
    const ours = turnsOf(ringAtPoint(n, { x: 0, y: 0 }));
    ours.forEach((t, i) => expect(Math.abs(t - engine[i])).toBeLessThan(1e-6));
  });
});

describe("a ring fused on a bond", () => {
  it.each([3, 5, 8, 12])("of %i, on a six-membered ring's bond, is regular, outside it, the shared bond kept", (n) => {
    const six = ring(6);
    // (the bottom bond of the six: its corners 3 and 4, each at -60 and -120 degrees from its middle... any bond would do)
    const bond = six.bonds[2];
    const made = ringOnBond(six, bond.id, n)!;
    expect(made.atoms).toHaveLength(n - 2);
    // (n - 1 bonds new: the shared one is not drawn again)
    expect(made.bonds).toHaveLength(n - 1);
    for (const b of made.bonds) expect("id" in b.a && "id" in b.b && [b.a.id, b.b.id].sort().join() === [bond.a, bond.b].sort().join()).toBe(false);
    const corners = cornersOf(six, made);
    expectRegular(corners, L);
    expect(corners.slice(0, 2).map((p) => six.atoms.find((a) => dist(a, p) < 1e-9)!.id)).toEqual([bond.a, bond.b]);
    // (outside: its middle on the far side of the bond from the six's own middle, as far from the bond as its apothem)
    const a = six.atoms.find((x) => x.id === bond.a)!;
    const b = six.atoms.find((x) => x.id === bond.b)!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const out = { x: mid.x / Math.hypot(mid.x, mid.y), y: mid.y / Math.hypot(mid.x, mid.y) };
    const m = middleOf(corners);
    const apothem = L / (2 * Math.tan(Math.PI / n));
    expect(Math.abs((m.x - mid.x) * out.x + (m.y - mid.y) * out.y - apothem)).toBeLessThan(1e-6);
    // (and nothing of the six inside it: its new atoms all further from the six's middle than the bond is)
    for (const p of made.atoms) expect(Math.hypot(p.x, p.y)).toBeGreaterThan(Math.hypot(mid.x, mid.y));
  });

  it("puts a three's corner where the hand-derived answer has it: sqrt(3)/2 of a bond out from the bond's middle", () => {
    const six = ring(6);
    const bond = six.bonds[2];
    const [apex] = ringOnBond(six, bond.id, 3)!.atoms;
    const a = six.atoms.find((x) => x.id === bond.a)!;
    const b = six.atoms.find((x) => x.id === bond.b)!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    expect(Math.abs(dist(apex, mid) - (Math.sqrt(3) / 2) * L)).toBeLessThan(1e-9);
    expect(Math.hypot(apex.x, apex.y)).toBeGreaterThan(Math.hypot(mid.x, mid.y));
  });

  it("goes on round the rings in a bay, closing on the atom there: phenalene's thirteen carbons and fifteen bonds", () => {
    // (a six, a six fused on one of its bonds, and a third on the next bond round: the third shares a bond with the second)
    const six = ring(6);
    const two = joinedModel(six, ringOnBond(six, six.bonds[0].id, 6)!);
    const made = ringOnBond(two, six.bonds[1].id, 6)!;
    expect(made.atoms).toHaveLength(3);
    const three = joinedModel(two, made);
    expect(three.atoms).toHaveLength(13);
    expect(three.bonds).toHaveLength(15);
    // (no atom on another)
    three.atoms.forEach((p, i) => three.atoms.slice(i + 1).forEach((q) => expect(dist(p, q)).toBeGreaterThan(0.5 * L)));
  });

  it("on a bond alone, goes to the side the pointer is on; with no pointer, up", () => {
    const bond: Model = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: L, y: 0, r: 0.9, el: "C" },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }],
    };
    expect(ringOnBond(bond, 3, 6, { x: L / 2, y: -0.2 })!.atoms.every((p) => p.y < 0)).toBe(true);
    expect(ringOnBond(bond, 3, 6, { x: L / 2, y: 0.2 })!.atoms.every((p) => p.y > 0)).toBe(true);
    expect(ringOnBond(bond, 3, 6)!.atoms.every((p) => p.y > 0)).toBe(true);
  });

  it("draws nothing on a bond that is not there", () => {
    expect(ringOnBond(ring(6), 999, 5)).toBeNull();
  });
});

describe("a ring joined to an atom", () => {
  it.each([3, 6, 8])("of %i, on a six-membered ring's atom, hangs from a new bond straight out of the ring, regular", (n) => {
    const six = ring(6);
    const atom = six.atoms[0];
    const made = ringOnAtom(six, atom.id, n)!;
    expect(made.atoms).toHaveLength(n);
    expect(made.bonds).toHaveLength(n + 1);
    // (the new bond: from the atom, a bond long, along the line from the six's middle through the atom)
    const first = made.atoms[0];
    expect(Math.abs(dist(first, atom) - L)).toBeLessThan(1e-9);
    const out = { x: atom.x / Math.hypot(atom.x, atom.y), y: atom.y / Math.hypot(atom.x, atom.y) };
    expect(Math.abs((first.x - atom.x) / L - out.x)).toBeLessThan(1e-9);
    expect(Math.abs((first.y - atom.y) / L - out.y)).toBeLessThan(1e-9);
    expect(made.bonds[0]).toEqual({ a: { id: atom.id }, b: { new: 0 } });
    expectRegular(cornersOf(six, made, 1), L);
  });

  it("at an eight's atom where a three is fused, goes out on the bisector of the room the two rings leave", () => {
    // (the 9-azabicyclo[6.1.0]nonane frame: a three fused on an eight's bond; a ring joined at a fusion atom goes between the
    //  eight's other bond there and the three's apex, outside both, as Clean-up places a ring atom's group - ./ringsByHand)
    const eight = ring(8);
    const both = joinedModel(eight, ringOnBond(eight, eight.bonds[4].id, 3)!);
    const fusion = eight.bonds[4].a;
    const f = both.atoms.find((a) => a.id === fusion)!;
    const apex = both.atoms.find((a) => a.id === 1000)!;
    const other = both.atoms.find((a) => a.id === fusion - 1)!;
    const made = ringOnAtom(both, fusion, 6)!;
    const first = made.atoms[0];
    const angle = (p: Pt) => Math.acos(((p.x - f.x) * (first.x - f.x) + (p.y - f.y) * (first.y - f.y)) / (dist(p, f) * dist(first, f)));
    expect(Math.abs(angle(apex) - angle(other))).toBeLessThan(1e-9);
    // (outside: the room between them is the wide one, more than half a turn less the eight's and the three's corners)
    expect(angle(apex) + angle(other)).toBeGreaterThan(Math.PI / 2);
    expectRegular(cornersOf(both, made, 1), L);
  });

  it("goes straight on from a lone bond, and up at 30 degrees from an atom alone", () => {
    const line: Model = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: L, y: 0, r: 0.9, el: "C" },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }],
    };
    const on = ringOnAtom(line, 2, 5)!.atoms[0];
    expect(Math.abs(on.x - 2 * L)).toBeLessThan(1e-9);
    expect(Math.abs(on.y)).toBeLessThan(1e-9);
    const alone = ringOnAtom({ atoms: [line.atoms[0]], bonds: [] }, 1, 5)!.atoms[0];
    expect(Math.abs(alone.x - L * Math.cos(Math.PI / 6))).toBeLessThan(1e-9);
    expect(Math.abs(alone.y - L * Math.sin(Math.PI / 6))).toBeLessThan(1e-9);
  });
});

describe("what a ring typed is put on", () => {
  const six = ring(6);
  const none = { atoms: new Set<number>(), bonds: new Set<number>() };
  it("is the one bond or atom selected, else the atom or bond under the pointer, else the pointer's point", () => {
    // (a bond selected, the pointer over another: the bond selected - the maintainer's rule)
    expect(ringAimOf({ model: six, hovered: { atomId: null, bondId: 101 }, sel: { atoms: new Set([3, 4]), bonds: new Set([103]) } }, { x: 1, y: 1 })).toEqual({ bond: 103 });
    expect(ringAimOf({ model: six, hovered: { atomId: 2, bondId: null }, sel: none }, { x: 1, y: 1 })).toEqual({ atom: 2 });
    expect(ringAimOf({ model: six, hovered: { atomId: null, bondId: 103 }, sel: none }, { x: 1, y: 1 })).toEqual({ bond: 103, pointer: { x: 1, y: 1 } });
    expect(ringAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: { atoms: new Set([3, 4]), bonds: new Set([103]) } }, { x: 1, y: 1 })).toEqual({ bond: 103 });
    expect(ringAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: { atoms: new Set([5]), bonds: new Set() } }, null)).toEqual({ atom: 5 });
    // (more than one thing selected: none of them)
    expect(ringAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: { atoms: new Set([1, 2, 3]), bonds: new Set([101, 102]) } }, { x: 9, y: 9 })).toEqual({ at: { x: 9, y: 9 } });
    expect(ringAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: none }, null)).toBeUndefined();
  });
});

describe("ringRefused", () => {
  /** An atom `el` at the origin with `n` single bonds out to carbons, and a ring of three joined to it by one new bond. */
  const withBonds = (el: string, n: number, extra: { charge?: number } = {}) => {
    const atoms = [{ id: 1, x: 0, y: 0, el, ...extra }, ...Array.from({ length: n }, (_, k) => ({ id: 2 + k, x: Math.cos(k), y: Math.sin(k), el: "C" }))];
    const bonds = Array.from({ length: n }, (_, k) => ({ id: 100 + k, a: 1, b: 2 + k, order: 1 }));
    return { atoms, bonds };
  };
  const joinedTo = (id: number) => ({ atoms: [{ x: 5, y: 5 }], bonds: [{ a: { id }, b: { new: 0 } }], lines: [] });

  it("refuses a carbon of four bonds, an O of two, a carbocation of three; takes a carbon of three, an N of two, a metal, an R alone", () => {
    expect(ringRefused(withBonds("C", 4), joinedTo(1))).toBe("C has no room for another bond");
    expect(ringRefused(withBonds("O", 2), joinedTo(1))).toBe("O has no room for another bond");
    expect(ringRefused(withBonds("C", 3, { charge: 1 }), joinedTo(1))).toBe("C has no room for another bond");
    expect(ringRefused(withBonds("C", 3), joinedTo(1))).toBeNull();
    expect(ringRefused(withBonds("N", 2), joinedTo(1))).toBeNull();
    expect(ringRefused(withBonds("Fe", 6), joinedTo(1))).toBeNull();
    expect(ringRefused(withBonds("R", 0), joinedTo(1))).toBeNull();
  });

  it("refuses a group's label already bonded: OMe, Ph", () => {
    expect(ringRefused(withBonds("OMe", 1), joinedTo(1))).toBe("OMe has no room for another bond");
    expect(ringRefused(withBonds("Ph", 1), joinedTo(1))).toBe("Ph has no room for another bond");
  });

  it("counts each new bond: a carbon of three bonds takes one, not two", () => {
    const two = { atoms: [{ x: 5, y: 5 }, { x: 6, y: 5 }], bonds: [{ a: { id: 1 }, b: { new: 0 } }, { a: { id: 1 }, b: { new: 1 } }], lines: [] };
    expect(ringRefused(withBonds("C", 3), two)).toBe("C has no room for another bond");
    expect(ringRefused(withBonds("C", 2), two)).toBeNull();
  });
});
