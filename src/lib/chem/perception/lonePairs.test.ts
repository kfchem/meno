import { describe, expect, it } from "vitest";
import { electronsBonded, lonePairsAt, pairedAsDrawn, unpairedOf } from "./lonePairs";
import type { CountedAtom, CountedBond, Radical } from "./hydrogens";

/**
 * A graph from atoms written "el", "el+", "el-", "el2+", "el." (a doublet), "el:" (a singlet), "el::" (a triplet), "elH3" (its hydrogens
 * stated), and bonds [a, b, order, kind?].
 */
function graph(atoms: string[], bonds: [number, number, number, ("dative" | "coordination")?][] = []): [CountedAtom[], CountedBond[]] {
  const as = atoms.map((t): CountedAtom => {
    const m = /^([A-Z][a-z]?)(?:H(\d))?(\d?)([+-]?)(\.|::?)?$/.exec(t)!;
    const charge = m[4] ? (m[4] === "+" ? 1 : -1) * Number(m[3] || 1) : 0;
    const radical: Radical | undefined = m[5] === "." ? "doublet" : m[5] === ":" ? "singlet" : m[5] === "::" ? "triplet" : undefined;
    return { el: m[1], ...(m[2] ? { hs: Number(m[2]) } : {}), ...(charge ? { charge } : {}), ...(radical ? { radical } : {}) };
  });
  return [as, bonds.map(([a, b, order, kind]) => ({ a, b, order, ...(kind ? { [kind]: true } : {}) }))];
}

/** Each atom's lone pairs in a graph, as the count gives them from the valence its bonds and hydrogens take. */
function pairs([atoms, bonds]: [CountedAtom[], CountedBond[]]): number[] {
  const taken = electronsBonded(atoms, bonds);
  return atoms.map((a, i) => lonePairsAt(a.el, a.charge ?? 0, taken[i], unpairedOf(a.radical)));
}

/** A phenyl's six carbons from `at`, its bonds aromatic (order 4), bonded to atom `to` by its first. */
function phenyl(at: number, to: number): [number, number, number][] {
  return [[to, at, 1], ...[0, 1, 2, 3, 4, 5].map((k): [number, number, number] => [at + k, at + ((k + 1) % 6), 4])];
}

describe("lonePairsAt: an atom's lone pairs, the one count", () => {
  it("counts them from the valence electrons, the charge, the valence taken and the unpaired electrons", () => {
    // (NH4+ none - a nitro group's N+, of four bonds, as many; BH4- none; H3O+ one; water two; chloride four; a carbanion's C one)
    expect(lonePairsAt("N", 1, 4, 0)).toBe(0);
    expect(lonePairsAt("B", -1, 4, 0)).toBe(0);
    expect(lonePairsAt("O", 1, 3, 0)).toBe(1);
    expect(lonePairsAt("O", 0, 2, 0)).toBe(2);
    expect(lonePairsAt("Cl", -1, 0, 0)).toBe(4);
    expect(lonePairsAt("C", -1, 3, 0)).toBe(1);
    // (never fewer than none: an atom drawn past its valence)
    expect(lonePairsAt("C", 0, 5, 0)).toBe(0);
  });

  it("says none for a metal, nor for a label", () => {
    expect(lonePairsAt("Pd", 0, 4, 0)).toBe(0);
    expect(lonePairsAt("Fe", 0, 0, 0)).toBe(0);
    expect(lonePairsAt("Na", 1, 0, 0)).toBe(0);
    expect(lonePairsAt("Mg", 0, 2, 0)).toBe(0);
    expect(lonePairsAt("OMe", 0, 1, 0)).toBe(0);
  });

  it("takes a doublet's one electron and a triplet's two away; a singlet's two are a pair", () => {
    expect([unpairedOf(undefined), unpairedOf("doublet"), unpairedOf("singlet"), unpairedOf("triplet")]).toEqual([0, 1, 0, 2]);
  });
});

describe("the known answers, counted over a structure", () => {
  it("NH4+ none and BH4- none, which the element alone would have offered; H3O+ one", () => {
    expect(pairs(graph(["N+"]))).toEqual([0]);
    expect(pairs(graph(["B-"]))).toEqual([0]);
    expect(pairs(graph(["O+"]))).toEqual([1]);
  });

  it("AsPh3 one and TeMe2 two, which no list of elements offered; their phenyls aromatic, by their Kekulé orders", () => {
    const asPh3 = pairs(graph(["As", ...Array(18).fill("C")], [...phenyl(1, 0), ...phenyl(7, 0), ...phenyl(13, 0)]));
    expect(asPh3[0]).toBe(1);
    // (each carbon of a phenyl none)
    expect(asPh3.slice(1)).toEqual(Array(18).fill(0));
    expect(pairs(graph(["Te", "C", "C"], [[0, 1, 1], [0, 2, 1]]))[0]).toBe(2);
  });

  it("chloride four, a carbanion's C one, water two", () => {
    expect(pairs(graph(["Cl-"]))).toEqual([4]);
    // (an ethyl anion's CH2-)
    expect(pairs(graph(["C", "C-"], [[0, 1, 1]]))).toEqual([0, 1]);
    expect(pairs(graph(["O"]))).toEqual([2]);
  });

  it("an amide's N one: the count is formal, its pair's share in the carbonyl not taken away", () => {
    // (acetamide: C-C(=O)-NH2)
    expect(pairs(graph(["C", "C", "O", "N"], [[0, 1, 1], [1, 2, 2], [1, 3, 1]]))).toEqual([0, 0, 2, 1]);
  });

  it("a nitro group's N+ of four bonds none; its O- three, its O two", () => {
    // (nitromethane: C-N+(=O)-O-)
    expect(pairs(graph(["C", "N+", "O", "O-"], [[0, 1, 1], [1, 2, 2], [1, 3, 1]]))).toEqual([0, 0, 2, 3]);
  });

  it("a radical's unpaired electron is no pair: a methyl radical's C none, a methoxyl's O two; a singlet carbene one, a triplet none", () => {
    expect(pairs(graph(["C."]))).toEqual([0]);
    expect(pairs(graph(["C", "O."], [[0, 1, 1]]))).toEqual([0, 2]);
    expect(pairs(graph(["C:"]))).toEqual([1]);
    expect(pairs(graph(["C::"]))).toEqual([0]);
  });

  it("a metal none; its donor's pair, lent to it, the donor's no longer", () => {
    // (trans-PdCl2(NH3)2, its N's coordination lines: Pd none, each N none, each chloride's Cl three)
    const pd = pairs(graph(["Pd", "Cl", "Cl", "N", "N"], [[0, 1, 1], [0, 2, 1], [3, 0, 1, "coordination"], [4, 0, 1, "coordination"]]));
    expect(pd).toEqual([0, 3, 3, 0, 0]);
  });

  it("a lent bond's pair counted at the atom that lends it: Me3N->O's N none and O three; H3N->BH3's N and B none", () => {
    expect(pairs(graph(["N", "C", "C", "C", "O"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1, "dative"]]))).toEqual([0, 0, 0, 0, 3]);
    expect(pairs(graph(["N", "B"], [[0, 1, 1, "dative"]]))).toEqual([0, 0]);
    // (and as the charges write the same: Me3N+-O-)
    expect(pairs(graph(["N+", "C", "C", "C", "O-"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]))).toEqual([0, 0, 0, 0, 3]);
  });

  it("a pyridine's N one and a pyrrole's one, by their Kekulé orders", () => {
    const ring = (size: number) => Array.from({ length: size }, (_, k): [number, number, number] => [k, (k + 1) % size, 4]);
    expect(pairs(graph(["N", "C", "C", "C", "C", "C"], ring(6)))[0]).toBe(1);
    expect(pairs(graph(["NH1", "C", "C", "C", "C"], ring(5)))[0]).toBe(1);
  });
});

describe("whether a carbene's two electrons are paired, by what the drawing says", () => {
  const paired = (atoms: string[], bonds: [number, number, number][]) => pairedAsDrawn(0, ...graph(atoms, bonds));
  it("are, beside an N, an O, a sulfide's S or a halogen with a lone pair to give", () => {
    expect(paired(["CH0", "N", "N", "C", "C"], [[0, 1, 1], [0, 2, 1], [1, 3, 1], [2, 4, 1], [3, 4, 2]])).toBe(true); // an imidazol-2-ylidene
    expect(paired(["CH0", "O", "C"], [[0, 1, 1], [0, 2, 1]])).toBe(true); // hydroxymethylcarbene
    expect(paired(["CH0", "O"], [[0, 1, 2]])).toBe(true); // carbon monoxide, written C=O
    expect(paired(["CH0", "S"], [[0, 1, 2]])).toBe(true); // carbon monosulfide
    expect(paired(["CH1", "S", "C"], [[0, 1, 1], [1, 2, 1]])).toBe(true); // methylthiocarbene
    expect(paired(["CH0", "Cl", "Cl"], [[0, 1, 1], [0, 2, 1]])).toBe(true); // dichlorocarbene
    expect(paired(["CH0", "F", "F"], [[0, 1, 1], [0, 2, 1]])).toBe(true); // difluorocarbene
  });
  it("are not said to be, where nothing beside it decides: methylene, dimethylcarbene, an ammonium's N, a sulfone's S, a sulfoxide's", () => {
    expect(paired(["CH2"], [])).toBe(false);
    expect(paired(["CH0", "C", "C"], [[0, 1, 1], [0, 2, 1]])).toBe(false);
    expect(paired(["CH1", "N+", "C", "C", "C"], [[0, 1, 1], [1, 2, 1], [1, 3, 1], [1, 4, 1]])).toBe(false);
    expect(paired(["CH1", "S", "O", "O", "C"], [[0, 1, 1], [1, 2, 2], [1, 3, 2], [1, 4, 1]])).toBe(false);
    expect(paired(["CH1", "S", "O", "C"], [[0, 1, 1], [1, 2, 2], [1, 3, 1]])).toBe(false);
    // (an N further off gives it nothing: aminomethylcarbene's)
    expect(paired(["CH1", "C", "N"], [[0, 1, 1], [1, 2, 1]])).toBe(false);
  });
  it("are, a silylene's and a germylene's whatever they carry; an oxygen atom's and a nitrene's are not", () => {
    expect(paired(["SiH2"], [])).toBe(true);
    expect(paired(["GeH0", "Cl", "Cl"], [[0, 1, 1], [0, 2, 1]])).toBe(true);
    expect(paired(["OH0"], [])).toBe(false);
    expect(paired(["NH1"], [])).toBe(false);
  });
});
