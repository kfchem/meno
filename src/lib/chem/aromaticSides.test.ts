import { describe, expect, it } from "vitest";
import { aromaticRingSides, ringSides } from "./aromaticSides";
import { ELEMENTS } from "./elements";
import { piElectrons } from "./perception/aromatic";

type B = { a1: number; a2: number; order: number };
const bond = (a1: number, a2: number, order = 1): B => ({ a1, a2, order });
/** The ring a bond's second line goes into, as a sorted list of atoms. */
const into = (m: Map<number, number[]>, e: number) => [...(m.get(e) ?? [])].sort((a, b) => a - b);

describe("aromaticRingSides", () => {
  it("puts benzene's double bonds inside it", () => {
    const bonds = [bond(0, 1, 2), bond(1, 2), bond(2, 3, 2), bond(3, 4), bond(4, 5, 2), bond(5, 0)];
    const m = aromaticRingSides(6, bonds, Array(6).fill("C"));
    expect(into(m, 0)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(m.size).toBe(3);
  });

  it("shows as many aromatic rings as it can: phenanthrene's two outer rings", () => {
    // rings A (0-5), B (4,6,7,8,9,5) and C (6,10,11,12,13,7), every one of
    // them alternating: A/B share 4=5, B/C share 6=7
    const bonds = [
      bond(0, 1, 2), bond(1, 2), bond(2, 3, 2), bond(3, 4), bond(4, 5, 2), bond(5, 0), // A
      bond(4, 6), bond(6, 7, 2), bond(7, 8), bond(8, 9, 2), bond(9, 5), // B's own
      bond(6, 10), bond(10, 11, 2), bond(11, 12), bond(12, 13, 2), bond(13, 7), // C's own
    ];
    const m = aromaticRingSides(14, bonds, Array(14).fill("C"));
    expect(into(m, 4)).toEqual([0, 1, 2, 3, 4, 5]); // 4=5 into A
    expect(into(m, 7)).toEqual([6, 7, 10, 11, 12, 13]); // 6=7 into C
    expect(into(m, 9)).toEqual([4, 5, 6, 7, 8, 9]); // 8=9 is B's alone
  });

  it("between rings shown as often, takes the larger: indole's shared bond into the benzene", () => {
    // benzene 0-5 sharing 0=5 with the pyrrole 0,5,6,7,8 - N at 8, and 6=7
    const bonds = [
      bond(0, 1), bond(1, 2, 2), bond(2, 3), bond(3, 4, 2), bond(4, 5), bond(5, 0, 2), // benzene
      bond(5, 6), bond(6, 7, 2), bond(7, 8), bond(8, 0), // pyrrole
    ];
    const els = ["C", "C", "C", "C", "C", "C", "C", "C", "N"];
    const m = aromaticRingSides(9, bonds, els);
    expect(into(m, 5)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("keeps a shared double bond in the ring that is aromatic, beside one that is not", () => {
    // naphthalene with one ring made non-aromatic: 1,2-dihydro
    const bonds = [
      bond(0, 1, 2), bond(1, 2), bond(2, 3, 2), bond(3, 4), bond(4, 5, 2), bond(5, 0), // aromatic
      bond(4, 6), bond(6, 7, 2), bond(7, 8), bond(8, 9), bond(9, 5), // 8-9 single: not
    ];
    const m = aromaticRingSides(10, bonds, Array(10).fill("C"));
    expect(into(m, 4)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(m.has(7)).toBe(false); // 6=7 is in no aromatic ring
  });

  it("does not count a ring with a double bond out of it, or a cyclopentadiene", () => {
    // p-benzoquinone: two C=C in the ring, two C=O out of it
    const quinone = [
      bond(0, 1), bond(1, 2, 2), bond(2, 3), bond(3, 4), bond(4, 5, 2), bond(5, 0),
      bond(0, 6, 2), bond(3, 7, 2),
    ];
    expect(aromaticRingSides(8, quinone, [..."CCCCCCOO"]).size).toBe(0);
    const cp = [bond(0, 1, 2), bond(1, 2), bond(2, 3, 2), bond(3, 4), bond(4, 0)];
    expect(aromaticRingSides(5, cp, Array(5).fill("C")).size).toBe(0);
  });

  it("shows a five-ring as aromatic exactly where Meno's aromatic rule gives its fifth atom a lone pair: an arsole, a tellurophene too", () => {
    // the ring 0-4, 0=1 and 2=3, the atom left over at 4
    const ring = [bond(0, 1, 2), bond(1, 2), bond(2, 3, 2), bond(3, 4), bond(4, 0)];
    const pair = (el: string) =>
      piElectrons({ el, charge: 0, inSystem: false, outTo: null, triple: false, degree: 2 }) === 2;
    const shown = ELEMENTS.map((e) => e.symbol).filter(
      (el) => aromaticRingSides(5, ring, ["C", "C", "C", "C", el]).size === 2,
    );
    expect(shown).toEqual(ELEMENTS.map((e) => e.symbol).filter(pair));
    expect([...shown].sort()).toEqual(["As", "N", "O", "P", "S", "Se", "Te"]);
  });

  it("puts a double bond shared by a tellurophene and a cyclopentadiene into the tellurophene, however the atoms are numbered", () => {
    // two five-rings fused at 3=4: 0,1,2,3,4 (1=2) and 3,4,5,6,7 (5=6); one
    // atom left over in each, at 0 and at 7 - the Te at one, a CH2 at the other
    const bonds = [
      bond(0, 1), bond(1, 2, 2), bond(2, 3), bond(3, 4, 2), bond(4, 0),
      bond(4, 5), bond(5, 6, 2), bond(6, 7), bond(7, 3),
    ];
    const teAt0 = ringSides(8, bonds, ["Te", "C", "C", "C", "C", "C", "C", "C"]);
    expect(into(teAt0, 3)).toEqual([0, 1, 2, 3, 4]);
    const teAt7 = ringSides(8, bonds, ["C", "C", "C", "C", "C", "C", "C", "Te"]);
    expect(into(teAt7, 3)).toEqual([3, 4, 5, 6, 7]);
  });
});

describe("ringSides", () => {
  it("puts any ring's double bond inside its ring - one two rings share, the ring with more other double bonds, else a six-membered one (IUPAC 2008, GR-1.10.4)", () => {
    // cyclohexene 0-5 with its double bond 0=1, fused to a cyclobutane on
    // 1-2: the double bond is in the six-membered ring only
    const bonds = [
      bond(0, 1, 2), bond(1, 2), bond(2, 3), bond(3, 4), bond(4, 5), bond(5, 0),
      bond(2, 6), bond(6, 7), bond(7, 1),
    ];
    const m = ringSides(8, bonds, Array(8).fill("C"));
    expect(into(m, 0)).toEqual([0, 1, 2, 3, 4, 5]);
    // a double bond shared by a four- and a six-membered ring, neither with
    // another double bond: the six
    const shared = [
      bond(0, 1), bond(1, 2), bond(2, 3), bond(3, 4), bond(4, 5), bond(5, 0, 2),
      bond(5, 6), bond(6, 7), bond(7, 0),
    ];
    expect(into(ringSides(8, shared, Array(8).fill("C")), 5)).toEqual([0, 1, 2, 3, 4, 5]);
    // the four with another double bond of its own: the four
    const four = shared.map((b) => (b.a1 === 6 && b.a2 === 7 ? bond(6, 7, 2) : b));
    expect(into(ringSides(8, four, Array(8).fill("C")), 5)).toEqual([0, 5, 6, 7]);
    // the six with one more: the six again
    const six = four.map((b) => (b.a1 === 2 && b.a2 === 3 ? bond(2, 3, 2) : b));
    expect(into(ringSides(8, six, Array(8).fill("C")), 5)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("counts a fused benzene's bond as a double bond, whichever form it is written in: an indole's C2=C3 shared with a saturated six-ring goes into the five", () => {
    // (indole: N1 0, C2 1, C3 2, C3a 3, C4-C7 4-7, C7a 8; C2 and C3 also in a saturated six-ring 1, 12, 11, 10, 9, 2 - a
    //  tetrahydro-beta-carboline's)
    const ring6 = [bond(1, 12), bond(12, 11), bond(11, 10), bond(10, 9), bond(9, 2)];
    const indole = (c3aC7a: number, c3aC4: number) => [
      bond(0, 1), bond(1, 2, 2), bond(2, 3), bond(3, 8, c3aC7a), bond(8, 0),
      bond(3, 4, c3aC4), bond(4, 5, c3aC7a), bond(5, 6, c3aC4), bond(6, 7, c3aC7a), bond(7, 8, c3aC4),
      ...ring6,
    ];
    const els = ["N", ...Array(12).fill("C")];
    // (the C3a=C7a form: the five aromatic as drawn)
    expect(into(ringSides(13, indole(2, 1), els), 1)).toEqual([0, 1, 2, 3, 8]);
    // (the other form: the five's C3a-C7a single, a bond of the benzene - counted as a double bond all the same)
    expect(into(ringSides(13, indole(1, 2), els), 1)).toEqual([0, 1, 2, 3, 8]);
  });

  it("leaves a bond a large ring shares with a small one in the small one, however many double bonds the large has - a porphyrin's C=N in its pyrrole", () => {
    // (a five-ring N0, C1=C2, C3, C4 with N0=C4, fused at N0=C4 to a ten-ring 0, 4, 5 ... 12 with three more double bonds)
    const bonds = [
      bond(0, 1), bond(1, 2, 2), bond(2, 3), bond(3, 4), bond(4, 0, 2),
      bond(4, 5), bond(5, 6, 2), bond(6, 7), bond(7, 8, 2), bond(8, 9), bond(9, 10, 2), bond(10, 11), bond(11, 12), bond(12, 0),
    ];
    expect(into(ringSides(13, bonds, ["N", ...Array(12).fill("C")]), 4)).toEqual([0, 1, 2, 3, 4]);
  });

  it("leaves a double bond out of a ring alone", () => {
    const bonds = [bond(0, 1), bond(1, 2), bond(2, 0), bond(0, 3, 2)];
    expect(ringSides(4, bonds, [..."CCCO"]).has(3)).toBe(false);
  });

  it("counts a five-ring's left-over atom by Meno's aromatic rule, its charge too: an N with a + charge gives no lone pair, a C- gives one", () => {
    // (a five-ring - its left-over atom 0, C1=C2, C3=C4 - fused at C3=C4 to a six-ring C3, C4, C5, C6, C7, C8 with one more
    //  double bond, C5=C6: as aromatic, the shared double bond goes into the five-ring; not aromatic, the rings with as many
    //  other double bonds, into the six-ring)
    const bonds = [bond(0, 1), bond(1, 2, 2), bond(2, 3), bond(3, 4, 2), bond(4, 0), bond(4, 5), bond(5, 6, 2), bond(6, 7), bond(7, 8), bond(8, 3)];
    const five = [0, 1, 2, 3, 4];
    const six = [3, 4, 5, 6, 7, 8];
    const at = (el: string, charge: number) => into(ringSides(9, bonds, [el, ...Array(8).fill("C")], [charge, ...Array(8).fill(0)]), 3);
    expect(at("N", 0)).toEqual(five);
    expect(at("N", 1)).toEqual(six);
    expect(at("O", 1)).toEqual(six);
    expect(at("C", -1)).toEqual(five);
    expect(at("C", 0)).toEqual(six);
  });
});
