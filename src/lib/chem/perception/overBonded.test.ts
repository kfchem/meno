import { describe, expect, it } from "vitest";
import { overBonded } from "./overBonded";
import { mostRead, type CountedAtom, type CountedBond } from "./hydrogens";

/** A graph from atoms written "el", "el+", "el-", "el2+", "el." (a doublet), "elH3" (its hydrogens stated), and bonds [a, b, order, kind?]. */
function graph(atoms: string[], bonds: [number, number, number, ("dative" | "coordination")?][]): [CountedAtom[], CountedBond[]] {
  const as = atoms.map((t): CountedAtom => {
    const m = /^([A-Z][a-z]?)(?:H(\d))?(\d?)([+-]?)(\.?)$/.exec(t)!;
    const charge = m[4] ? (m[4] === "+" ? 1 : -1) * Number(m[3] || 1) : 0;
    return { el: m[1], ...(m[2] ? { hs: Number(m[2]) } : {}), ...(charge ? { charge } : {}), ...(m[5] ? { radical: "doublet" as const } : {}) };
  });
  return [as, bonds.map(([a, b, order, kind]) => ({ a, b, order, ...(kind ? { [kind]: true } : {}) }))];
}
/** A centre (atom 0) with each of `around` bonded to it by its order. */
const star = (centre: string, around: [string, number, string?][]) =>
  graph([centre, ...around.map(([el]) => el)], around.map(([, order, kind], k) => [0, k + 1, order, kind as "dative" | undefined]));
const marked = (g: [CountedAtom[], CountedBond[]]) => [...overBonded(...g).keys()];

describe("overBonded: too many bonds, the one rule", () => {
  it("marks an atom past the most its element takes at its charge, with its valence and that most", () => {
    // (a carbon of five bonds; an O of three, uncharged; an N of four, uncharged: their most 4, 2 and 3)
    expect(overBonded(...star("C", [["C", 1], ["C", 1], ["C", 1], ["C", 2]]))).toEqual(new Map([[0, { valence: 5, most: 4 }]]));
    expect(marked(star("O", [["C", 1], ["C", 1], ["C", 1]]))).toEqual([0]);
    expect(marked(star("N", [["C", 1], ["C", 1], ["C", 1], ["C", 1]]))).toEqual([0]);
    // (charged, the same atoms are as they should be: an oxonium's O+ takes three, an ammonium's N+ four)
    expect(marked(star("O+", [["C", 1], ["C", 1], ["C", 1]]))).toEqual([]);
    expect(marked(star("N+", [["C", 1], ["C", 1], ["C", 1], ["C", 1]]))).toEqual([]);
    // (stated hydrogens count: a CH3 drawn with a fifth bond)
    expect(marked(star("CH3", [["C", 1], ["C", 1]]))).toEqual([0]);
  });

  it("leaves the higher valences of P, S and the halogens to what they are drawn with", () => {
    // (a sulfone's S of six, a phosphine oxide's P of five, a phosphate's; an uncharged S of three bonds and a P of four are not past the
    //  most - whether a charge was meant is no question of too many bonds)
    expect(marked(star("S", [["C", 1], ["C", 1], ["O", 2], ["O", 2]]))).toEqual([]);
    expect(marked(star("P", [["C", 1], ["C", 1], ["C", 1], ["O", 2]]))).toEqual([]);
    expect(marked(star("S", [["C", 1], ["C", 1], ["C", 1]]))).toEqual([]);
    expect(marked(star("P", [["C", 1], ["C", 1], ["C", 1], ["C", 1]]))).toEqual([]);
    // (charged, one fewer for a positive charge, one more for a negative one: a phosphonium's P+ of four and Me3S=O+'s S+ of five are right,
    //  PF6-'s P- of six; a P+ of five, of six - an oxide's =O and a charge both drawn - and an S+ of six are not)
    expect(marked(star("P+", [["C", 1], ["C", 1], ["C", 1], ["C", 1]]))).toEqual([]);
    expect(marked(star("S+", [["C", 1], ["C", 1], ["C", 1], ["O", 2]]))).toEqual([]);
    expect(marked(star("P-", Array.from({ length: 6 }, (): [string, number] => ["F", 1])))).toEqual([]);
    expect(overBonded(...star("P+", [["C", 1], ["C", 1], ["C", 1], ["O", 2]]))).toEqual(new Map([[0, { valence: 5, most: 4 }]]));
    expect(marked(star("P+", [["C", 1], ["C", 1], ["C", 1], ["O", 2], ["O-", 1]]))).toEqual([0]);
    expect(marked(star("S+", [["C", 1], ["C", 1], ["O", 2], ["O", 2]]))).toEqual([0]);
    // (a perchlorate's Cl of seven to O; a diaryliodonium's I+ of two to C; PhI(OAc)2's I of three; PhICl2's)
    expect(marked(star("Cl", [["O", 2], ["O", 2], ["O", 2], ["O-", 1]]))).toEqual([]);
    expect(marked(star("I+", [["C", 1], ["C", 1]]))).toEqual([]);
    expect(marked(star("I", [["C", 1], ["O", 1], ["O", 1]]))).toEqual([]);
    expect(marked(star("I", [["C", 1], ["Cl", 1], ["Cl", 1]]))).toEqual([]);
    // (but a Cl of two bonds to carbons, uncharged - a chloronium's needs its charge - and an I of three to N are marked: a halogen's
    //  higher valences are only to what is more electronegative, an iodine's to C and the halogens too)
    expect(overBonded(...star("Cl", [["C", 1], ["C", 1]]))).toEqual(new Map([[0, { valence: 2, most: 1 }]]));
    expect(marked(star("I", [["N", 1], ["N", 1], ["N", 1]]))).toEqual([0]);
    expect(marked(star("Br", [["C", 1], ["N", 1]]))).toEqual([0]);
  });

  it("marks a hydrogen of two bonds, or one charged, and a charge no atom carries", () => {
    expect(marked(star("H", [["C", 1], ["C", 1]]))).toEqual([0]);
    expect(marked(star("H+", [["Br", 1]]))).toEqual([0]);
    expect(marked(graph(["C5-"], []))).toEqual([0]);
    // (a radical takes one of its element's bonds: a Cl. of one bond, a CH3. of four)
    expect(marked(star("Cl.", [["C", 1]]))).toEqual([0]);
    expect(marked(star("C.", [["C", 1], ["C", 1], ["C", 1], ["C", 1]]))).toEqual([0]);
  });

  it("marks no atom of a halide bridging two metals, nor a metal, nor a donor on a metal: Al2Cl6, (MgCl2)2, [Pd(allyl)Cl]2", () => {
    // (a chloride bridging two Al lends a pair to the second; so too between two Mg, two Pd: two bonds each, neither marked)
    const al2cl6 = graph(["Al", "Al", "Cl", "Cl", "Cl", "Cl", "Cl", "Cl"], [[0, 2, 1], [0, 3, 1], [1, 2, 1], [1, 3, 1], [0, 4, 1], [0, 5, 1], [1, 6, 1], [1, 7, 1]]);
    expect(marked(al2cl6)).toEqual([]);
    const mg = graph(["Mg", "Mg", "Cl", "Cl", "Cl", "Cl"], [[0, 2, 1], [0, 3, 1], [1, 2, 1], [1, 3, 1], [0, 4, 1], [1, 5, 1]]);
    expect(marked(mg)).toEqual([]);
    const pd = graph(["Pd", "Pd", "Cl", "Cl", "C", "C", "C"], [[0, 2, 1], [0, 3, 1], [1, 2, 1], [1, 3, 1], [0, 4, 1], [4, 5, 2], [5, 6, 1], [0, 6, 1]]);
    expect(marked(pd)).toEqual([]);
    // (a pyridine's N on a Zn, an ether's O on a Mg, a carbonyl's O on a Li: drawn with a plain line, not marked)
    expect(marked(star("N", [["C", 1], ["C", 2], ["Zn", 1]]))).toEqual([]);
    expect(marked(star("O", [["C", 1], ["C", 1], ["Mg", 1]]))).toEqual([]);
    expect(marked(star("O", [["C", 2], ["Li", 1]]))).toEqual([]);
  });

  it("marks an uncharged N of four bonds, one of them to tin: tin's bonds are counted as drawn", () => {
    expect(marked(star("N", [["C", 1], ["C", 1], ["C", 1], ["Sn", 1]]))).toEqual([0]);
    expect(marked(star("F", [["C", 1], ["Sn", 1]]))).toEqual([0]);
  });

  it("marks no atom of an adduct drawn with a plain line, nor of one drawn with an arrow: Me3N-BH3, Me3N->BH3, Et2O-BF3", () => {
    // (the donor's pair is the bond: neither the N of four bonds nor the B of four is past what it takes)
    const plainLine = graph(["N", "C", "C", "C", "BH3"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]);
    expect(marked(plainLine)).toEqual([]);
    const arrow = graph(["N", "C", "C", "C", "BH3"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1, "dative"]]);
    expect(marked(arrow)).toEqual([]);
    const etherate = graph(["O", "C", "C", "B", "F", "F", "F"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [3, 4, 1], [3, 5, 1], [3, 6, 1]]);
    expect(marked(etherate)).toEqual([]);
    // (the same with the B's bonds to F written first: the O, past its own most, is the one that lends)
    expect(marked(graph(["O", "C", "C", "B", "F", "F", "F"], [[3, 4, 1], [3, 5, 1], [3, 6, 1], [0, 1, 1], [0, 2, 1], [0, 3, 1]]))).toEqual([]);
    // (an amine-gallane: Ga takes a pair as a metal does)
    expect(marked(graph(["N", "C", "C", "C", "GaH3"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]))).toEqual([]);
    // (but a B of four carbons, uncharged - a borate's charge not drawn - and a B of five are marked: no pair is lent there)
    expect(marked(star("B", [["C", 1], ["C", 1], ["C", 1], ["C", 1]]))).toEqual([0]);
    expect(marked(graph(["B", "N", "C", "C", "C", "C"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1]]))).toEqual([0]);
  });

  it("marks no atom that only its bond to a borane takes past its most, the pair its own: a sulfone's S, a phosphinic acid's P", () => {
    // (dimethyl sulfone on BH3: the S's six bonds and the borane's)
    const sulfone = graph(["S", "C", "C", "O", "O", "BH3"], [[0, 1, 1], [0, 2, 1], [0, 3, 2], [0, 4, 2], [0, 5, 1]]);
    expect(marked(sulfone)).toEqual([]);
    // (and beside another donor on the same boron, whose pair the hydrogens are counted by, the S written last)
    expect(marked(graph(["P", "BH2", "S", "C", "C", "O", "O", "C", "C"], [[0, 1, 1], [0, 7, 1], [0, 8, 1], [1, 2, 1], [2, 3, 1], [2, 4, 1], [2, 5, 2], [2, 6, 2]]))).toEqual([]);
    // (one bond is one pair: a second S past its most on that boron is marked, and an N of five)
    const S = (from: number): [number, number, number][] => [[from, from + 1, 1], [from, from + 2, 1], [from, from + 3, 2], [from, from + 4, 2]];
    const two = graph(["BH2", "S", "C", "C", "O", "O", "S", "C", "C", "O", "O"], [[0, 1, 1], [0, 6, 1], ...S(1), ...S(6)]);
    expect(marked(two)).toEqual([6]);
    expect(marked(graph(["N", "C", "C", "C", "C", "BH3"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1]]))).toEqual([0]);
    // (two ethers' O on one BH2, uncharged: the one that lends is right, the other is of a bond too many)
    expect(marked(graph(["BH2", "O", "C", "C", "O", "C", "C"], [[0, 1, 1], [0, 4, 1], [1, 2, 1], [1, 3, 1], [4, 5, 1], [4, 6, 1]]))).toEqual([4]);
  });

  it("asks by the most a reader takes where it is given: an oxide with its =O and its charges both marked, and read", () => {
    const oxide = star("P+", [["C", 1], ["C", 1], ["C", 1], ["O", 2], ["O-", 1]]);
    expect(overBonded(...oxide)).toEqual(new Map([[0, { valence: 6, most: 4 }]]));
    expect(overBonded(...oxide, mostRead)).toEqual(new Map());
    expect(overBonded(...star("P+", [["C", 1], ["C", 1], ["O", 2], ["O", 2], ["O-", 1]]), mostRead)).toEqual(new Map([[0, { valence: 7, most: 6 }]]));
  });

  it("counts a pair lent to an atom with no empty place as two of its valence: Me3N->O is right, Me3N->O-CH3 is not", () => {
    const nOxide = graph(["N", "C", "C", "C", "O"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1, "dative"]]);
    expect(marked(nOxide)).toEqual([]);
    const methylated = graph(["N", "C", "C", "C", "O", "C"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1, "dative"], [4, 5, 1]]);
    expect(overBonded(...methylated)).toEqual(new Map([[4, { valence: 3, most: 2 }]]));
    // (an ylide's carbon, Ph3P->CH2, takes the pair as two: four, as it should)
    expect(marked(graph(["P", "C", "C", "C", "CH2"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1, "dative"]]))).toEqual([]);
  });

  it("marks an uncharged N whose bonds take five, however the group is meant: a nitro, an N-oxide, a nitrone, a diazo, an azide drawn without charges", () => {
    // (an N takes three bonds, four as N+: a nitro group drawn N(=O)=O, its N+ and O- not written, is drawn wrong - the maintainer's
    //  ruling of 2026-12-03; so is each charge-separated group drawn with an N of five)
    expect(overBonded(...graph(["C", "N", "O", "O"], [[0, 1, 1], [1, 2, 2], [1, 3, 2]]))).toEqual(new Map([[1, { valence: 5, most: 3 }]]));
    expect(marked(graph(["C", "O", "N", "O", "O"], [[0, 1, 1], [1, 2, 1], [2, 3, 2], [2, 4, 2]]))).toEqual([2]);
    expect(marked(star("N", [["C", 1], ["C", 1], ["C", 1], ["O", 2]]))).toEqual([0]);
    expect(marked(graph(["C", "C", "N", "C", "O"], [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 0, 1], [2, 4, 2]]))).toEqual([2]);
    expect(marked(graph(["C", "N", "N"], [[0, 1, 2], [1, 2, 3]]))).toEqual([1]);
    expect(marked(graph(["C", "N", "N", "N"], [[0, 1, 1], [1, 2, 2], [2, 3, 3]]))).toEqual([2]);
    // (charged, each is right: a nitro group's N+ with its O-)
    expect(marked(graph(["C", "N+", "O", "O-"], [[0, 1, 1], [1, 2, 2], [1, 3, 1]]))).toEqual([]);
  });

  it("marks none of the adducts the rule's exceptions name: a Grignard's two ether O's on Mg, a pyridine's N on Zn, Et2O-BF3, Me3N-B(NMe2)3", () => {
    // (each O on the Mg has three bonds, the N on Zn four: a donor's bond to a coordinated metal is counted against no valence)
    expect(marked(graph(["Mg", "C", "Br", "O", "C", "C", "O", "C", "C"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [3, 4, 1], [3, 5, 1], [0, 6, 1], [6, 7, 1], [6, 8, 1]]))).toEqual([]);
    expect(marked(graph(["Zn", "Cl", "Cl", "N", "C", "C"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [3, 4, 2], [3, 5, 1]]))).toEqual([]);
    // (the B of four takes one pair: Et2O's O lends it, past its own most; so does NMe3's N, not one of the amides' N, each of three)
    expect(marked(graph(["C", "O", "C", "B", "F", "F", "F"], [[0, 1, 1], [1, 2, 1], [1, 3, 1], [3, 4, 1], [3, 5, 1], [3, 6, 1]]))).toEqual([]);
    const amides = graph(["B", "N", "C", "C", "C", "N", "C", "C", "N", "C", "C", "N", "C", "C"], [[0, 1, 1], [1, 2, 1], [1, 3, 1], [1, 4, 1], [0, 5, 1], [5, 6, 1], [5, 7, 1], [0, 8, 1], [8, 9, 1], [8, 10, 1], [0, 11, 1], [11, 12, 1], [11, 13, 1]]);
    expect(marked(amides)).toEqual([]);
  });
});
