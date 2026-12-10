import { describe, expect, it } from "vitest";
import { regularOn, ringGraph, ringsAt, roomOutsideRings, smallRingCorners } from "./ringsByHand";

type A = { id: number; x: number; y: number };
type B = { a: number; b: number };

const deg = (t: number) => ((((t * 180) / Math.PI) % 360) + 360) % 360;
const off = (p: number, q: number) => {
  const d = Math.abs((((p - q) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

/** A regular ring of `n` bonds of length `s` round the origin, its first corner at `turn` degrees: atoms 1..n in order, anticlockwise. */
function ring(n: number, s = 1, turn = 0): { atoms: A[]; bonds: B[] } {
  const r = s / (2 * Math.sin(Math.PI / n));
  const atoms = Array.from({ length: n }, (_, k) => {
    const t = ((turn + (360 * k) / n) * Math.PI) / 180;
    return { id: k + 1, x: r * Math.cos(t), y: r * Math.sin(t) };
  });
  const bonds = atoms.map((a, k) => ({ a: a.id, b: atoms[(k + 1) % n].id }));
  return { atoms, bonds };
}

/** The apex of the equilateral triangle on the bond a-x, on the side away from the origin (the ring's centre). */
function apexOut(a: A, x: A) {
  const m = { x: (a.x + x.x) / 2, y: (a.y + x.y) / 2 };
  const s = Math.hypot(x.x - a.x, x.y - a.y);
  const out = Math.hypot(m.x, m.y);
  return { x: m.x + ((m.x / out) * s * Math.sqrt(3)) / 2, y: m.y + ((m.y / out) * s * Math.sqrt(3)) / 2 };
}

const near = (p: { x: number; y: number }, q: { x: number; y: number }, within = 1e-6) => Math.hypot(p.x - q.x, p.y - q.y) < within;

describe("the regular ring on a bond", () => {
  it("puts the square and the triangle on the side asked", () => {
    const sq = regularOn({ x: 0, y: 0 }, { x: 1, y: 0 }, 4, 1);
    expect(sq.map((p) => [+p.x.toFixed(9), +p.y.toFixed(9)])).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    const tri = regularOn({ x: 0, y: 0 }, { x: 1, y: 0 }, 3, -1);
    expect(tri[2].x).toBeCloseTo(0.5, 9);
    expect(tri[2].y).toBeCloseTo(-Math.sqrt(3) / 2, 9);
  });
});

describe("the rings through an atom", () => {
  it("are its rings in order round them, the smallest through each of its bonds; and none for a chain", () => {
    const { atoms, bonds } = ring(8);
    const apex = apexOut(atoms[0], atoms[1]);
    const g = ringGraph([...atoms, { id: 99, ...apex }], [...bonds, { a: 1, b: 99 }, { a: 2, b: 99 }]);
    // (atom 1: the three-ring, and the eight-ring - not the nine-ring round both)
    const sizes = ringsAt(g, 1).map((r) => r.ids.length).sort((p, q) => p - q);
    expect(sizes).toEqual([3, 8]);
    const eight = ringsAt(g, 1).find((r) => r.ids.length === 8)!;
    // (in order round it: each next atom bonded to the one before)
    eight.ids.forEach((id, k) => expect(g.bonded(id)).toContain(eight.ids[(k + 1) % 8]));
    expect(ringsAt(g, 5).map((r) => r.ids.length)).toEqual([8]);
    const chain = ringGraph(
      [
        { id: 1, x: 0, y: 0 },
        { id: 2, x: 1, y: 0 },
        { id: 3, x: 2, y: 0 },
      ],
      [
        { a: 1, b: 2 },
        { a: 2, b: 3 },
      ],
    );
    expect(ringsAt(chain, 2)).toEqual([]);
  });

  it("are read in the atom's ring system alone: a ring on a long chain is found; a sheet of more than 120 fused atoms is taken as none", () => {
    const { atoms, bonds } = ring(6);
    const tail = Array.from({ length: 1000 }, (_, k) => ({ id: 100 + k, x: 3 + k, y: 0 }));
    const tailBonds = tail.map((a, k) => ({ a: k ? a.id - 1 : 1, b: a.id }));
    const g = ringGraph([...atoms, ...tail], [...bonds, ...tailBonds]);
    expect(ringsAt(g, 1).map((r) => r.ids.length)).toEqual([6]);
    expect(ringsAt(g, 600)).toEqual([]);
    // (a brick lattice of fused six-rings, 11 rows of 12 atoms: 132 atoms in one ring system)
    const sheet: { id: number; x: number; y: number }[] = [];
    const sheetBonds: { a: number; b: number }[] = [];
    for (let r = 0; r < 11; r++) for (let c = 0; c < 12; c++) sheet.push({ id: r * 12 + c, x: c, y: r });
    for (let r = 0; r < 11; r++) for (let c = 0; c < 11; c++) sheetBonds.push({ a: r * 12 + c, b: r * 12 + c + 1 });
    for (let r = 0; r < 10; r++) for (let c = r % 2; c < 12; c += 2) sheetBonds.push({ a: r * 12 + c, b: (r + 1) * 12 + c });
    expect(ringsAt(ringGraph(sheet, sheetBonds), 66)).toEqual([]);
    // (the same lattice cut to 5 rows, 60 atoms: its rings are read - the three six-rings at an atom of three bonds inside it)
    const small = sheet.filter((a) => a.id < 60);
    const smallBonds = sheetBonds.filter((b) => b.a < 60 && b.b < 60);
    expect(ringsAt(ringGraph(small, smallBonds), 30).map((r) => r.ids.length)).toEqual([6, 6, 6]);
  });
});

describe("a small ring fused on a ring's bond, by hand", () => {
  for (const n of [6, 7, 8]) {
    for (const turn of [0, 17, 101]) {
      it(`offers the outside apex of the equilateral triangle on each ring bond of a ${n}-ring turned ${turn} degrees`, () => {
        const { atoms, bonds } = ring(n, 1.8, turn);
        const g = ringGraph(atoms, bonds);
        const corners = smallRingCorners(g, 1);
        // (atom 1's two ring bonds: to atom 2 and to atom n)
        for (const x of [atoms[1], atoms[n - 1]]) {
          const apex = apexOut(atoms[0], x);
          expect(corners.some((c) => near(c, apex) && c.atomId == null)).toBe(true);
        }
        // (and nothing inside the ring)
        const r = 1.8 / (2 * Math.sin(Math.PI / n));
        for (const c of corners) expect(Math.hypot(c.x, c.y)).toBeGreaterThan(r);
      });
    }
  }

  it("closes the triangle from its apex onto the ring's other atom, exactly", () => {
    const { atoms, bonds } = ring(8, 1.8, 13);
    const apex = apexOut(atoms[0], atoms[1]);
    const g = ringGraph([...atoms, { id: 99, ...apex }], [...bonds, { a: 1, b: 99 }]);
    const corners = smallRingCorners(g, 99);
    const back = corners.find((c) => c.atomId === 2);
    expect(back).toBeDefined();
    expect(near(back!, atoms[1])).toBe(true);
  });

  it("goes round a square, outside, corner by corner, and closes it", () => {
    const { atoms, bonds } = ring(7, 1, 31);
    const [a, x] = [atoms[0], atoms[1]];
    const m = { x: (a.x + x.x) / 2, y: (a.y + x.y) / 2 };
    const out = { x: m.x / Math.hypot(m.x, m.y), y: m.y / Math.hypot(m.x, m.y) };
    const p = { id: 50, x: a.x + out.x, y: a.y + out.y };
    const q = { id: 51, x: x.x + out.x, y: x.y + out.y };
    expect(smallRingCorners(ringGraph(atoms, bonds), 1).some((c) => near(c, p))).toBe(true);
    const g1 = ringGraph([...atoms, p], [...bonds, { a: 1, b: 50 }]);
    expect(smallRingCorners(g1, 50).some((c) => near(c, q) && c.atomId == null)).toBe(true);
    const g2 = ringGraph([...atoms, p, q], [...bonds, { a: 1, b: 50 }, { a: 50, b: 51 }]);
    expect(smallRingCorners(g2, 51).some((c) => c.atomId === 2)).toBe(true);
  });

  it("offers nothing more on a bond a small ring is fused on already", () => {
    const { atoms, bonds } = ring(8);
    const apex = apexOut(atoms[0], atoms[1]);
    const g = ringGraph(
      [...atoms, { id: 99, ...apex }],
      [...bonds, { a: 1, b: 99 }, { a: 2, b: 99 }],
    );
    const corners = smallRingCorners(g, 1);
    // (the bond 1-2 is the two rings' now: nothing on it; on the bond 1-8, the triangle's apex still)
    const other = apexOut(atoms[0], atoms[7]);
    expect(corners.some((c) => near(c, other))).toBe(true);
    const square12 = regularOn(atoms[0], atoms[1], 4, -1);
    expect(corners.some((c) => near(c, square12[3]) || near(c, square12[2]))).toBe(false);
  });

  it("offers no corner that crowds an atom standing near it", () => {
    const { atoms, bonds } = ring(6);
    const apex = apexOut(atoms[0], atoms[1]);
    // (a group on atom 1, ten degrees off the apex's way)
    const t = Math.atan2(apex.y - atoms[0].y, apex.x - atoms[0].x) + (10 * Math.PI) / 180;
    const group = { id: 60, x: atoms[0].x + Math.cos(t), y: atoms[0].y + Math.sin(t) };
    const g = ringGraph([...atoms, group], [...bonds, { a: 1, b: 60 }]);
    expect(smallRingCorners(g, 1).some((c) => near(c, apex))).toBe(false);
  });

  it("offers nothing out of an atom in no ring", () => {
    const g = ringGraph(
      [
        { id: 1, x: 0, y: 0 },
        { id: 2, x: 1, y: 0 },
      ],
      [{ a: 1, b: 2 }],
    );
    expect(smallRingCorners(g, 1)).toEqual([]);
  });
});

describe("a bond where there is room, out of an atom of a ring", () => {
  it("goes out along the ring's own bisector at a bare ring atom", () => {
    for (const n of [5, 6, 7, 8]) {
      const { atoms, bonds } = ring(n, 1, 23);
      const t = roomOutsideRings(ringGraph(atoms, bonds), 1)!;
      expect(off(deg(t), 23)).toBeLessThan(1e-6);
    }
  });

  it("at the atoms of a three-ring fused on an eight-ring, takes the bisector of the room outside both", () => {
    const { atoms, bonds } = ring(8, 1, 0);
    const apex = apexOut(atoms[0], atoms[1]);
    const all = [...atoms, { id: 99, ...apex }];
    const bs = [...bonds, { a: 1, b: 99 }, { a: 2, b: 99 }];
    const g = ringGraph(all, bs);
    const at = (id: number) => all.find((a) => a.id === id)!;
    const dir = (p: A, q: A) => deg(Math.atan2(q.y - p.y, q.x - p.x));
    // at atom 1: the room from its bond to atom 8 round to its bond to the apex, the way that holds neither ring
    const to8 = dir(at(1), at(8));
    const toApex = dir(at(1), at(99));
    const room = (((toApex - to8) % 360) + 360) % 360;
    expect(room).toBeCloseTo(165, 6);
    expect(off(deg(roomOutsideRings(g, 1)!), to8 + room / 2)).toBeLessThan(1e-6);
    // at the apex: straight out from the fused bond
    const m = { x: (at(1).x + at(2).x) / 2, y: (at(1).y + at(2).y) / 2 };
    expect(off(deg(roomOutsideRings(g, 99)!), deg(Math.atan2(apex.y - m.y, apex.x - m.x)))).toBeLessThan(1e-6);
  });

  it("never goes into the ring at a wide corner of a ring drawn on the grid, with a three-ring on it", () => {
    // (an eight-ring led round on the 30-degree grid, its corners 150 and 120 degrees by turns: atom 1's bonds at 0 and 150, the
    //  three-ring's below at -60)
    const atoms: A[] = [{ id: 1, x: 0, y: 0 }];
    for (const [k, heading] of [0, 60, 90, 150, 180, 240, 270].entries()) {
      const p = atoms[k];
      atoms.push({ id: k + 2, x: p.x + Math.cos((heading * Math.PI) / 180), y: p.y + Math.sin((heading * Math.PI) / 180) });
    }
    // (it closes: the eighth atom is a bond from the first)
    expect(Math.hypot(atoms[7].x - 0, atoms[7].y - 0)).toBeCloseTo(1, 9);
    atoms.push({ id: 9, x: 0.5, y: -Math.sqrt(3) / 2 });
    const bonds = [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((id, k, all) => ({ a: id, b: all[(k + 1) % 8] })),
      { a: 1, b: 9 },
      { a: 2, b: 9 },
    ];
    const g = ringGraph(atoms, bonds);
    // the room outside at atom 1: from 150 round to 300 degrees, its bisector 225; at atom 2 (the 120-degree corner), -120 round to 60
    expect(off(deg(roomOutsideRings(g, 1)!), 225)).toBeLessThan(1e-6);
    expect(off(deg(roomOutsideRings(g, 2)!), 330)).toBeLessThan(1e-6);
  });

  it("is none for an atom in no ring; at the atom two rings share, it is the one room outside both", () => {
    const chain = ringGraph(
      [
        { id: 1, x: 0, y: 0 },
        { id: 2, x: 1, y: 0 },
        { id: 3, x: 1.5, y: 0.8 },
      ],
      [
        { a: 1, b: 2 },
        { a: 2, b: 3 },
      ],
    );
    expect(roomOutsideRings(chain, 2)).toBeNull();
    // (the atom two hexagons share, on the bond they share: naphthalene's)
    const s3 = Math.sqrt(3);
    const fused = ringGraph(
      [
        { id: 1, x: 0, y: 0.5 },
        { id: 2, x: 0, y: -0.5 },
        { id: 3, x: s3 / 2, y: -1 },
        { id: 4, x: s3, y: -0.5 },
        { id: 5, x: s3, y: 0.5 },
        { id: 6, x: s3 / 2, y: 1 },
        { id: 7, x: -s3 / 2, y: -1 },
        { id: 8, x: -s3, y: -0.5 },
        { id: 9, x: -s3, y: 0.5 },
        { id: 10, x: -s3 / 2, y: 1 },
      ],
      [
        { a: 1, b: 2 },
        { a: 2, b: 3 },
        { a: 3, b: 4 },
        { a: 4, b: 5 },
        { a: 5, b: 6 },
        { a: 6, b: 1 },
        { a: 2, b: 7 },
        { a: 7, b: 8 },
        { a: 8, b: 9 },
        { a: 9, b: 10 },
        { a: 10, b: 1 },
      ],
    );
    // (atom 1: its three bonds; two rooms are the rings', the third - up, outside both - is the room)
    expect(off(deg(roomOutsideRings(fused, 1)!), 90)).toBeLessThan(1e-6);
  });

  it("puts a second group on a ring atom outside the ring, beside the first", () => {
    const { atoms, bonds } = ring(6, 1, 0);
    // (atom 1 at 0 degrees from the centre; a group on it straight out)
    const g = ringGraph([...atoms, { id: 20, x: atoms[0].x + 1, y: atoms[0].y }], [...bonds, { a: 1, b: 20 }]);
    const t = deg(roomOutsideRings(g, 1, { x: atoms[0].x + 1, y: atoms[0].y + 1 })!);
    // (the rooms outside are from the ring bond at 120 to the group at 0, and from the group to the ring bond at 240: the pointer's above)
    expect(off(t, 60)).toBeLessThan(1e-6);
  });
});
