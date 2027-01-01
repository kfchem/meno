/**
 * Which places are open (./open `openIn`, and identity's asking of it, lib/chem/identity `placesOpen`): every known answer the rule was
 * built to (its row in that table beside it), each worked out from the structure's symmetry by hand, the reason beside it; the rule
 * of three arms on the cases it must take and those it must not; one question for each class of places the symmetry joins; and its
 * cost, counted.
 * That each answer is the same as the stereoisomers' count makes it (lib/chem/isomers `decidingOf`) is placesOpen.test.ts's.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../../layout/smilesInput";
import { hydrogensFolded, placesOpen, type IdentityInput } from "../../identity";
import { decidingOf } from "../../isomers";
import { stepsOf } from "../../../../testing/steps";
import { openIn, type Places } from "./open";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const placesOf = (smiles: string) => placesOpen(input(smiles));

/** The open places, plainly: centres by atom, the rest by kind and ends. */
const openOf = (p: Places) => ({
  centres: p.open.flatMap((x) => (x.kind === "centre" ? [x.at] : [])).sort((a, b) => a - b),
  bonds: p.open.flatMap((x) => (x.kind === "centre" ? [] : [`${x.kind} ${Math.min(...x.ends)}-${Math.max(...x.ends)}`])),
});
const opened = (smiles: string) => openOf(placesOf(smiles));
const none = { centres: [], bonds: [] };

/** A star of four alike arms, each of nine CH(OH)-CH(CH3) and an isopropyl at its end: 193 atoms, its places settling in two rounds. */
const ARM = "CC(O)C(C)".repeat(9) + "C(C)C";
const STAR = `C(${ARM})(${ARM})(${ARM})${ARM}`;

/** The structure with nothing read. */
const bare = (g: IdentityInput): IdentityInput => ({ atoms: g.atoms.map(({ tetra: _t, ...a }) => a), bonds: g.bonds.map(({ stereo: _s, ...b }) => b) });

/** The centres whose choice changes the compound, by the count of its stereoisomers (none of these has a double bond): what the open centres must be. */
const deciding = (smiles: string) => decidingOf(hydrogensFolded(input(smiles)))?.atoms;

describe("a centre between two others: open while either is, idle where they are read alike", () => {
  // (pentane-2,3,4-triol: C1 is C2, C3 is C3, C5 is C4)
  it("none read: C2, C3 and C4 - each of C3's arms holds a centre held where it is, so they are not one group (row 1)", () => {
    expect(opened("CC(O)C(O)C(C)O")).toEqual({ centres: [1, 3, 5], bonds: [] });
  });

  it("C2 read alone: C3 and C4 - the unread C4 is held, so C3's arms still cannot be swapped (row 2)", () => {
    expect(opened("C[C@@H](O)C(O)C(C)O")).toEqual({ centres: [3, 5], bonds: [] });
  });

  it("C2 and C4 read alike, (2R,4R): nothing - a half turn takes one arm onto the other and keeps every sense (row 3)", () => {
    const p = placesOf("C[C@@H](O)C(O)[C@@H](C)O");
    expect(openOf(p)).toEqual(none);
    expect([p.centre(1), p.centre(3), p.centre(5)]).toEqual(["stated", null, "stated"]);
  });

  it("read (2R,4S), the meso form: C3, a pseudoasymmetric centre - its arms are mirror images, not one group (row 4)", () => {
    expect(opened("C[C@@H](O)C(O)[C@H](C)O")).toEqual({ centres: [3], bonds: [] });
  });
});

describe("a centre with two alike groups is no place; a ring's two arms are alike until a place in the ring is open", () => {
  it("(CH3)2C(OH)-CHFCl: the CHFCl alone - the C(OH) has two methyls (row 5)", () => {
    expect(opened("CC(C)(O)C(F)Cl")).toEqual({ centres: [4], bonds: [] });
  });

  it("(CH3)2CH-CH(OH)Cl: the CH(OH)Cl alone - the isopropyl's CH has two methyls (row 6)", () => {
    expect(opened("CC(C)C(O)Cl")).toEqual({ centres: [3], bonds: [] });
  });

  it("cyclohexyl-CH(OH)Cl: the CH(OH)Cl alone - the ring's C1 has its two arms alike (row 7)", () => {
    const p = placesOf("C1CCCCC1C(O)Cl");
    expect(openOf(p)).toEqual({ centres: [6], bonds: [] });
    expect(p.centre(5)).toBeNull();
  });

  it("methylcyclohexane: nothing (row 8)", () => {
    expect(opened("CC1CCCCC1")).toEqual(none);
  });

  it("1,4-dimethylcyclohexane: C1 and C4, each held while the other is asked - turning one makes cis trans (row 9)", () => {
    expect(opened("CC1CCC(C)CC1")).toEqual({ centres: [1, 4], bonds: [] });
  });

  it("the same with C1 read: C4, and C1 stated (row 10)", () => {
    const p = placesOf("C[C@H]1CCC(C)CC1");
    expect(openOf(p)).toEqual({ centres: [4], bonds: [] });
    expect(p.centre(1)).toBe("stated");
  });

  it("1,1,4-trimethylcyclohexane: nothing - C1's methyls swapped with its ring arms keep its sense, so C4's arms are alike (row 11)", () => {
    // (asked round by round, C4 could be found idle only in a second round, once C1 is out; but a swap of C1's methyls with its ring
    //  arms keeps C1's sense, so here both go in the first - the same answer)
    expect(opened("CC1(C)CCC(C)CC1")).toEqual(none);
  });

  it("inositol: all six - each ring arm holds held centres (row 12)", () => {
    expect(opened("OC1C(O)C(O)C(O)C(O)C1O")).toEqual({ centres: [1, 2, 4, 6, 8, 10], bonds: [] });
  });

  it("CHD as an atom: open where the other two groups differ, not in CHD(CH3)2 or CD2 (row 13)", () => {
    // (a D is an atom of its own, kept so by the fold: its mass number set by hand, as a drawing's would be)
    const deuterated = (smiles: string, ds: readonly number[]) => {
      const g = input(smiles);
      return placesOpen({ ...g, atoms: g.atoms.map((a, k) => (ds.includes(k) ? { ...a, isotope: 2 } : a)) });
    };
    expect(openOf(deuterated("[2H]C(O)C", [0]))).toEqual({ centres: [1], bonds: [] });
    expect(openOf(deuterated("[2H]C(C)C", [0]))).toEqual(none);
    expect(openOf(deuterated("[2H]C([2H])(O)C", [0, 2]))).toEqual(none);
  });

  it("glucopyranose: C1 to C5 with nothing read; C1 alone with the rest read (row 14)", () => {
    expect(opened("OCC1OC(O)C(O)C(O)C1O")).toEqual({ centres: [2, 4, 6, 8, 10], bonds: [] });
    expect(opened("OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O")).toEqual({ centres: [4], bonds: [] });
  });

  it("decalin: both junctions - the rings swapped would turn the other junction over (row 16)", () => {
    expect(opened("C1CCC2CCCCC2C1")).toEqual({ centres: [3, 8], bonds: [] });
  });
});

describe("a natural product: every centre read is stated, and its marks", () => {
  const ERYTHROMYCIN =
    "CC[C@@H]1[C@@]([C@@H]([C@H](C(=O)[C@@H](C[C@@]([C@@H]([C@H]([C@@H]([C@H](C(=O)O1)C)O[C@H]2C[C@@]([C@H]([C@@H](O2)C)O)(C)OC)C)O[C@H]3[C@@H]([C@H](C[C@H](O3)C)N(C)C)O)(C)O)C)C)O)(C)O";

  it("erythromycin read: none open, every centre stated; nothing read: all eighteen open (row 15)", () => {
    const g = input(ERYTHROMYCIN);
    const read = g.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
    expect(read).toHaveLength(18);
    const p = placesOpen(g);
    expect(openOf(p)).toEqual(none);
    expect(read.map((i) => p.centre(i))).toEqual(read.map(() => "stated"));
    expect(openOf(placesOpen(bare(g))).centres).toEqual(read);
  });

  it("erythromycin's C3 and C5: the bond to the sugar's O is in no ring and goes to no place, so the H may go (row 15)", () => {
    const g = input(ERYTHROMYCIN);
    const p = placesOpen(g);
    // (atom 13 is C3, which carries the cladinose; atom 11 C5, which carries the desosamine: each by an O whose other atom is a
    //  sugar's anomeric carbon, bonded to two O)
    const os = (i: number) => p.marks(i).bonds.filter((b) => g.atoms[b.to].el === "O");
    for (const at of [13, 11]) {
      const [o] = os(at);
      const anomeric = g.bonds.flatMap((b) => (b.a === o.to ? [b.b] : b.b === o.to ? [b.a] : [])).find((x) => x !== at)!;
      expect(g.bonds.filter((b) => (b.a === anomeric || b.b === anomeric) && g.atoms[b.a === anomeric ? b.b : b.a].el === "O")).toHaveLength(2);
      expect(o).toEqual({ to: o.to, ring: false, between: false });
      expect(p.marks(at).hydrogen).toBe("may");
      expect(p.marks(at).bonds.filter((b) => b.to !== o.to).every((b) => b.ring && b.between)).toBe(true);
    }
  });

  it("a steroid's ring-fusion C5, read with C10: stated, its three bonds in rings, so its H must be drawn (row 16)", () => {
    // (5-cholestan-3-ol: cholesterol's C5=C6 taken to a single bond, C5 given; atom 19 is C5, atom 20 C10)
    const p = placesOf("C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC[C@@H]4[C@@]3(CC[C@@H](C4)O)C)C");
    expect(openOf(p)).toEqual(none);
    expect([p.centre(19), p.centre(20)]).toEqual(["stated", "stated"]);
    expect(p.marks(19).bonds.map((b) => b.ring)).toEqual([true, true, true]);
    expect(p.marks(19).hydrogen).toBe("must");
    expect(p.marks(20).hydrogen).toBe("none");
  });
});

describe("double bonds, axes and odd cumulenes: the candidates' own rule, then alike ends", () => {
  it("CH3CH=C(CH3)C2H5 and but-2-ene: the bond; a prenyl: none (row 17)", () => {
    expect(opened("CC=C(C)CC")).toEqual({ centres: [], bonds: ["bond 1-2"] });
    expect(opened("CC(C)=CCO")).toEqual(none);
    expect(opened("CC=CC")).toEqual({ centres: [], bonds: ["bond 1-2"] });
  });

  it("cyclooctene: the bond; cyclohexene: none - in a ring of seven or fewer, it is no candidate (row 18)", () => {
    expect(opened("C1CCCC=CCC1")).toEqual({ centres: [], bonds: ["bond 4-5"] });
    expect(opened("C1CCC=CC1")).toEqual(none);
  });

  it("an oxime: its C=N; acetone's oxime: none", () => {
    expect(opened("CC=NO")).toEqual({ centres: [], bonds: ["bond 1-2"] });
    expect(opened("CC(C)=NO")).toEqual(none);
  });

  it("Ala-Gly: the alpha C alone; glycine: none (row 19)", () => {
    expect(opened("NC(C)C(=O)NCC(=O)O")).toEqual({ centres: [1], bonds: [] });
    expect(opened("NCC(=O)O")).toEqual(none);
  });

  it("penta-2,3-diene: the axis; CH3CH=C=C(CH3)2: none (row 20)", () => {
    const p = placesOf("CC=C=CC");
    expect(openOf(p)).toEqual({ centres: [], bonds: ["axis 1-3"] });
    expect(p.bond(3, 1)).toBe("open");
    expect(opened("CC=C=C(C)C")).toEqual(none);
  });

  it("(4-methylcyclohexylidene)acetic acid: C4 and the double bond, each held by the other (row 21)", () => {
    expect(opened("CC1CCC(=CC(=O)O)CC1")).toEqual({ centres: [1], bonds: ["bond 4-5"] });
  });

  it("4-methyl-1,1'-bi(cyclohexylidene): none; its 4,4'-dimethyl: C4, C4' and the bond (row 22)", () => {
    // (the bond's far ring has two arms alike, so it goes; then C4's arms are alike)
    expect(opened("CC1CCC(=C2CCCCC2)CC1")).toEqual(none);
    expect(opened("CC1CCC(=C2CCC(C)CC2)CC1")).toEqual({ centres: [1, 8], bonds: ["bond 4-5"] });
  });
});

describe("places that settle in rounds, and three alike arms", () => {
  it("di-isopropylcarbinol: none - the isopropyls' CH go first, then the carbinol's arms are alike (row 23)", () => {
    expect(opened("CC(C)C(O)C(C)C")).toEqual(none);
  });

  it("tris(sec-butyl)methane: the three arms' CH; the middle CH not - two of its arms always come out alike (row 24)", () => {
    const p = placesOf("CCC(C)C(C(C)CC)C(C)CC");
    expect(openOf(p)).toEqual({ centres: [2, 5, 9], bonds: [] });
    expect(p.centre(4)).toBeNull();
  });
});

describe("tied centres: one place", () => {
  it("norbornane, adamantan-2-ol, cubane and quinuclidine: none (row 25)", () => {
    for (const smiles of ["C1CC2CCC1C2", "OC1C2CC3CC(C2)CC1C3", "C12C3C4C1C5C2C3C45", "C1CN2CCC1CC2"]) expect([smiles, opened(smiles)]).toEqual([smiles, none]);
  });

  /** Bicycles and cages whose bridgeheads stand one way only, by the atoms of their bridges, and what is open in each: worked out by hand from whether turning both over gives the same compound. */
  const BRIDGED: [name: string, smiles: string, open: number[]][] = [
    // (a mirror plane takes the one bridgehead onto the other: turned over together, the same compound)
    ["[2.2.1]: norbornane", "C1CC2CCC1C2", []],
    ["[2.2.1]: norbornene", "C1CC2C=CC1C2", []],
    ["[2.2.1]: norbornan-7-one", "C1CC2CCC1C2=O", []],
    ["[2.2.2]: bicyclooctane", "C1CC2CCC1CC2", []],
    ["[2.2.2]: quinuclidine", "C1CN2CCC1CC2", []],
    ["[2.2.2]: bicyclooctene", "C1CC2C=CC1CC2", []],
    ["[3.2.1]: bicyclooctane", "C1CC2CCC(C1)C2", []],
    ["[3.2.1]: tropane", "CN1C2CCC1CCC2", []],
    ["[3.2.1]: tropinone", "CN1C2CCC1CC(=O)C2", []],
    ["[3.3.1]: 9-azabicyclononane", "C1CC2CCCC(C1)N2", []],
    ["[3.3.1]: its N-oxyl", "C1CC2CCCC(C1)N2[O]", []],
    ["[3.3.1]: its 3-ketone", "O=C1CC2CCCC(C1)N2", []],
    ["[3.3.1]: the N-oxyl of that", "O=C1CC2CCCC(C1)N2[O]", []],
    ["[3.3.3]: manxane", "C1CC2CCCC(C1)CCC2", []],
    ["adamantane", "C1C2CC3CC1CC(C2)C3", []],
    ["adamantanone", "O=C1C2CC3CC(C2)CC1C3", []],
    ["[3.1.0]: bicyclohexane, joined only cis", "C1CC2CC2C1", []],
    // (the butyl's own centre alone: with either sense of it, the bridgeheads changed over are the same compound)
    ["[3.2.1]: N-sec-butyl", "CCC(C)N1C2CCC1CCC2", [2]],
    // (no plane: the two ways are mirror images)
    ["[2.2.1]: norbornan-2-one", "O=C1CC2CCC1C2", [3, 6]],
    ["[2.2.1]: norbornane-2,5-dione, a half turn alone", "O=C1CC2CC1CC2=O", [3, 5]],
    // (the plane goes through C3: its OH stands on the side of the N or on the other)
    ["[3.2.1]: tropan-3-ol", "CN1C2CCC1CC(O)C2", [2, 5, 7]],
    // (joined cis or trans; a bridge of four atoms or more: out,out or in,out)
    ["[3.3.0]: bicyclooctane", "C1CC2CCCC2C1", [2, 6]],
    ["[4.3.0]: hydrindane", "C1CCC2CCCC2C1", [3, 7]],
    ["[4.4.0]: decalin", "C1CCC2CCCCC2C1", [3, 8]],
    ["[4.4.4]: bicyclotetradecane", "C1CCC2CCCCC(C1)CCCC2", [3, 8]],
    ["[8.8.8]: bicyclohexacosane", "C1CCCC2CCCCCCCCC(CCC1)CCCCCCCC2", [4, 13]],
  ];
  it.each(BRIDGED)("bridgeheads that stand one way only are open where turning both over makes another compound: %s", (_name, smiles, centres) => {
    const p = placesOf(smiles);
    expect([openOf(p), p.complete]).toEqual([{ centres, bonds: [] }, true]);
    expect(deciding(smiles)).toEqual(centres);
  });

  it("camphor: C1 and C4 with nothing read; C1 read, both stated and none open (row 26)", () => {
    expect(opened("CC1(C)C2CCC1(C)C(=O)C2")).toEqual({ centres: [3, 6], bonds: [] });
    const p = placesOf("CC1(C)C2CC[C@@]1(C)C(=O)C2");
    expect(openOf(p)).toEqual(none);
    expect([p.centre(6), p.centre(3)]).toEqual(["stated", "stated"]);
  });

  it("2-methylnorbornane: C1, C2 and C4 (row 27)", () => {
    expect(opened("CC1CC2CCC1C2")).toEqual({ centres: [1, 3, 6], bonds: [] });
  });
});

describe("small rings, a spirane, sulfur and phosphorus, two alike halves", () => {
  it("1,2-dimethylcyclopropane and 1,3-dimethylcyclobutane: both centres of each (row 28)", () => {
    expect(opened("CC1CC1C")).toEqual({ centres: [1, 3], bonds: [] });
    expect(opened("CC1CC(C)C1")).toEqual({ centres: [1, 3], bonds: [] });
  });

  it("3,9-dimethylspiro[5.5]undecane: C3, C9 and the spiro carbon (row 29)", () => {
    expect(opened("CC1CCC2(CC1)CCC(C)CC2")).toEqual({ centres: [1, 4, 9], bonds: [] });
  });

  it("a sulfoxide's S; a sulfone's, PPh3's: none; a P-chiral phosphine oxide's P (row 30)", () => {
    expect(opened("CS(=O)CC")).toEqual({ centres: [1], bonds: [] });
    expect(opened("CS(=O)(=O)CC")).toEqual(none);
    expect(opened("c1ccccc1P(c1ccccc1)c1ccccc1")).toEqual(none);
    expect(opened("CP(=O)(CC)c1ccccc1")).toEqual({ centres: [1], bonds: [] });
  });

  it("a phosphate diester's P and ATP's three P: no place - their end oxygens share (row 31)", () => {
    const p = placesOf("COP(=O)(O)OCC");
    expect(openOf(p)).toEqual(none);
    expect(p.centre(2)).toBeNull();
    const atp = input("Nc1ncnc2c1ncn2[C@@H]1O[C@H](COP(=O)(O)OP(=O)(O)OP(=O)(O)O)[C@@H](O)[C@H]1O");
    const ps = atp.atoms.flatMap((a, i) => (a.el === "P" ? [i] : []));
    expect(ps).toHaveLength(3);
    for (const g of [atp, bare(atp)]) expect(ps.map((i) => placesOpen(g).centre(i))).toEqual([null, null, null]);
    // (with nothing read, the ribose's four centres alone)
    expect(openOf(placesOpen(bare(atp))).centres).toEqual([10, 12, 27, 29]);
  });

  it("butane-2,3-diol and tartaric acid: both centres (row 32)", () => {
    expect(opened("CC(O)C(C)O")).toEqual({ centres: [1, 3], bonds: [] });
    expect(opened("OC(=O)C(O)C(O)C(=O)O")).toEqual({ centres: [3, 5], bonds: [] });
  });
});

describe("what is no place, named", () => {
  it("hexahelicene, and a 2,2'-dimethylbiphenyl drawn plain or with its axis stated: none (row 33)", () => {
    expect(opened("c1ccc2c(c1)ccc1ccc3ccc4ccc5ccccc5c4c3c12")).toEqual(none);
    expect(opened("Cc1ccccc1-c1ccccc1C")).toEqual(none);
    // (its axis stated: a biaryl's axis is a candidate only so, and never open; nor is it a place the layout states)
    const g = input("Cc1ccccc1-c1ccccc1C");
    const stated = placesOpen({ ...g, axes: [{ atoms: [6, 7], refs: [1, 12], sense: 1 }] });
    expect(openOf(stated)).toEqual(none);
    expect(stated.bond(6, 7)).toBeNull();
  });

  it("a read configuration at an isopropyl's CH: no place", () => {
    expect(placesOf("C[C@H](C)O").centre(1)).toBeNull();
  });

  it("a centre in an AND group is read: stated, not open", () => {
    const p = placesOpen({ ...input("C[C@H](O)CC"), groups: [{ kind: "and", atoms: [1] }] });
    expect(openOf(p)).toEqual(none);
    expect(p.centre(1)).toBe("stated");
  });

  it("an atom that is no candidate, a plain hydrogen drawn, and a bond that is none: null", () => {
    const p = placesOf("[H][C@](C)(O)CC");
    expect(p.centre(0)).toBeNull();
    expect(p.centre(1)).toBe("stated");
    expect(p.centre(2)).toBeNull();
    expect(p.bond(1, 2)).toBeNull();
    expect(p.centre(99)).toBeNull();
    // (the plain H drawn is the centre's hydrogen, not one of its bonds)
    expect(p.marks(1)).toEqual({ bonds: [2, 3, 4].map((to) => ({ to, ring: false, between: false })), hydrogen: "may" });
  });
});

describe("three or four alike arms (rule 4), against the count of stereoisomers", () => {
  /** The open centres, and that they are the count's deciding ones. */
  const both = (smiles: string) => {
    const mine = opened(smiles);
    expect([smiles, mine.centres, mine.bonds]).toEqual([smiles, deciding(smiles), []]);
    return mine.centres;
  };

  it("takes the middle carbon out where its arms can come out but two ways: tris(sec-butyl)methane, -methanol, -phosphine, tetra(sec-butyl)methane", () => {
    expect(both("CCC(C)C(C(C)CC)C(C)CC")).toEqual([2, 5, 9]);
    expect(both("CCC(C)C(O)(C(C)CC)C(C)CC")).toEqual([2, 6, 10]);
    expect(both("CCC(C)P(C(C)CC)C(C)CC")).toEqual([2, 5, 9]);
    expect(both("CCC(C)C(C(C)CC)(C(C)CC)C(C)CC")).toEqual([2, 5, 9, 13]);
  });

  it("takes it out where the arms differ in one place read: one arm's CH read, or two read either way - the third comes out as one of them", () => {
    expect(both("CC[C@H](C)C(C(C)CC)C(C)CC")).toEqual([5, 9]);
    expect(both("CC[C@H](C)C([C@H](C)CC)C(C)CC")).toEqual([9]);
    expect(both("CC[C@H](C)C([C@@H](C)CC)C(C)CC")).toEqual([9]);
    expect(both("CC[C@H](C)C([C@@H](C)CC)(C(C)CC)C(C)CC")).toEqual([9, 13]);
  });

  it("leaves it open with two such arms, or with two open places in each arm", () => {
    // (3,5-dimethylheptan-4-ol: two arms - its C4 is pseudoasymmetric in the meso forms)
    expect(both("CCC(C)C(O)C(C)CC")).toEqual([2, 4, 6]);
    // (tris(3-methylpentan-2-yl)methane: each arm four ways, so all three can differ)
    expect(both("CCC(C)C(C)C(C(C)C(C)CC)C(C)C(C)CC")).toEqual([2, 4, 6, 7, 9, 13, 15]);
  });

  it("leaves it open where each arm holds one open place but the arms differ in where their read one is: alike in constitution is not enough", () => {
    // (three 3-methylpentan-2-yl arms: C2' read in two, either way, C3' read in the third - each arm two ways, but three different
    //  pairs of ways, so all three can come out different)
    for (const smiles of ["CCC(C)[C@H](C)C([C@@H](C)C(C)CC)C(C)[C@@H](C)CC", "CCC(C)[C@H](C)C([C@H](C)C(C)CC)C(C)[C@H](C)CC"]) expect(both(smiles)).toContain(6);
  });
});

describe("one question for each class of places the symmetry joins", () => {
  // (a ring of a hundred CHOH: every centre's two ring arms share a class of the bare constitution, so each would be asked)
  const ring = smilesInput("C1(O)" + "C(O)".repeat(98) + "C1O");

  it("a ring of a hundred CHOH, nothing read: all hundred open, asked once - not a hundred times", () => {
    const p = openIn(ring);
    expect(p.open).toHaveLength(100);
    expect(p.asks).toBe(1);
    expect(p.complete).toBe(true);
  });

  it("a structure none of whose places has two groups of one class is asked nothing, nor one whose alike groups are seen at a glance; a middle carbon after them is asked once", () => {
    expect(placesOf("OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O").asks).toBe(0);
    // (di-isopropylcarbinol: its two isopropyls' CH are told at a glance, and its carbinol after them: nothing asked)
    expect(placesOf("CC(C)C(O)C(C)C").asks).toBe(0);
    // (the star: its four isopropyl ends told at a glance, then its middle carbon)
    const star = openIn(smilesInput(STAR));
    // (its middle carbon open too: each arm can come out many ways)
    expect(star.open).toHaveLength(4 * 18 + 1);
    expect(star.asks).toBe(1);
  });

  it("works out nothing until a place is asked", () => {
    // (what is counted: the lookups and array calls of making the places - a list of each atom's neighbours - against those of
    //  answering; seen to fail with the answer worked out at once)
    const made = stepsOf(() => void openIn(ring));
    const asked = stepsOf(() => void openIn(ring).open);
    expect(made).toBeLessThan(5 * (ring.atoms.length + ring.bonds.length));
    expect(asked).toBeGreaterThan(20 * made);
  });
});

/**
 * How long the places of 200 atoms with nothing read take, on the clock: only where asked (MENO_PERF=1), as a busy machine makes any
 * bound on the clock fail at times. They were built to 60 ms; each is given five times that, the least of three runs taken. The work
 * itself is counted above.
 */
describe.runIf(process.env.MENO_PERF === "1")("the places of 200 atoms with nothing read, on the clock", () => {
  const shapes: [string, string][] = [
    ["a ring of a hundred CHOH", "C1(O)" + "C(O)".repeat(98) + "C1O"],
    ["a polyketide chain", "C" + "C(O)C(C)".repeat(49) + "C"],
    ["a star of four alike arms", STAR],
  ];
  it.each(shapes)("%s: under 300 ms", (_, smiles) => {
    const g = smilesInput(smiles);
    expect(g.atoms.length).toBeGreaterThan(190);
    const times = [0, 1, 2].map(() => {
      const t0 = performance.now();
      void openIn(g).open;
      return performance.now() - t0;
    });
    expect(Math.min(...times)).toBeLessThan(300);
  });
});
