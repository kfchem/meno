import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { hydrogenCounts } from "../../../../lib/chem/perception/hydrogens";
import type { Model } from "../store/types";
import { ringAtPoint, ringOnAtom, ringOnBond, ringRadius, ringThroughAtom, joinRefused, waysOut, type RingJoined } from "./ringBySize";
import { ringSizeTyped } from "../chem/resolve";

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

/** A regular ring of `n` carbons, sides a bond long, its middle at the origin; ids 1..n, bonds 101.. from atom i to i + 1. */
function ring(n: number, at: Pt = { x: 0, y: 0 }): Model {
  const corners = ringAtPoint(n, at);
  return {
    atoms: corners.map((p, i) => ({ id: i + 1, x: p.x, y: p.y, r: 0.9, el: "C" })),
    bonds: corners.map((_, i) => ({ id: 101 + i, a: i + 1, b: ((i + 1) % n) + 1, order: 1, stereo: "none" })),
  };
}

/**
 * The corners of the ring a join made, in order round it: the drawn atoms it is fused at or closes on, and its new ones - read off
 * its new bonds, which go round it in order (after the `extra` joining it to an atom); fused on a bond, that bond, not drawn again,
 * closes it: its two atoms first.
 */
function cornersOf(drawing: Model, made: RingJoined, extra = 0): Pt[] {
  const at = (e: { id: number } | { new: number }): Pt => ("id" in e ? drawing.atoms.find((a) => a.id === e.id)! : made.atoms[e.new]);
  const sides = made.bonds.slice(extra);
  const ends = [sides[0].a, ...sides.map((b) => b.b)].map(at);
  if (dist(ends[0], ends[ends.length - 1]) < 1e-9) return ends.slice(0, -1);
  return [ends[ends.length - 1], ...ends.slice(0, -1)];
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

describe("a regular ring", () => {
  it.each([3, 5, 8, 12])("of %i is a regular polygon, every side a bond long, its middle where it is put", (n) => {
    const corners = ringAtPoint(n, { x: 4, y: -2 });
    expect(corners).toHaveLength(n);
    expectRegular(corners, L);
    const m = middleOf(corners);
    expect(Math.abs(m.x - 4)).toBeLessThan(1e-9);
    expect(Math.abs(m.y + 2)).toBeLessThan(1e-9);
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

  /** Regular sixes sharing sides, their middles at the places `cells` of a honeycomb (a step along x, a step at 60 degrees), turned by `turn` about the origin: one atom at each corner. */
  function sheet(cells: readonly (readonly [number, number])[], turn = 0): Model {
    const atoms: Model["atoms"] = [];
    const bonds: Model["bonds"] = [];
    const step = Math.sqrt(3) * L;
    for (const [q, r] of cells) {
      const ids = ringAtPoint(6, { x: step * (q + r / 2), y: step * (Math.sqrt(3) / 2) * r }).map((c) => {
        const p = { x: c.x * Math.cos(turn) - c.y * Math.sin(turn), y: c.x * Math.sin(turn) + c.y * Math.cos(turn) };
        const had = atoms.find((a) => dist(a, p) < 1e-6);
        if (!had) atoms.push({ id: atoms.length + 1, x: p.x, y: p.y, r: 0.9, el: "C" });
        return had?.id ?? atoms.length;
      });
      ids.forEach((id, k) => {
        const next = ids[(k + 1) % 6];
        if (!bonds.some((b) => [b.a, b.b].includes(id) && [b.a, b.b].includes(next))) bonds.push({ id: 101 + bonds.length, a: id, b: next, order: 1, stereo: "none" });
      });
    }
    return { atoms, bonds };
  }

  it("on the middle bond of a bay, goes into the bay and closes on both its sides, however the sheet is turned and wherever the pointer is", () => {
    // (three sixes round a corner, as phenanthrene's, the middle one at the origin and the others to its left and at 60 degrees: the
    //  bay between them faces 120 degrees, its middle bond the middle ring's side there)
    for (let k = 0; k < 12; k++) {
      const turn = (k * Math.PI) / 6;
      const three = sheet([[-1, 0], [0, 0], [0, 1]], turn);
      expect([three.atoms.length, three.bonds.length]).toEqual([14, 16]);
      const mid = { x: (Math.sqrt(3) / 2) * L * Math.cos((2 * Math.PI) / 3 + turn), y: (Math.sqrt(3) / 2) * L * Math.sin((2 * Math.PI) / 3 + turn) };
      const bay = three.bonds.find((b) => dist(middleOf([b.a, b.b].map((id) => three.atoms.find((x) => x.id === id)!)), mid) < 1e-6)!;
      for (const at of [undefined, { x: 1.1 * mid.x, y: 1.1 * mid.y }, { x: 0.9 * mid.x, y: 0.9 * mid.y }]) {
        const made = ringOnBond(three, bay.id, 6, at)!;
        expect([made.atoms.length, made.bonds.length]).toEqual([2, 3]);
        // (pyrene's sixteen carbons and nineteen bonds, every two atoms a bond apart or more)
        const four = joinedModel(three, made);
        expect([four.atoms.length, four.bonds.length]).toEqual([16, 19]);
        four.atoms.forEach((p, i) => four.atoms.slice(i + 1).forEach((q) => expect(dist(p, q)).toBeGreaterThan(0.99 * L)));
      }
    }
  });

  it("goes into a bay whose atom stands just where a corner comes, not inside the ring there, whose atoms stand a little off theirs", () => {
    // (the same three sixes; the bay's middle bond goes from the lower left to the top of the ring at the origin. The bay's atom on its
    //  left is drawn in from 120 degrees to the 108 of a five: the five's corner is on it, and 0.21 of a bond from the ring's own atoms)
    const three = sheet([[-1, 0], [0, 0], [0, 1]]);
    const atomAt = (x: number, y: number) => three.atoms.find((a) => dist(a, { x: x * L, y: y * L }) < 1e-6)!;
    const h = Math.sqrt(3) / 2;
    const [end, left, top] = [atomAt(-2 * h, 1), atomAt(-h, 0.5), atomAt(0, 1)];
    const bay = three.bonds.find((b) => [b.a, b.b].includes(left.id) && [b.a, b.b].includes(top.id))!;
    const five = ringOnBond(three, bay.id, 5)!;
    expect(five.atoms).toHaveLength(1);
    const pulled: Model = { ...three, atoms: three.atoms.map((a) => (a.id === end.id ? { ...a, x: left.x + L * Math.cos((138 * Math.PI) / 180), y: left.y + L * Math.sin((138 * Math.PI) / 180) } : a)) };
    const made = ringOnBond(pulled, bay.id, 5)!;
    expect(made.bonds).toEqual(five.bonds);
    expect(dist(made.atoms[0], five.atoms[0])).toBeLessThan(1e-6);
  });

  it("closes a ring of rings on both the last one's neighbours: kekulene's forty-eight carbons and sixty bonds", () => {
    // (the twelve places two steps from the middle one, in order round; the last left out)
    const round = [[2, 0], [1, 1], [0, 2], [-1, 2], [-2, 2], [-2, 1], [-2, 0], [-1, -1], [0, -2], [1, -2], [2, -2], [2, -1]] as const;
    const eleven = sheet(round.slice(0, 11));
    expect([eleven.atoms.length, eleven.bonds.length]).toEqual([46, 56]);
    const whole = sheet(round);
    // (the two bonds the twelfth shares with its neighbours: those of the eleven whose ring of six brings two atoms and closes the round)
    const closing = eleven.bonds.filter((b) => {
      const made = ringOnBond(eleven, b.id, 6)!;
      const all = joinedModel(eleven, made);
      return all.atoms.length === 48 && all.bonds.length === 60 && all.atoms.every((p) => whole.atoms.some((a) => dist(a, p) < 1e-6));
    });
    expect(closing.length).toBeGreaterThanOrEqual(2);
  });

  it("goes to the free side of a chain bent back over the bond, and does not close on the chain's end", () => {
    // (1-2, on by 3 and 4 back over it to 5, where the apex of a three on 1-2 would be; 6 on 1, down)
    const h = Math.sqrt(3) / 2;
    const points = [[0, 0], [1, 0], [2, 0], [1.5, h], [0.5, h], [-0.5, -h]];
    const chain: Model = {
      atoms: points.map(([x, y], i) => ({ id: i + 1, x: x * L, y: y * L, r: 0.9, el: "C" })),
      bonds: [[1, 2], [2, 3], [3, 4], [4, 5], [1, 6]].map(([a, b], i) => ({ id: 101 + i, a, b, order: 1, stereo: "none" })),
    };
    const made = ringOnBond(chain, 101, 3)!;
    expect(made.bonds).toEqual([{ a: { id: 2 }, b: { new: 0 } }, { a: { new: 0 }, b: { id: 1 } }]);
    expect(made.atoms).toHaveLength(1);
    expect(dist(made.atoms[0], { x: 0.5 * L, y: -h * L })).toBeLessThan(1e-9);
  });

  it("closes on an atom a metal's bond to a ring's middle ties in, and not on the same atom untied", () => {
    // (a six, 1 to 6; the three on its bond 1-2 has its apex where 7 stands, which a metal, 8, holds: tied to the six by its middle, or not)
    const six = ring(6);
    const [a, b] = six.atoms;
    const out = middleOf([a, b]);
    const far = Math.hypot(out.x, out.y);
    const apex = { x: out.x * (1 + ((Math.sqrt(3) / 2) * L) / far), y: out.y * (1 + ((Math.sqrt(3) / 2) * L) / far) };
    const held = (endpoints?: number[]): Model => ({
      atoms: [...six.atoms, { id: 7, ...apex, r: 0.9, el: "C" }, { id: 8, x: 20, y: 20, r: 0.9, el: "Fe" }],
      bonds: [...six.bonds, { id: 107, a: 8, b: 7, order: 1, stereo: "none" }, ...(endpoints ? [{ id: 108, a: 8, b: endpoints[0], endpoints, order: 1 as const, stereo: "none" as const }] : [])],
    });
    expect(ringOnBond(held([1, 2, 3, 4, 5, 6]), six.bonds[0].id, 3)).toEqual({ atoms: [], bonds: [{ a: { id: 2 }, b: { id: 7 } }, { a: { id: 7 }, b: { id: 1 } }] });
    expect(ringOnBond(held(), six.bonds[0].id, 3)).toBeNull();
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

  it("leaves a lone bond at 120 degrees, the higher side where both are alike, and an atom alone up at 30 degrees", () => {
    const line: Model = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: L, y: 0, r: 0.9, el: "C" },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }],
    };
    const on = ringOnAtom(line, 2, 5)!.atoms[0];
    expect(Math.abs(on.x - (L + L * Math.cos(Math.PI / 3)))).toBeLessThan(1e-9);
    expect(Math.abs(on.y - L * Math.sin(Math.PI / 3))).toBeLessThan(1e-9);
    const alone = ringOnAtom({ atoms: [line.atoms[0]], bonds: [] }, 1, 5)!.atoms[0];
    expect(Math.abs(alone.x - L * Math.cos(Math.PI / 6))).toBeLessThan(1e-9);
    expect(Math.abs(alone.y - L * Math.sin(Math.PI / 6))).toBeLessThan(1e-9);
  });
});

describe("a ring with the atom in it", () => {
  /** Whether each new bond joins new atoms or the atom itself, and never an atom drawn already. */
  const closesOnNothing = (made: RingJoined, atom: number) => made.bonds.every((b) => [b.a, b.b].every((e) => !("id" in e) || e.id === atom));
  /** The new atom nearest any atom drawn but the one the ring goes through, in bond lengths. */
  const nearest = (drawing: Model, made: RingJoined, atom: number) => Math.min(...made.atoms.flatMap((p) => drawing.atoms.filter((a) => a.id !== atom).map((a) => dist(p, a) / L)));
  /** The angles between the bonds round `atom`, in degrees, in order round it from the first drawn. */
  const anglesRound = (m: Model, atom: number) => {
    const x = m.atoms.find((a) => a.id === atom)!;
    const ways = m.bonds
      .filter((b) => b.a === atom || b.b === atom)
      .map((b) => m.atoms.find((a) => a.id === (b.a === atom ? b.b : b.a))!)
      .map((p) => Math.atan2(p.y - x.y, p.x - x.x))
      .sort((p, q) => p - q);
    return ways.map((t, i) => (((i + 1 < ways.length ? ways[i + 1] : ways[0] + 2 * Math.PI) - t) * 180) / Math.PI).sort((p, q) => p - q);
  };
  /** Butane's zigzag, its four carbons 1 to 4 from the left, the second up. */
  const chain = (): Model => ({
    atoms: [0, 1, 2, 3].map((i) => ({ id: i + 1, x: i * L * Math.cos(Math.PI / 6), y: i % 2 ? L / 2 : 0, r: 0.9, el: "C" })),
    bonds: [0, 1, 2].map((i) => ({ id: 101 + i, a: i + 1, b: i + 2, order: 1 as const, stereo: "none" as const })),
  });

  it("a five on a six's atom stands straight out of the six: 120 in the six, 108 in the five, 66 on either side", () => {
    const six = ring(6);
    const made = ringThroughAtom(six, 1, 5)!;
    expect(made.atoms).toHaveLength(4);
    expect(made.bonds).toHaveLength(5);
    expect(closesOnNothing(made, 1)).toBe(true);
    // (the six's first corner is straight up from its middle, L away: the five's middle on past it, the five's radius further)
    const five = cornersOf(six, made);
    expectRegular(five, L);
    const middle = middleOf(five);
    expect(Math.abs(middle.x)).toBeLessThan(1e-6);
    expect(Math.abs(middle.y - (L + ringRadius(5, L)))).toBeLessThan(1e-6);
    anglesRound(joinedModel(six, made), 1).forEach((t, i) => expect(Math.abs(t - [66, 66, 108, 120][i])).toBeLessThan(1e-6));
  });

  it("on a chain's CH2, on the side the chain leaves open: a three there has its two carbons above an upper one, below a lower one", () => {
    const up = ringThroughAtom(chain(), 2, 3)!;
    expect(up.atoms).toHaveLength(2);
    expect(up.bonds).toHaveLength(3);
    // (hand-derived: each half a bond to the side, sqrt(3)/2 of a bond up)
    const at = chain().atoms[1];
    for (const p of up.atoms) {
      expect(Math.abs(Math.abs(p.x - at.x) - L / 2)).toBeLessThan(1e-6);
      expect(Math.abs(p.y - at.y - (Math.sqrt(3) / 2) * L)).toBeLessThan(1e-6);
    }
    expect(ringThroughAtom(chain(), 3, 3)!.atoms.every((p) => p.y < chain().atoms[2].y)).toBe(true);
  });

  it("every size, 3 to 20, on a six and on a chain: regular, one atom fewer than its size, nothing within half a bond of what is drawn", () => {
    for (const [name, drawing, atom] of [["a six", ring(6), 1], ["a chain", chain(), 2], ["a chain's end", chain(), 1]] as const)
      for (let n = 3; n <= 20; n++) {
        const made = ringThroughAtom(drawing, atom, n)!;
        expect(made.atoms, `${n} on ${name}`).toHaveLength(n - 1);
        expect(made.bonds, `${n} on ${name}`).toHaveLength(n);
        expectRegular(cornersOf(drawing, made), L);
        expect(closesOnNothing(made, atom), `${n} on ${name}`).toBe(true);
        expect(nearest(drawing, made, atom), `${n} on ${name}`).toBeGreaterThanOrEqual(0.5);
      }
  });

  it("beside a five already there, turns aside just enough to keep half a bond from it, and is never closed on it", () => {
    const six = ring(6);
    const one = joinedModel(six, ringThroughAtom(six, 1, 5)!);
    // (straight out of the next atom, the two fives' nearest atoms would lie 0.19 of a bond apart: one on the other, as a fused ring closes)
    const two = ringThroughAtom(one, 2, 5)!;
    expect(closesOnNothing(two, 2)).toBe(true);
    expect(two.atoms).toHaveLength(4);
    expect(two.bonds).toHaveLength(5);
    expectRegular(cornersOf(one, two), L);
    expect(nearest(one, two, 2)).toBeGreaterThanOrEqual(0.5);
    // (one step less, and it would not be: 20 degrees from straight out, which is 30 up from the right)
    const middle = middleOf(cornersOf(one, two));
    const x = one.atoms.find((a) => a.id === 2)!;
    expect((Math.atan2(middle.y - x.y, middle.x - x.x) * 180) / Math.PI).toBeCloseTo(10, 6);
  });

  it("where a bond drawn crosses the room, or an atom lies in it, goes into the other room", () => {
    // (a carbon of two bonds straight across, a long bond drawn just over it: the ring goes under)
    const across: Model = {
      atoms: [[-L, 0], [0, 0], [L, 0], [-3 * L, 0.8 * L], [3 * L, 0.8 * L]].map(([x, y], i) => ({ id: i + 1, x, y, r: 0.9, el: "C" })),
      bonds: [[1, 2], [2, 3], [4, 5]].map(([a, b], i) => ({ id: 101 + i, a, b, order: 1 as const, stereo: "none" as const })),
    };
    expect(ringThroughAtom(across, 2, 6)!.atoms.every((p) => p.y < 0)).toBe(true);
    expect(ringThroughAtom({ ...across, bonds: across.bonds.slice(0, 2), atoms: across.atoms.slice(0, 3) }, 2, 6)!.atoms.every((p) => p.y > 0)).toBe(true);
    // (an atom alone where the ring would lie round it)
    const inside: Model = { ...across, atoms: [...across.atoms.slice(0, 3), { id: 9, x: 0, y: ringRadius(8, L), r: 0.9, el: "O" }], bonds: across.bonds.slice(0, 2) };
    expect(ringThroughAtom(inside, 2, 8)!.atoms.every((p) => p.y < 0)).toBe(true);
    // (an atom shut in between two long bonds, nearer each other than an eight is wide: no corner comes on them, but the ring would cross them)
    const at = (id: number, x: number, y: number) => ({ id, el: "C", x: x * L, y: y * L, r: 0.9 });
    const shut: Model = { atoms: [at(1, 0, 0), at(2, -2.3, 1.2), at(3, 2.3, 1.2), at(4, 2.3, -1.2), at(5, -2.3, -1.2)], bonds: [[2, 3], [3, 4], [4, 5], [5, 2]].map(([a, b], k) => ({ id: 10 + k, a, b, order: 1 as const })) };
    expect(ringThroughAtom(shut, 1, 8)).toBeNull();
  });

  it("from an atom alone, up and to the right, as a bond from one is drawn; none where there is no such atom, nor where there is no free place", () => {
    const alone: Model = { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "C" }], bonds: [] };
    const middle = middleOf(cornersOf(alone, ringThroughAtom(alone, 1, 6)!));
    expect(Math.abs(middle.x - L * Math.cos(Math.PI / 6))).toBeLessThan(1e-6);
    expect(Math.abs(middle.y - L / 2)).toBeLessThan(1e-6);
    expect(ringThroughAtom(alone, 2, 6)).toBeNull();
    // (atoms all round it, a third of a bond apart)
    const shut: Model = {
      atoms: [alone.atoms[0], ...Array.from({ length: 24 }, (_, k) => ({ id: 10 + k, x: L * Math.cos((k * Math.PI) / 12), y: L * Math.sin((k * Math.PI) / 12), r: 0.9, el: "C" }))],
      bonds: [],
    };
    expect(ringThroughAtom(shut, 1, 6)).toBeNull();
  });
});

describe("a ring joined to an atom, other atoms round it", () => {
  /** Cyclohexane, its atom 1 at the top, and atoms at `places` beside it, bonded to nothing. */
  const with6 = (places: readonly Pt[]): Model => {
    const six = ring(6);
    return { atoms: [...six.atoms, ...places.map((p, i) => ({ id: 50 + i, x: p.x, y: p.y, r: 0.9, el: "C" }))], bonds: six.bonds };
  };
  const top = ring(6).atoms[0];
  /** How far, in degrees, the new bond out of the top atom is turned from straight up. */
  const turned = (made: RingJoined) => (Math.atan2(made.atoms[0].x - top.x, made.atoms[0].y - top.y) * 180) / Math.PI;
  /** How near `made` comes to `p`, a corner or a side of it, in bond lengths. */
  const near = (made: RingJoined, p: Pt) =>
    Math.min(
      ...[[top, made.atoms[0]], ...made.atoms.map((a, k) => [a, made.atoms[(k + 1) % made.atoms.length]])].map(([a, b]) => {
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / dist(a, b) ** 2));
        return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }) / L;
      }),
    );

  it("stays straight out where what is there is half a bond away or more", () => {
    // (a six hung straight up: its sides at sqrt(3)/2 of a bond from the line up, one and a half to two and a half bonds over the atom)
    const beside = { x: top.x + (Math.sqrt(3) / 2 + 0.51) * L, y: top.y + 2 * L };
    expect(ringOnAtom(with6([beside]), 1, 6)).toEqual(ringOnAtom(ring(6), 1, 6));
  });

  it("is turned clear of an atom it would lie on, by the least that clears it, and closes on nothing", () => {
    for (const n of [3, 5, 6, 8, 12]) {
      for (const k of [1, 2]) {
        const at = ringOnAtom(ring(6), 1, n)!.atoms[k];
        const page = with6([at]);
        const made = ringOnAtom(page, 1, n)!;
        expect(made.atoms).toHaveLength(n);
        expect(made.bonds).toHaveLength(n + 1);
        expect(made.bonds.flatMap((b) => [b.a, b.b]).filter((e) => "id" in e)).toEqual([{ id: 1 }]);
        expectRegular(cornersOf(page, made, 1), L);
        expect(near(made, at)).toBeGreaterThanOrEqual(0.5 - 1e-9);
        // (by five degrees at a time; and turned five less, or as far the other way, it is nearer than half a bond)
        const by = Math.abs(turned(made));
        expect(Math.abs(by / 5 - Math.round(by / 5))).toBeLessThan(1e-6);
        const less = (d: number): RingJoined => {
          const t = (-d * Math.PI) / 180;
          const straight = ringOnAtom(ring(6), 1, n)!;
          return { ...straight, atoms: straight.atoms.map((p) => ({ x: top.x + (p.x - top.x) * Math.cos(t) - (p.y - top.y) * Math.sin(t), y: top.y + (p.x - top.x) * Math.sin(t) + (p.y - top.y) * Math.cos(t) })) };
        };
        const sides = [by - 5, 5 - by].map((d) => near(less(d), at));
        const inside = (made0: RingJoined) => dist(middleOf(made0.atoms), at) < ringRadius(n, L) * Math.cos(Math.PI / n);
        expect(sides.every((d, i) => d < 0.5 || inside(less(i ? 5 - by : by - 5)))).toBe(true);
      }
    }
  });

  it("is turned from an atom that would lie inside it, and from a bond that would cross its own bond, neither within half a bond of it", () => {
    const straight = ringOnAtom(ring(6), 1, 12)!;
    const middle = middleOf(straight.atoms);
    const round = ringOnAtom(with6([middle]), 1, 12)!;
    expect(dist(middleOf(round.atoms), middle)).toBeGreaterThan(ringRadius(12, L) + 0.4 * L);
    // (a bond level across the way up, 0.55 of a bond over the atom, its ends 0.51 to either side)
    const six = ring(6);
    const across: Model = {
      atoms: [...six.atoms, ...[-0.51, 0.51].map((x, i) => ({ id: 50 + i, x: top.x + x * L, y: top.y + 0.55 * L, r: 0.9, el: "C" }))],
      bonds: [...six.bonds, { id: 200, a: 50, b: 51, order: 1, stereo: "none" }],
    };
    expect(turned(ringOnAtom(six, 1, 3)!)).toBeCloseTo(0, 9);
    expect(Math.abs(turned(ringOnAtom(across, 1, 3)!))).toBeGreaterThan(45);
  });

  it("goes no nearer than 45 degrees to a bond of the atom's, straight out first", () => {
    // (a six's top atom: its bonds go down at 210 and 330 degrees)
    const { ways } = waysOut(ring(6), 1)!;
    const off = (way: number, degrees: number) => (Math.acos(Math.cos(way - (degrees * Math.PI) / 180)) * 180) / Math.PI;
    expect(off(ways[0], 90)).toBeLessThan(1e-6);
    for (const way of ways) for (const bond of [210, 330]) expect(off(way, bond)).toBeGreaterThanOrEqual(45 - 1e-6);
    expect(Math.min(...ways.map((way) => off(way, 330)))).toBeCloseTo(45, 6);
  });

  it("does not close on its own molecule bent round to it", () => {
    // (a chain of eight round a six's place and on: 1 at the open end, the ring's second atom where 7 stands)
    const alone = ringOnAtom({ atoms: [{ id: 1, x: 0, y: 0 }, { id: 2, x: -L, y: 0 }], bonds: [{ id: 9, a: 1, b: 2 }] }, 1, 6)!;
    const at = alone.atoms[1];
    const points: Pt[] = [{ x: 0, y: 0 }, { x: -L, y: 0 }, { x: -L, y: L }, { x: -L, y: 2 * L }, { x: 0, y: 2 * L }, { x: L, y: 2 * L }, at];
    const chain = { atoms: points.map((p, i) => ({ id: i + 1, ...p, el: "C" })), bonds: points.slice(1).map((_, i) => ({ id: 101 + i, a: i + 1, b: i + 2, order: 1 })) };
    const made = ringOnAtom(chain, 1, 6)!;
    expect(made.atoms).toHaveLength(6);
    expect(made.bonds.flatMap((b) => [b.a, b.b]).filter((e) => "id" in e)).toEqual([{ id: 1 }]);
    for (const p of made.atoms) for (const q of points) expect(dist(p, q)).toBeGreaterThan(0.3 * L);
  });

  it("goes where it is freest, where nothing clears it by half a bond", () => {
    // (a three's far corners come 1.93 bonds from the atom: others all round at 2.3 bonds, and at 2.4 between straight up and the left)
    const round = Array.from({ length: 36 }, (_, k) => {
      const t = (k * Math.PI) / 18;
      const far = k >= 9 && k <= 18 ? 2.4 : 2.3;
      return { id: 2 + k, x: far * L * Math.cos(t), y: far * L * Math.sin(t), el: "C" };
    });
    const made = ringOnAtom({ atoms: [{ id: 1, x: 0, y: 0, el: "C" }, ...round], bonds: [] }, 1, 3)!;
    expect(made.atoms[0].x).toBeLessThan(0);
    expect(made.atoms[0].y).toBeGreaterThan(0);
  });

  it("is not put down where it would lie on an atom whichever way it went", () => {
    // (an atom alone, others at every ten degrees round it a bond away, on each of which the new bond would end)
    const fence = Array.from({ length: 36 }, (_, k) => ({ id: 2 + k, x: L * Math.cos((k * Math.PI) / 18), y: L * Math.sin((k * Math.PI) / 18), el: "C" }));
    expect(ringOnAtom({ atoms: [{ id: 1, x: 0, y: 0, el: "C" }, ...fence], bonds: [] }, 1, 6)).toBeNull();
    // (the same, open a quarter of the way round: it goes out there)
    const open = fence.filter((p) => p.y < 0.1 || p.x > 0.1);
    const made = ringOnAtom({ atoms: [{ id: 1, x: 0, y: 0, el: "C" }, ...open], bonds: [] }, 1, 3)!;
    expect(made.atoms[0].x).toBeLessThan(0);
    expect(made.atoms[0].y).toBeGreaterThan(0);
  });
});

describe("joinRefused", () => {
  /** An atom `el` at the origin with `n` single bonds out to carbons, and a ring of three joined to it by one new bond. */
  const withBonds = (el: string, n: number, extra: { charge?: number } = {}) => {
    const atoms = [{ id: 1, x: 0, y: 0, el, ...extra }, ...Array.from({ length: n }, (_, k) => ({ id: 2 + k, x: Math.cos(k), y: Math.sin(k), el: "C" }))];
    const bonds = Array.from({ length: n }, (_, k) => ({ id: 100 + k, a: 1, b: 2 + k, order: 1 }));
    return { atoms, bonds };
  };
  const joinedTo = (id: number) => ({ atoms: [{ x: 5, y: 5 }], bonds: [{ a: { id }, b: { new: 0 } }] });

  it("refuses a carbon of four bonds, an O of two, a carbocation of three; takes a carbon of three, an N of two, a metal, an R alone", () => {
    expect(joinRefused(withBonds("C", 4), joinedTo(1))).toBe("C has no room for another bond");
    expect(joinRefused(withBonds("O", 2), joinedTo(1))).toBe("O has no room for another bond");
    expect(joinRefused(withBonds("C", 3, { charge: 1 }), joinedTo(1))).toBe("C has no room for another bond");
    expect(joinRefused(withBonds("C", 3), joinedTo(1))).toBeNull();
    expect(joinRefused(withBonds("N", 2), joinedTo(1))).toBeNull();
    expect(joinRefused(withBonds("Fe", 6), joinedTo(1))).toBeNull();
    expect(joinRefused(withBonds("R", 0), joinedTo(1))).toBeNull();
  });

  it("refuses a group's label already bonded: OMe, Ph", () => {
    expect(joinRefused(withBonds("OMe", 1), joinedTo(1))).toBe("OMe has no room for another bond");
    expect(joinRefused(withBonds("Ph", 1), joinedTo(1))).toBe("Ph has no room for another bond");
  });

  it("counts each new bond: a carbon of three bonds takes one, not two", () => {
    const two = { atoms: [{ x: 5, y: 5 }, { x: 6, y: 5 }], bonds: [{ a: { id: 1 }, b: { new: 0 } }, { a: { id: 1 }, b: { new: 1 } }] };
    expect(joinRefused(withBonds("C", 3), two)).toBe("C has no room for two more bonds");
    expect(joinRefused(withBonds("C", 2), two)).toBeNull();
  });

  it("two new bonds on one atom: taken where it carries two H, by the element and its charge; refused where it carries one or none", () => {
    const two = { atoms: [{ x: 5, y: 5 }, { x: 6, y: 5 }], bonds: [{ a: { id: 1 }, b: { new: 0 } }, { a: { id: 1 }, b: { new: 1 } }] };
    /** [element, single bonds it has, charge, the H it carries (counted by hand: valence less bonds), whether two more go on it]. */
    const cases: [string, number, number, number, boolean][] = [
      ["C", 0, 0, 4, true],
      ["C", 1, 0, 3, true],
      ["C", 2, 0, 2, true],
      ["C", 3, 0, 1, false],
      ["C", 4, 0, 0, false],
      ["Si", 2, 0, 2, true],
      ["Si", 3, 0, 1, false],
      ["N", 1, 0, 2, true],
      ["N", 2, 0, 1, false],
      ["N", 3, 0, 0, false],
      ["N", 2, 1, 2, true],
      ["N", 3, 1, 1, false],
      ["P", 1, 0, 2, true],
      ["P", 2, 0, 1, false],
      ["P", 3, 0, 0, false],
      ["P", 2, 1, 2, true],
      ["B", 2, 0, 1, false],
      ["B", 2, -1, 2, true],
      ["O", 0, 0, 2, true],
      ["O", 1, 0, 1, false],
      ["S", 2, 0, 0, false],
      ["Cl", 0, 0, 1, false],
      ["Pt", 2, 0, 0, true],
    ];
    for (const [el, bonds, charge, h, takes] of cases) {
      const drawing = withBonds(el, bonds, { charge });
      expect(hydrogenCounts(drawing.atoms, drawing.bonds.map((b) => ({ ...b, a: b.a - 1, b: b.b - 1 })))[0], `${el} ${bonds} ${charge}`).toBe(h);
      expect(joinRefused(drawing, two), `${el} ${bonds} ${charge}`).toBe(takes ? null : `${el} has no room for two more bonds`);
    }
    // (a group's label takes one bond and no more: one on its own no two)
    expect(joinRefused(withBonds("Ph", 0), two)).toBe("Ph has no room for two more bonds");
  });
});
