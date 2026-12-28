/**
 * The one rule of a plain line that holds a donor's pair (./plainPair), over its two kinds - a ring's carbene carbon on a transition metal and
 * an adduct of a group-13 atom - with what each leaves alone; and the count it is asked by (./hydrogens `valenceCounts`), the rule of too many
 * bonds (./overBonded) and the lone pairs (./lonePairs), which each take it from there.
 */
import { describe, expect, it } from "vitest";
import { hydrogenCounts, valenceCounts, type CountedAtom, type CountedBond } from "./hydrogens";
import { electronsBonded, lonePairsAt } from "./lonePairs";
import { overBonded } from "./overBonded";

type Drawn = { atoms: CountedAtom[]; bonds: CountedBond[] };

/** A structure of atoms, "B" or "B:3" with three hydrogens given it, "N+" charged, and bonds, "0-1", "0=1" or "0>1" an arrow. */
const drawn = (atoms: string, bonds: string): Drawn => ({
  atoms: atoms.split(" ").map((t) => {
    const [, el, charge, hs] = /^([A-Z][a-z]?)([+-]?)(?::(\d))?$/.exec(t)!;
    return { el, ...(charge ? { charge: charge === "+" ? 1 : -1 } : {}), ...(hs ? { hs: Number(hs) } : {}) };
  }),
  bonds: bonds.split(" ").map((t) => {
    const [, a, kind, b] = /^(\d+)([-=>])(\d+)$/.exec(t)!;
    return { a: Number(a), b: Number(b), order: kind === "=" ? 2 : 1, ...(kind === ">" ? { dative: true } : {}) };
  }),
});
/** Each plain line that holds a pair, "donor>taker", with a ? where the drawing does not say whose it is. */
const pairs = ({ atoms, bonds }: Drawn): string[] => valenceCounts(atoms, bonds).pairs.map((p) => `${atoms[p.donor].el}${p.donor}>${atoms[p.taker].el}${p.taker}${p.told ? "" : "?"}`);
const hs = ({ atoms, bonds }: Drawn): number[] => hydrogenCounts(atoms, bonds);
const marked = ({ atoms, bonds }: Drawn): number[] => [...overBonded(atoms, bonds).keys()];
/** Each atom's bonds as they are counted, and the share of them to metals. */
const sums = ({ atoms, bonds }: Drawn) => (({ sum, toMetals }) => ({ sum, toMetals }))(valenceCounts(atoms, bonds));
const pairsOn = ({ atoms, bonds }: Drawn, i: number): number => lonePairsAt(atoms[i].el, atoms[i].charge ?? 0, electronsBonded(atoms, bonds)[i], 0);

/** An azole's ring, its first atom the carbon between `x` and `y`, on a metal's (or a boron's) `rest`, atom 5: a line from it to the carbon. */
const azole = (x: string, y: string, rest: string, more = "", ring = "0-1 1-2 2=3 3-4 4-0"): Drawn => drawn(`C ${x} C C ${y} ${rest}`, `${ring} 0-5${more ? ` ${more}` : ""}`);

describe("a ring's carbene carbon on a transition metal, by a plain line", () => {
  it.each([
    ["between two nitrogens, an imidazolylidene's", azole("N", "N", "Ag Cl", "5-6")],
    ["the same, its ring saturated", azole("N", "N", "Ag Cl", "5-6", "0-1 1-2 2-3 3-4 4-0")],
    ["between a nitrogen and a sulfur", azole("N", "S", "Au Cl", "5-6")],
    ["between a nitrogen and an oxygen", azole("O", "N", "Cu Cl", "5-6")],
    ["on a lanthanide", azole("N", "N", "Yb")],
  ])("%s, has no hydrogen, its pair the metal's", (_, s) => {
    expect(pairs(s)).toEqual([`C0>${s.atoms[5].el}5`]);
    expect(hs(s)[0]).toBe(0);
    expect(marked(s)).toEqual([]);
    // (as it has none by an arrow)
    const arrow = { ...s, bonds: s.bonds.map((b) => (b.b === 5 ? { ...b, dative: true } : b)) };
    expect([hs(arrow), sums(arrow)]).toEqual([hs(s), sums(s)]);
    expect([...electronsBonded(s.atoms, s.bonds)].slice(0, 5)).toEqual([...electronsBonded(arrow.atoms, arrow.bonds)].slice(0, 5));
  });

  it.each([
    ["on a lithium, a carbanion's", azole("N", "N", "Li"), 1],
    ["on a lithium, a copper beside it, a cuprate's", azole("N", "N", "Li Cu"), 1],
    ["on a magnesium", azole("N", "S", "Mg Cl", "5-6"), 1],
    ["on a tin", azole("N", "N", "Sn"), 1],
    ["between two sulfurs, a dithiane's or a dithiolane's", azole("S", "S", "Ag Cl", "5-6"), 1],
    ["between a nitrogen and a carbon, an alpha-amino alkyl's", azole("N", "C", "Cu"), 1],
    ["its ring's C=N to it, a thiazol-2-yl's", azole("N", "S", "Pd Cl", "5-6", "0=1 1-2 2=3 3-4 4-0"), 0],
    ["its ring's C=N to it, an imidazol-2-yl's", azole("N", "N", "Pd Cl", "5-6", "0=1 1-2 2=3 3-4 4-0"), 0],
    ["with another group on it", azole("N", "N", "Ag C", "0-6"), 0],
    ["on two metals", azole("N", "N", "Ag Ag", "0-6"), 0],
    ["with a hydrogen drawn on it", azole("N", "N", "Ag H", "0-6"), 0],
    ["its hydrogen stated", drawn("C:1 N C C N Ag", "0-1 1-2 2=3 3-4 4-0 0-5"), 1],
    ["charged", drawn("C- N C C N Ag", "0-1 1-2 2=3 3-4 4-0 0-5"), 0],
    ["in no ring, a diamino carbene's own drawing without one", drawn("C N N Ag", "0-1 0-2 0-3"), 1],
    ["in a ring only through the metal, a chelate's", drawn("C N C P N C P Pd", "0-1 1-2 2-3 3-7 0-4 4-5 5-6 6-7 0-7"), 1],
    ["of a ring bound face-on, an imidazolyl's with its bonds single", azole("N", "N", "Mn", "1-5 2-5 3-5 4-5", "0-1 1-2 2-3 3-4 4-0"), 1],
  ])("%s, is counted as drawn", (_, s, n) => {
    expect(pairs(s)).toEqual([]);
    expect(hs(s)[0]).toBe(n);
  });
});

describe("an adduct of a group-13 atom, by a plain line", () => {
  it.each([
    ["ammonia-borane", drawn("N B:3", "0-1"), "N0>B1", 3],
    ["ammonia-borane, its B's hydrogens drawn", drawn("N B H H H", "0-1 1-2 1-3 1-4"), "N0>B1", 3],
    ["H3N-BF3", drawn("N B F F F", "0-1 1-2 1-3 1-4"), "N0>B1", 3],
    ["methylamine-borane", drawn("N B:3 C", "0-1 0-2"), "N0>B1", 2],
    ["Me3N-BH3", drawn("N B:3 C C C", "0-1 0-2 0-3 0-4"), "N0>B1", 0],
    ["pyridine-BF3", drawn("N B F F F C C C C C", "0-1 1-2 1-3 1-4 0=5 5-6 6=7 7-8 8=9 9-0"), "N0>B1", 0],
    ["Me3P-BH3", drawn("P B:3 C C C", "0-1 0-2 0-3 0-4"), "P0>B1", 0],
    ["dimethylphosphine-borane", drawn("P B:3 C C", "0-1 0-2 0-3"), "P0>B1", 1],
    ["Me2S-BH3", drawn("S B:3 C C", "0-1 0-2 0-3"), "S0>B1", 0],
    ["dimethyl sulfoxide on BH3, by its sulfur", drawn("S B:3 C C O", "0-1 0-2 0-3 0=4"), "S0>B1", 0],
    ["THF-BH3", drawn("O B:3 C C C C", "0-1 0-2 2-3 3-4 4-5 5-0"), "O0>B1", 0],
    ["water on BF3", drawn("O B F F F", "0-1 1-2 1-3 1-4"), "O0>B1", 2],
    ["Me3P=O on BF3", drawn("O B F F F P C C C", "0-1 1-2 1-3 1-4 0=5 5-6 5-7 5-8"), "O0>B1", 0],
    ["Et2O-AlCl3, its ethyls' first carbons", drawn("O Al Cl Cl Cl C C", "0-1 1-2 1-3 1-4 0-5 0-6"), "O0>Al1", 0],
    ["Me3P-GaCl3", drawn("P Ga Cl Cl Cl C C C", "0-1 1-2 1-3 1-4 0-5 0-6 0-7"), "P0>Ga1", 0],
    ["ammonia on methoxydimethylborane, the nitrogen before the oxygen", drawn("N B O C C C", "0-1 1-2 1-3 1-4 2-5"), "N0>B1", 3],
    ["an imidazolylidene on BH3", azole("N", "N", "B:3"), "C0>B5", 0],
    ["the same on BF3", azole("N", "N", "B F F F", "5-6 5-7 5-8"), "C0>B5", 0],
  ])("%s: the donor has its own hydrogens, and neither is marked", (_, s, pair, n) => {
    expect(pairs(s)).toEqual([pair]);
    expect(hs(s)[0]).toBe(n);
    expect(marked(s)).toEqual([]);
    // (as an arrow gives them; and the pair is lent, by either)
    const arrow = { ...s, bonds: s.bonds.map((b, k) => (k === s.bonds.findIndex((x) => x.a === 0 && x.b === valenceCounts(s.atoms, s.bonds).pairs[0].taker) ? { ...b, dative: true } : b)) };
    expect([hs(arrow), sums(arrow)]).toEqual([hs(s), sums(s)]);
    expect(pairsOn(s, 0)).toBe(pairsOn(arrow, 0));
  });

  it("takes the amine's pair, not an alkoxide's or an amide's, where each could be: on B(OMe)3 and on B(NMe2)3", () => {
    const trimethoxy = drawn("N B O O O C C C", "0-1 1-2 1-3 1-4 2-5 3-6 4-7");
    expect([pairs(trimethoxy), hs(trimethoxy).slice(0, 5)]).toEqual([["N0>B1"], [3, 0, 0, 0, 0]]);
    const amides = drawn("N N B N N C C C C C C", "0-2 1-2 2-3 2-4 0-5 0-6 3-7 3-8 4-9 4-10");
    expect([pairs(amides), hs(amides).slice(0, 5)]).toEqual([["N1>B2"], [0, 3, 0, 0, 0]]);
    // (the amine full, listed last among three amides)
    const full = drawn("B N N N N C C C C C C C C C", "0-1 0-2 0-3 0-4 1-5 1-6 2-7 2-8 3-9 3-10 4-11 4-12 4-13");
    expect([pairs(full), marked(full)]).toEqual([["N4>B0"], []]);
    // (Me3P on B(OMe)3, whose oxygens could be alcohols': the phosphorus full)
    expect(pairs(drawn("P B O O O C C C C C C", "0-1 1-2 1-3 1-4 0-5 0-6 0-7 2-8 3-9 4-10"))).toEqual(["P0>B1"]);
  });

  it("two aluminium alkoxides held by one another's oxygens: each oxygen lends once", () => {
    const dimer = drawn("Al O Al O C C C C C C", "0-1 1-2 2-3 3-0 0-4 0-5 2-6 2-7 1-8 3-9");
    expect(pairs(dimer).length).toBe(2);
    expect(new Set(valenceCounts(dimer.atoms, dimer.bonds).pairs.map((p) => p.donor)).size).toBe(2);
    expect(marked(dimer)).toEqual([]);
    expect([hs(dimer)[1], hs(dimer)[3]]).toEqual([0, 0]);
  });

  it("where the drawing does not say whose - an uncharged B(OH)4 - no hydrogen is counted by it, and the boron is not marked", () => {
    const four = drawn("B O O O O", "0-1 0-2 0-3 0-4");
    expect([pairs(four), hs(four), marked(four)]).toEqual([["O1>B0?"], [0, 1, 1, 1, 1], []]);
    // (a titanium's oxide on a borane, or its hydroxide on one: the oxygen as drawn)
    const oxide = drawn("O B Ti C C C", "0-1 0-2 1-3 1-4 1-5");
    expect([pairs(oxide), hs(oxide)[0], marked(oxide)]).toEqual([["O0>B1?"], 0, []]);
    // (an amide's N, its two hydrogens stated, keeps its pair)
    const amide = drawn("N:2 B F F F", "0-1 1-2 1-3 1-4");
    expect([pairs(amide), pairsOn(amide, 0), marked(amide)]).toEqual([["N0>B1?"], 1, []]);
  });

  it("a hydroxide between two boranes, its minus not drawn: it lends once, and keeps its hydrogen", () => {
    const bridged = drawn("O B B F F F F F F", "0-1 0-2 1-3 1-4 1-5 2-6 2-7 2-8");
    expect([pairs(bridged), hs(bridged)[0], marked(bridged)]).toEqual([["O0>B1", "O0>B2?"], 1, []]);
  });

  it("an unpaired electron takes a bond's place: a carbene's boryl radical, a nitroxide on a borane", () => {
    const radical = (s: Drawn, i: number): Drawn => ({ ...s, atoms: s.atoms.map((a, k) => (k === i ? { ...a, radical: "doublet" as const } : a)) });
    const boryl = radical(azole("N", "N", "B:2"), 5);
    expect([pairs(boryl), hs(boryl)[0], marked(boryl)]).toEqual([["C0>B5"], 0, []]);
    const nitroxide = radical(drawn("O B F F F N C C", "0-1 1-2 1-3 1-4 0-5 5-6 5-7"), 0);
    expect([pairs(nitroxide), hs(nitroxide)[0], marked(nitroxide)]).toEqual([["O0>B1"], 0, []]);
  });

  it("no pair is lent, and each is as it was: a borate, a trialkylborane, a boronic acid, a bare B, a phosphonium borate, an arrow, a B of five", () => {
    for (const [s, on] of [
      [drawn("B- F F F F", "0-1 0-2 0-3 0-4"), []],
      [drawn("B C C C", "0-1 0-2 0-3"), []],
      [drawn("B O O C", "0-1 0-2 0-3"), []],
      [drawn("P B C C C", "0-1 0-2 0-3 0-4"), []],
      [drawn("P+ B- C C C F F F", "0-1 0-2 0-3 0-4 1-5 1-6 1-7"), []],
      [drawn("N B:3", "0>1"), []],
      [drawn("N B-:3", "0-1"), []],
      [drawn("B- O O O O", "0-1 0-2 0-3 0-4"), []],
      // (one charge of two drawn, two carbenes on a BH2: a charge is missing, and the boron marked)
      [drawn("N+ B F F F C C C", "0-1 1-2 1-3 1-4 0-5 0-6 0-7"), [1]],
      [drawn("C N C C N C N C C N B:2", "0-1 1-2 2=3 3-4 4-0 5-6 6-7 7=8 8-9 9-5 0-10 5-10"), [10]],
      // (BF4, BPh4 with no charge drawn: a fourth bond no atom lends, marked)
      [drawn("B F F F F", "0-1 0-2 0-3 0-4"), [0]],
      [drawn("B C C C C", "0-1 0-2 0-3 0-4"), [0]],
      [drawn("B N F F F F", "0-1 0-2 0-3 0-4 0-5"), [0]],
    ] as const) {
      expect(pairs(s as Drawn)).toEqual([]);
      expect(marked(s as Drawn)).toEqual(on);
    }
    expect(hs(drawn("P B C C C", "0-1 0-2 0-3 0-4")).slice(0, 2)).toEqual([1, 2]);
    // (an amidoborane, H2N-BH3-)
    expect(hs(drawn("N B-:3", "0-1"))).toEqual([2, 3]);
  });
});
