/**
 * Known answers for the side of a double bond's second line where Meno chooses it (lib/chem/doubleSides), each drawing laid by
 * hand on the zigzag a chemist draws (bonds 1 long, 120 degrees apart, y up), each answer the one the IUPAC 2008 recommendations
 * for structure diagrams give it (GR-1.10.1 to GR-1.10.4), with the larger group's side, and the lower side on a tie, where they
 * leave a chain's bond to the author.
 */
import { describe, expect, it } from "vitest";
import { doubleBondSides, type SideAtom, type SideBond } from "./doubleSides";

const S = Math.sqrt(3) / 2;
const C = (x: number, y: number, el = "C"): SideAtom => ({ x, y, el });
const b = (a1: number, a2: number, order = 1): SideBond => ({ a1, a2, order });

/** The side bond `k` is drawn on: +1, -1 or undefined (centred). */
const sideOf = (atoms: SideAtom[], bonds: SideBond[], k: number) => doubleBondSides(atoms, bonds).get(k);
/** Whether the second line of bond `k`, on side `sgn`, is on the side of the bond's line atom `r` is on. */
function toward(atoms: SideAtom[], bonds: SideBond[], k: number, r: number): boolean {
  const sgn = sideOf(atoms, bonds, k);
  if (sgn == null) return false;
  const [p, q] = [atoms[bonds[k].a1], atoms[bonds[k].a2]];
  const cross = (q.x - p.x) * (atoms[r].y - p.y) - (q.y - p.y) * (atoms[r].x - p.x);
  return Math.sign(cross) === sgn;
}
/** Whether bond `k`'s second line is below its line on the page (y up). */
function lower(atoms: SideAtom[], bonds: SideBond[], k: number): boolean {
  const sgn = sideOf(atoms, bonds, k);
  if (sgn == null) return false;
  const [p, q] = [atoms[bonds[k].a1], atoms[bonds[k].a2]];
  const L = Math.hypot(q.x - p.x, q.y - p.y);
  return ((q.x - p.x) / L) * sgn < 0;
}
/** A zigzag of `n` carbons from (0, 0), its second carbon up (or down). */
const zigzag = (n: number, up = true) => Array.from({ length: n }, (_, i) => C(i * S, i % 2 ? (up ? 0.5 : -0.5) : 0));

describe("a chain's double bond with one group at each end, trans (GR-1.10.3)", () => {
  it("(E)-but-2-ene: offset, on the lower side - the groups weigh the same - whichever way the zigzag starts", () => {
    for (const up of [true, false]) {
      const atoms = zigzag(4, up);
      const bonds = [b(0, 1), b(1, 2, 2), b(2, 3)];
      expect(sideOf(atoms, bonds, 1)).not.toBeUndefined();
      expect(lower(atoms, bonds, 1)).toBe(true);
      // (the bond written the other way round: the same line)
      const back = [b(0, 1), b(2, 1, 2), b(2, 3)];
      expect(lower(atoms, back, 1)).toBe(true);
    }
  });

  it("(E)-pent-2-ene: toward the ethyl, the larger group, though that is the upper side", () => {
    for (const up of [true, false]) {
      const atoms = zigzag(5, up);
      const bonds = [b(0, 1), b(1, 2, 2), b(2, 3), b(3, 4)];
      expect(toward(atoms, bonds, 1, 3)).toBe(true);
      expect(toward(atoms, bonds, 1, 0)).toBe(false);
    }
  });

  it("(E)-hex-3-ene upright: on its right, where neither side is lower", () => {
    // (C3=C4 straight up the page, an ethyl down to the left of C3 and one up to the right of C4)
    const atoms = [C(-2 * S, -1), C(-S, -0.5), C(0, 0), C(0, 1), C(S, 1.5), C(2 * S, 1)];
    for (const bonds of [
      [b(0, 1), b(1, 2), b(2, 3, 2), b(3, 4), b(4, 5)],
      [b(0, 1), b(1, 2), b(3, 2, 2), b(3, 4), b(4, 5)],
    ]) {
      // (the right of the page: toward +x)
      const right = [...atoms, C(1, 0.5)];
      expect(toward(right, bonds, 2, 6)).toBe(true);
    }
  });
});

describe("a chain's double bond with more groups on one side of it (GR-1.10.1)", () => {
  it("propene: toward the methyl", () => {
    const atoms = zigzag(3);
    const bonds = [b(0, 1), b(1, 2, 2)];
    expect(toward(atoms, bonds, 1, 0)).toBe(true);
  });

  it("2-methylbut-2-ene: toward the two methyls on one side, cis to each other", () => {
    // C1-C2(=C3-C4) with a methyl, C5, on C2
    const atoms = [...zigzag(4), C(S, 1.5)];
    const bonds = [b(0, 1), b(1, 2, 2), b(2, 3), b(1, 4)];
    expect(toward(atoms, bonds, 1, 4)).toBe(true);
    expect(toward(atoms, bonds, 1, 3)).toBe(true);
    expect(toward(atoms, bonds, 1, 0)).toBe(false);
  });

  it("(Z)-but-2-ene: toward the two methyls, cis", () => {
    const atoms = [C(0, 0.5), C(S, 0), C(S + 1, 0), C(2 * S + 1, 0.5)];
    const bonds = [b(0, 1), b(1, 2, 2), b(2, 3)];
    expect(toward(atoms, bonds, 1, 0)).toBe(true);
  });
});

describe("a chain's double bond with its groups all at one end (GR-1.10.2)", () => {
  it("acetone's C=O and isobutylene's C=CH2: centred", () => {
    for (const el of ["O", "C"]) {
      const atoms = [...zigzag(3), C(S, 1.5, el)];
      const bonds = [b(0, 1), b(1, 2), b(1, 3, 2)];
      expect(doubleBondSides(atoms, bonds).has(2)).toBe(true);
      expect(sideOf(atoms, bonds, 2)).toBeUndefined();
    }
  });

  it("acetic acid's C=O: centred", () => {
    const atoms = [...zigzag(3).map((a, i) => (i === 2 ? { ...a, el: "O" } : a)), C(S, 1.5, "O")];
    const bonds = [b(0, 1), b(1, 2), b(1, 3, 2)];
    expect(sideOf(atoms, bonds, 2)).toBeUndefined();
  });
});

describe("a chain's double bond with two groups at each end (GR-1.10.4)", () => {
  it("2,3-dimethylbut-2-ene: centred, each end's two groups alike", () => {
    const atoms = [...zigzag(4), C(S, 1.5), C(2 * S, -1)];
    const bonds = [b(0, 1), b(1, 2, 2), b(2, 3), b(1, 4), b(2, 5)];
    expect(sideOf(atoms, bonds, 1)).toBeUndefined();
  });

  it("2,3-dimethylpent-2-ene: toward the side of the ethyl, the larger side", () => {
    // C1-C2(Me)=C3(Me)-C4-C5: the ethyl C4-C5 on C3 and the methyl C6 on C2 one side, C1 and C3's methyl C7 the other
    const atoms = [...zigzag(5), C(S, 1.5), C(2 * S, -1)];
    const bonds = [b(0, 1), b(1, 2, 2), b(2, 3), b(3, 4), b(1, 5), b(2, 6)];
    expect(toward(atoms, bonds, 1, 3)).toBe(true);
    expect(toward(atoms, bonds, 1, 5)).toBe(true);
  });
});

describe("a ring's double bond", () => {
  const polygon = (n: number, r = 1 / (2 * Math.sin(Math.PI / n))) => Array.from({ length: n }, (_, i) => C(r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)));
  const centred = (atoms: SideAtom[], ring: number[]) => C(ring.reduce((s, i) => s + atoms[i].x, 0) / ring.length, ring.reduce((s, i) => s + atoms[i].y, 0) / ring.length);

  it("cyclohexene: inside the ring", () => {
    const atoms = polygon(6);
    const bonds = [b(0, 1, 2), b(1, 2), b(2, 3), b(3, 4), b(4, 5), b(5, 0)];
    const all = [...atoms, centred(atoms, [0, 1, 2, 3, 4, 5])];
    expect(toward(all, bonds, 0, 6)).toBe(true);
  });

  it("(E)-cyclooctene, its trans bond drawn so: toward the ring's centre (GR-1.10.3)", () => {
    // C1=C2 along x, C8 below C1 and C3 above C2 - trans - the ring closed round above
    const atoms = [C(0, 0), C(1, 0), C(1.5, 0.87), C(1.2, 1.82), C(0.3, 2.2), C(-0.7, 1.82), C(-1.3, 0.92), C(-0.5, -0.87)];
    const bonds = [b(0, 1, 2), b(1, 2), b(2, 3), b(3, 4), b(4, 5), b(5, 6), b(6, 7), b(7, 0)];
    const all = [...atoms, centred(atoms, [0, 1, 2, 3, 4, 5, 6, 7])];
    // (its neighbours one each side: by the ring alone)
    expect(toward(all, bonds, 0, 2)).toBe(true);
    expect(toward(all, bonds, 0, 8)).toBe(true);
  });

  it("a fusion bond of two six-membered rings: toward the ring with more other double bonds (GR-1.10.4)", () => {
    // naphthalene's skeleton, its fusion bond C4a=C8a double, C6=C7 the other ring's only other double bond, either way written
    const atoms = [C(0, 0.5), C(0, -0.5), C(-S, -1), C(-2 * S, -0.5), C(-2 * S, 0.5), C(-S, 1), C(S, -1), C(2 * S, -0.5), C(2 * S, 0.5), C(S, 1)];
    for (const right of [true, false]) {
      // (the double bond C6=C7 in the right ring, or in the left)
      const bonds = [b(0, 1, 2), b(1, 2), b(2, 3, right ? 1 : 2), b(3, 4), b(4, 5), b(5, 0), b(1, 6), b(6, 7, right ? 2 : 1), b(7, 8), b(8, 9), b(9, 0)];
      expect(toward(atoms, bonds, 0, right ? 6 : 2)).toBe(true);
    }
  });

  it("a fusion bond of a five- and a six-membered ring: toward the ring with more double bonds; on a tie, the six (GR-1.10.4)", () => {
    // a hydrindene: the six-membered ring left of the fusion bond C3a=C7a, the five right
    // (a regular pentagon on the bond from (0, -0.5) to (0, 0.5): its other corners)
    const five = [C(0.951, -0.809), C(1.539, 0), C(0.951, 0.809)];
    const atoms = [C(0, 0.5), C(0, -0.5), C(-S, -1), C(-2 * S, -0.5), C(-2 * S, 0.5), C(-S, 1), ...five];
    const ring6 = [b(0, 1, 2), b(1, 2), b(2, 3), b(3, 4), b(4, 5), b(5, 0)];
    const ring5 = (d: number) => [b(1, 6), b(6, 7, d), b(7, 8), b(8, 0)];
    // (no other double bond: the six)
    expect(toward(atoms, [...ring6, ...ring5(1)], 0, 3)).toBe(true);
    // (the five with one more: the five)
    expect(toward(atoms, [...ring6, ...ring5(2)], 0, 7)).toBe(true);
    // (the six with one more: the six)
    const ring6more = ring6.map((x, i) => (i === 2 ? b(2, 3, 2) : x));
    expect(toward(atoms, [...ring6more, ...ring5(1)], 0, 3)).toBe(true);
  });
});

describe("a carboxylate on two metals", () => {
  // two metals upright, a carboxylate to the right, its C=O above; and three more like it, laid anywhere
  const metals = [C(0, 1, "Rh"), C(0, -1, "Rh")];
  const acid = (x: number) => [C(x, 1, "O"), C(x + Math.sign(x) * 0.5, 0), C(x, -1, "O"), C(x + Math.sign(x) * 1.5, 0)];
  const bondsOf = (k: number) => [b(0, 2 + 4 * k), b(2 + 4 * k, 3 + 4 * k, 2), b(3 + 4 * k, 4 + 4 * k), b(4 + 4 * k, 1), b(3 + 4 * k, 5 + 4 * k)];
  const held = (n: number, tie: SideBond[] = [b(0, 1)]) => ({ atoms: [...metals, ...[1.2, -1.2, 2.4, -2.4].slice(0, n).flatMap(acid)], bonds: [...tie, ...Array.from({ length: n }, (_, k) => bondsOf(k)).flat()] });

  it.each([["a bond between the metals", [b(0, 1)]], ["none", []]])("one of four: the second line away from the metals, %s", (_name, tie) => {
    const { atoms, bonds } = held(4, tie);
    for (const k of [0, 1, 2, 3]) {
      const at = tie.length + 5 * k + 1;
      expect(sideOf(atoms, bonds, at)).not.toBeUndefined();
      expect(toward(atoms, bonds, at, 0)).toBe(false);
    }
  });

  it("one of three, or of two: inside the ring it makes with the metals, as any ring's", () => {
    for (const n of [2, 3]) {
      const { atoms, bonds } = held(n);
      for (let k = 0; k < n; k++) expect(toward(atoms, bonds, 5 * k + 2, 0)).toBe(true);
    }
  });

  it("a side the chemist picked is kept", () => {
    const { atoms, bonds } = held(4);
    expect(doubleBondSides(atoms, bonds.map((x, i) => (i === 2 ? { ...x, doubleMode: "right" as const } : x))).has(2)).toBe(false);
  });
});

describe("what Meno does not choose", () => {
  it("a side the chemist picked is not Meno's: not in the answer", () => {
    const atoms = zigzag(4);
    const bonds = [b(0, 1), { ...b(1, 2, 2), doubleMode: "left" as const }, b(2, 3)];
    expect(doubleBondSides(atoms, bonds).has(1)).toBe(false);
  });

  it("an allene's bonds: centred, running straight on into each other", () => {
    const atoms = [C(-S, 0.5), C(0, 0), C(1, 0), C(2, 0), C(2 + S, 0.5)];
    const bonds = [b(0, 1), b(1, 2, 2), b(2, 3, 2), b(3, 4)];
    expect(sideOf(atoms, bonds, 1)).toBeUndefined();
    expect(sideOf(atoms, bonds, 2)).toBeUndefined();
  });
});
