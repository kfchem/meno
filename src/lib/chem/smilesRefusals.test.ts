/**
 * Every fault Meno's SMILES reader refuses a SMILES for, one or more examples each: its code, its place in the text (`at`, zero-based,
 * and `length`) and its words, exactly. And the four rulings the reader makes past the specification, each in its one place
 * (./smilesMeaning): a five-bond N of the listed kinds read charge-separated (SO-Q1); any other atom with more bonds than it takes
 * refused (SO-Q2); an arrangement the drawing does not show, said (SO-Q3); text after a space refused where a person types, ignored
 * where a SMILES is pasted or listed (SO-Q4).
 */
import { describe, expect, it } from "vitest";
import { identityText } from "./identity";
import { cipInput } from "./cip/testdata/cipFrom";
import { readSmiles, SmilesError, smilesErrorSaid, type SmilesErrorCode } from "./smiles";
import { SMILES_ERROR_CODES } from "./smilesError";
import { carbonylLigands, fiveBondNitrogen, notShownSaid } from "./smilesMeaning";

/** One refusal: the code, the SMILES, the place - first character, zero-based, and how many - and the why. */
type Refusal = [SmilesErrorCode, string, number, number, string];

const BRACKET_INSIDE = "is not written as an atom is: after the element come its H, its charge, then a colon and a number";

const REFUSALS: Refusal[] = [
  ["empty", "", 0, 0, "it is empty"],
  ["empty", "   ", 0, 0, "it is empty"],
  ["formula", "SnCl4", 0, 5, "it reads like a formula; a SMILES for it is Cl[Sn](Cl)(Cl)Cl"],
  ["formula", " SnCl4", 1, 5, "it reads like a formula; a SMILES for it is Cl[Sn](Cl)(Cl)Cl"],
  ["formula", "CH4", 0, 3, "it reads like a formula; a SMILES writes the atoms and how they are bonded, as CCO for ethanol"],
  ["bracket-open", "[NH4+", 0, 5, "a [ is not closed"],
  ["bracket-close", "C]", 1, 1, "a ] closes no ["],
  ["bracket-empty", "[]", 0, 2, "[] names no atom"],
  ["bracket-inside", "[C+-]", 0, 5, `[C+-] ${BRACKET_INSIDE}`],
  ["bracket-inside", "[CHH]", 0, 5, `[CHH] ${BRACKET_INSIDE}`],
  ["bracket-inside", "[C:]", 0, 4, `[C:] ${BRACKET_INSIDE}`],
  ["bracket-inside", "[CH12]", 0, 6, `[CH12] ${BRACKET_INSIDE}`],
  ["bracket-inside", "[1234C]", 0, 7, "[1234C] is not written as an atom is: its mass number has at most three digits"],
  ["bracket-inside", "[HH]", 0, 4, "[HH] is not written as an atom is: an H bonded to an H is written as an atom of its own, [H][H]"],
  ["bracket-inside", "[C:123456789]", 0, 13, "[C:123456789] is not written as an atom is: the number after its colon has at most eight digits"],
  ["not-element", "[Xx]", 1, 2, "Xx is not an element"],
  ["not-element", "X", 0, 1, "X is not an element"],
  ["not-element", "C?", 1, 1, "the ? at character 2 is not part of a SMILES"],
  ["not-element", "C[q]", 2, 1, "q is not an element"],
  ["not-element", "C[cl]", 2, 2, "cl is not written aromatic: only b, c, n, o, p, s, se, as and te are, so write [Cl] with its bonds"],
  ["not-element", "[si]1cccc1", 1, 2, "si is not written aromatic: only b, c, n, o, p, s, se, as and te are, so write [Si] with its bonds"],
  ["needs-brackets", "Na", 0, 2, "Na is written in brackets: [Na]"],
  ["needs-brackets", "CZn", 1, 2, "Zn is written in brackets: [Zn]"],
  ["needs-brackets", "CK", 1, 1, "K is written in brackets: [K]"],
  ["needs-brackets", "CCo", 1, 2, "Co is written in brackets: [Co]"],
  ["bare-H", "HCl", 0, 1, "H is left out of a SMILES, or written in brackets with its atom: CCO, or [CH3]"],
  ["D-or-T", "DC", 0, 1, "D is written [2H]"],
  ["D-or-T", "C[T]", 2, 1, "T is written [3H]"],
  ["branch-open", "C(C", 1, 1, "a ( is not closed"],
  ["branch-close", "C)", 1, 1, "a ) closes no ("],
  ["branch-empty", "C()C", 1, 2, "the ( ) at character 2 holds no atom"],
  ["branch-first", "(C)C", 0, 1, "a ( comes before any atom"],
  ["bond-before-branch", "C=(C)C", 1, 1, "the = at character 2 comes before a (; a bond is written inside it: C(=C)C"],
  ["bond-twice", "C==C", 1, 2, "two bonds are written together at character 2"],
  ["bond-nothing", "C=", 1, 1, "the = at character 2 joins no atom"],
  ["bond-nothing", "=C", 0, 1, "the = at character 1 joins no atom"],
  ["bond-nothing", "C=.C", 1, 1, "the = at character 2 joins no atom"],
  ["bond-nothing", "C(=)C", 2, 1, "the = at character 3 joins no atom"],
  ["dot-nothing", ".C", 0, 1, "the . at character 1 separates nothing"],
  ["dot-nothing", "C.", 1, 1, "the . at character 2 separates nothing"],
  ["dot-nothing", "C..C", 2, 1, "the . at character 3 separates nothing"],
  ["dot-nothing", "C(C.)C", 3, 1, "the . at character 4 separates nothing"],
  ["ring-open", "C1CC", 1, 1, "a ring is left open: 1 is opened and not closed"],
  ["ring-open", "C1CC1C1", 6, 1, "a ring is left open: 1 is opened and not closed"],
  ["ring-first", "1CC1", 0, 1, "the 1 at character 1 comes before any atom"],
  ["ring-after-branch", "C(C)1CC1", 4, 1, "the 1 at character 5 comes after a branch; an atom's ring digits are written before its branches: C1(C)CC1"],
  ["ring-self", "C11", 1, 2, "ring 1 opens and closes on one atom"],
  ["ring-twice", "C12CC12", 6, 1, "rings 1 and 2 join the same two atoms twice"],
  ["ring-bonds-differ", "C=1CCC-1", 6, 2, "ring 1 is opened with = and closed with -"],
  ["ring-percent", "C%1C", 1, 2, "% is followed by two digits: %12"],
  ["directions-conflict", "F/C(\\Cl)=C/F", 4, 1, "the / and \\ at its 2nd atom put two groups on the same side of the double bond"],
  ["directions-conflict", "C/1CCCC/1", 7, 2, "ring 1 has a / at both ends, which point it opposite ways: write it at one end only, or \\ at the other"],
  ["faces-conflict", "O=C[C@]12[CH]3[CH]4[CH]5[C@]1(C)[Fe]23451678[CH]2[CH]1[CH]6[CH]7[CH]28", 24, 4, "the marks at its 3rd and 7th atoms put Fe on the two faces of one ring"],
  ["mark-unknown", "[C@@@H]", 2, 3, "[C@@@H] has a mark SMILES does not have"],
  ["mark-unknown", "[C@TH3]", 2, 4, "[C@TH3] has a mark SMILES does not have"],
  ["mark-unknown", "[Pt@SP4]", 3, 4, "[Pt@SP4] has a mark SMILES does not have"],
  ["mark-unknown", "[C@XY1]", 2, 3, "[C@XY1] has a mark SMILES does not have"],
  ["centre-count", "[C@H](C)C", 0, 5, "[C@H] has 3 neighbours; its mark needs 4"],
  ["centre-count", "[C@H]", 0, 5, "[C@H] has 1 neighbour; its mark needs 4"],
  ["centre-count", "F[C@H2]Cl", 1, 6, "[C@H2] has 2 H; its mark needs four different neighbours"],
  ["centre-count", "FC=[C@TH1]=CF", 3, 7, "[C@TH1] has 2 neighbours; its mark needs 4"],
  ["mark-count", "[As@TB1](F)(Cl)Br", 0, 8, "[As@TB1] has 3 neighbours; its mark needs 5"],
  ["mark-count", "F[C@AL1](Cl)(Br)I", 1, 7, "its 2nd atom, [C@AL1], is not the middle atom of an allene, which its mark needs"],
  ["mark-count", "F[As@TB1H](Cl)(Br)I", 1, 9, "[As@TB1H] writes an H of its own, which its mark does not place: write it as an atom, [H]"],
  ["mark-count", "[Pt@SP1H2](Cl)Cl", 0, 10, "[Pt@SP1H2] writes 2 H of its own, which its mark does not place: write each as an atom, [H]"],
  ["space", "CC O", 2, 1, "there is a space after character 2; a SMILES has none"],
  ["space", "CC\tO", 2, 1, "there is a tab after character 2; a SMILES has none"],
  ["space", "CC\nO", 2, 1, "there is a line break after character 2; a SMILES has none"],
  ["space", "[C\tH4]", 2, 1, "there is a tab after character 2; a SMILES has none"],
  ["too-many-bonds", "CC(C)(C)(C)(C)C", 1, 1, "its 2nd atom, C, has 6 bonds, more than it can take"],
  ["too-many-bonds", "[CH5]", 0, 5, "its 1st atom, C, has 5 bonds, more than it can take"],
  ["ring-cannot-alternate", "c1cccc1", 0, 6, "its aromatic ring of 5 atoms (1, 2, 3, 4 and 5) cannot have alternating double bonds: is a charge or an H missing?"],
  ["aromatic-no-ring", "cc", 0, 1, "its 1st atom, c, is written aromatic, in lowercase, but is in no ring of aromatic atoms"],
  // (a c in a ring of plain atoms: in a ring, but in none of aromatic atoms - a sentence that is true of both)
  ["aromatic-no-ring", "C1cCCCC1", 2, 1, "its 2nd atom, c, is written aromatic, in lowercase, but is in no ring of aromatic atoms"],
  // (a name no element has, named whole)
  ["not-element", "[Uuo]", 1, 3, "Uuo is not an element"],
  ["charge-range", "[Fe+16]", 3, 3, "[Fe+16] has a charge past 15"],
  ["too-long", "C".repeat(100_001), 100_000, 1, "it is longer than 100,000 characters"],
];

/** The fault a SMILES is refused for, or null where it is read. */
function refusal(smiles: string, options?: Parameters<typeof readSmiles>[1]): SmilesError | null {
  try {
    readSmiles(smiles, options);
    return null;
  } catch (e) {
    if (e instanceof SmilesError) return e;
    throw e;
  }
}

const sameAs = (smiles: string) => identityText(cipInput(smiles));

describe("a SMILES refused: its code, its place and its words", () => {
  for (const [code, smiles, at, length, why] of REFUSALS) {
    it(`${code}: ${smiles.length > 30 ? `${smiles.slice(0, 12)}... (${smiles.length} characters)` : JSON.stringify(smiles)}`, () => {
      const e = refusal(smiles);
      expect(e).not.toBeNull();
      expect({ code: e!.code, at: e!.at, length: e!.length, why: e!.message }).toEqual({ code, at, length, why });
    });
  }

  it("has an example for every code, and no code without one", () => {
    // (and a fault in the block between bars after a SMILES, which only a caller that keeps what it says reads: ./smilesBlock.test; and a
    //  reaction's, which is read by its own reader: ./reactionSmiles.test)
    expect([...new Set(REFUSALS.map(([code]) => code)), "block", "reaction"].sort()).toEqual([...SMILES_ERROR_CODES].sort());
    expect(SMILES_ERROR_CODES).toHaveLength(38);
  });

  it("gives the first fault in the text, where there are two", () => {
    // (a ring left open at character 2 before a bond joining nothing at character 5; a ( left open before it)
    expect(refusal("C1CC=")).toMatchObject({ code: "ring-open", at: 1 });
    expect(refusal("C(C1CC=")).toMatchObject({ code: "branch-open", at: 1 });
    // (an element that is none before a ring left open)
    expect(refusal("C1C[Xx]C")).toMatchObject({ code: "not-element", at: 4 });
    // (at one atom, the specification's fault before Meno's own: a mark it cannot read before too many bonds)
    expect(refusal("C[C@](C)(C)(C)(C)C")?.code).toBe("centre-count");
  });

  it("reads the longest SMILES it takes, 100,000 characters", () => {
    expect(readSmiles("C".repeat(100_000)).atoms).toHaveLength(100_000);
  });

  it("names the atom at fault where there is one", () => {
    expect(refusal("CC(C)(C)(C)(C)C")?.atom).toBe(1);
    expect(refusal("C1CC")?.atom).toBe(0);
    expect(refusal("C..C")?.atom).toBeUndefined();
  });
});

describe("a SMILES refused, said to an AI: the person's sentence and the place, as a number", () => {
  it("adds the opening once, ends the sentence, and gives the character counted from 1", () => {
    expect(smilesErrorSaid(refusal("C=")!)).toBe("This SMILES could not be read: the = at character 2 joins no atom. (character 2)");
    expect(smilesErrorSaid(refusal("c1cccc1")!)).toBe("This SMILES could not be read: its aromatic ring of 5 atoms (1, 2, 3, 4 and 5) cannot have alternating double bonds: is a charge or an H missing? (character 1)");
    expect(smilesErrorSaid(refusal("")!)).toBe("This SMILES could not be read: it is empty.");
    expect(smilesErrorSaid(new Error("Something else"))).toBe("Something else");
  });
});

describe("SO-Q1 (B): a five-bond N of the listed kinds, read charge-separated - the same compound, drawn the way that is right", () => {
  const LISTED: [string, string, string][] = [
    ["nitro", "CN(=O)=O", "C[N+](=O)[O-]"],
    ["N-oxide written N=O", "CN(C)(C)=O", "C[N+](C)(C)[O-]"],
    ["aromatic N-oxide", "O=n1ccccc1", "[O-][n+]1ccccc1"],
    ["nitrone", "C=N(C)=O", "C=[N+](C)[O-]"],
    ["diazo", "C=N#N", "C=[N+]=[N-]"],
    ["azide", "CN=N#N", "CN=[N+]=[N-]"],
    ["nitrate ester", "CON(=O)=O", "CO[N+](=O)[O-]"],
  ];
  for (const [what, written, separated] of LISTED) {
    it(`${what}: ${written} reads as ${separated}`, () => {
      const r = readSmiles(written);
      expect(r.atoms.filter((a) => a.el === "N" && a.charge === 1)).toHaveLength(1);
      expect(sameAs(written)).toBe(sameAs(separated));
    });
  }

  it("leaves every other five-bond N to SO-Q2: refused, named", () => {
    expect(refusal("CN(C)(C)(C)C")).toMatchObject({ code: "too-many-bonds", at: 1, message: "its 2nd atom, N, has 5 bonds, more than it can take" });
    expect(refusal("CN(=C)=C")).toMatchObject({ code: "too-many-bonds", at: 1 });
    // (an N whose charge, H or lent bond is written is taken as written)
    expect(refusal("C[NH](=O)=O")?.code).toBe("too-many-bonds");
  });

  it("changes only such an N, in place: its last =O to an O of no other bond, else its #N to an N of none", () => {
    const atoms = [{ el: "C" }, { el: "N" }, { el: "O" }, { el: "O" }];
    const bonds = [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 2 },
      { a1: 1, a2: 3, order: 2 },
    ];
    fiveBondNitrogen(atoms, bonds);
    expect(atoms.map((a) => (a as { charge?: number }).charge ?? 0)).toEqual([0, 1, 0, -1]);
    expect(bonds.map((b) => b.order)).toEqual([1, 2, 1]);
  });
});

describe("SO-Q2 (A): any other atom with more bonds than it can take, refused with its place", () => {
  it("refuses a carbon of five or six, and an N of four written plainly", () => {
    expect(refusal("CC(C)(C)(C)(C)C")?.code).toBe("too-many-bonds");
    expect(refusal("CN(C)(C)C")).toMatchObject({ code: "too-many-bonds", at: 1, length: 1, message: "its 2nd atom, N, has 4 bonds, more than it can take" });
  });

  it("reads an oxide written with its =O and its charges both - its atom marked on the page, not refused - and no atom of a bond more", () => {
    for (const smiles of ["C[P+](=O)(C)(C)[O-]", "C[As+](=O)(C)(C)[O-]", "C[S+](=O)(=O)(C)[O-]", "[O-][S+2](=O)(C)(C)[O-]", "[O-][Cl+](=O)(=O)=O"]) expect(refusal(smiles), smiles).toBeNull();
    expect(refusal("C[P+](=O)(=O)(C)[O-]")).toMatchObject({ code: "too-many-bonds", at: 1, message: "its 2nd atom, P+, has 7 bonds, more than it can take" });
    expect(refusal("C[S+](=O)(=O)(=O)[O-]")).toMatchObject({ code: "too-many-bonds", at: 1, message: "its 2nd atom, S+, has 8 bonds, more than it can take" });
    // (an N+, an O+: four bonds and three, as on the page)
    expect(refusal("C[N+](C)(C)(C)C")?.code).toBe("too-many-bonds");
    expect(refusal("C[O+](C)(C)C")?.code).toBe("too-many-bonds");
  });

  it("reads an adduct of an S(VI) or a P(V) with a borane, its bond the pair's; an N of four other bonds, no", () => {
    for (const smiles of ["CS(C)(=O)(=O)[BH3]", "CP(C)(=O)(O)[B](F)(F)F", "C[N](C)(C)[BH3]"]) expect(refusal(smiles), smiles).toBeNull();
    expect(refusal("CN(C)(C)(C)[BH3]")).toMatchObject({ code: "too-many-bonds", at: 1, message: "its 2nd atom, N, has 4 bonds, more than it can take" });
  });

  it("reads what Meno's page takes: P(V), S(VI), an N+ of four, a bracket atom with its H written", () => {
    for (const smiles of ["CP(C)(C)(C)C", "FS(F)(F)(F)(F)F", "CS(C)(=O)=O", "C[N+](C)(C)C", "[SiH4]", "F[I](F)(F)(F)F"]) expect(refusal(smiles), smiles).toBeNull();
  });

  it("reads an atom of too many bonds as written where the caller asks for it - a drawing's own text read back", () => {
    expect(readSmiles("CN(C)(C)C", { overBonded: "read" }).atoms).toHaveLength(5);
  });
});

describe("SO-Q3 (B): an arrangement the drawing does not show, read and said in one sentence", () => {
  it("says a trigonal bipyramid's arrangement is not shown", () => {
    expect(readSmiles("S[As@TB1](F)(Cl)(Br)N").notShown).toEqual([
      { atom: 1, at: 1, length: 8, said: "its 2nd atom, [As@TB1], is marked with the arrangement of a trigonal bipyramid, which the drawing does not show" },
    ]);
  });

  it("says nothing of a trigonal bipyramid of five groups alike, which has one arrangement - and says it of one of two kinds, at its axis or round it", () => {
    const said = (smiles: string) => readSmiles(smiles).notShown.length;
    expect(["O=C=[Fe@TB1](=C=O)(=C=O)(=C=O)=C=O", "[O+]#C[Fe@TB1](C#[O+])(C#[O+])(C#[O+])C#[O+]", "F[P@TB7](F)(F)(F)F"].map(said)).toEqual([0, 0, 0]);
    expect(["[O+]#C[Fe@TB1](C#[O+])(C#[O+])(C#[O+])P", "F[P@TB1](F)(F)(F)Cl"].map(said)).toEqual([1, 1]);
  });

  it("says an octahedron's hand is not shown - its pairs across are", () => {
    const r = readSmiles("C[Co@OH1](F)(Cl)(Br)(I)S");
    expect(r.notShown.map((n) => n.said)).toEqual(["the drawing shows which groups at its 2nd atom, [Co@OH1], are across, but not which of two mirror images it is"]);
    expect(r.arrangements).toHaveLength(1);
  });

  it("says an octahedron's hand only where its mirror image is another arrangement", () => {
    const said = (smiles: string) => readSmiles(smiles).notShown.length > 0;
    // (cis- and trans-[Co(NH3)4Cl2], [CoCl6] 3-, trans-[Co(en)2Cl2]: each its own mirror image - the pairs across say it all)
    expect(said("[Co@OH1]([NH3])([NH3])([NH3])([NH3])(Cl)Cl")).toBe(false);
    expect(said("[Co@OH1]([NH3])(Cl)([NH3])([NH3])([NH3])Cl")).toBe(false);
    expect(said("[Co@OH1](Cl)(Cl)(Cl)(Cl)(Cl)Cl")).toBe(false);
    expect(said("Cl[Co@OH1]1234Cl.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4")).toBe(false);
    // (cis-[Co(en)2Cl2], [Co(en)3], six unlike groups: two mirror images, which the drawing does not tell apart)
    expect(said("[Co@OH1]12345Cl.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4.Cl5")).toBe(true);
    expect(said("[Co@OH1]123456.[NH2]1CC[NH2]2.[NH2]3CC[NH2]4.[NH2]5CC[NH2]6")).toBe(true);
    expect(said("C[Co@OH1](F)(Cl)(Br)(I)S")).toBe(true);
  });

  it("says nothing of a square plane's, a centre's, an allene's: the drawing shows them", () => {
    for (const smiles of ["Cl[Pt@SP1](Cl)(N)N", "F[C@](Cl)(Br)I", "OC(Cl)=[C@]=C(C)F"]) expect(readSmiles(smiles).notShown, smiles).toEqual([]);
    expect(notShownSaid({ atom: 0, class: "SP" }, "[Pt@SP1]")).toBeNull();
  });
});

describe("SO-Q4 (A): text after a space - refused where a person types, ignored where a SMILES is pasted or listed", () => {
  it("refuses it by default, with the place of the space", () => {
    expect(refusal("CCO ethanol")).toMatchObject({ code: "space", at: 3, length: 1 });
    expect(refusal("CC\tO")).toMatchObject({ code: "space", at: 2 });
    expect(refusal("[C H4]")).toMatchObject({ code: "space", at: 2 });
  });

  it("ignores it where the caller asks, as the specification ends a SMILES at a space", () => {
    expect(readSmiles("CCO ethanol", { after: "ignore" }).atoms).toHaveLength(3);
    expect(readSmiles("CC O", { after: "ignore" }).atoms).toHaveLength(2);
  });

  it("reads a SMILES with spaces only before or after it", () => {
    expect(readSmiles("  CCO").atoms).toHaveLength(3);
    expect(readSmiles("CCO \n").atoms).toHaveLength(3);
  });
});

describe("the specification's grammar, kept: ring digits before branches, a ring's / or \\ at one end, its aromatic symbols", () => {
  it("reads an atom's ring digits before its branches, and refuses them after, offering the order to write", () => {
    expect(readSmiles("C1(C)CC1").atoms).toHaveLength(4);
    expect(refusal("C(C)(C)1CC1")?.message).toBe("the 1 at character 8 comes after a branch; an atom's ring digits are written before its branches: C1(C)(C)CC1");
    expect(refusal("CC(C)=1CCCC=1")).toMatchObject({ code: "ring-after-branch", at: 6, message: "the 1 at character 7 comes after a branch; an atom's ring digits are written before its branches: CC=1(C)CCCC=1" });
    expect(refusal("C(C)%12CC%12")?.code).toBe("ring-after-branch");
  });

  it("reads a ring's / or \\ at one end of it, or at both where they agree; refuses the same mark at both", () => {
    for (const smiles of ["C/1CCCC1", "C1CCCC/1", "F/C=C/1CCCC1", "C/1CCCC\\1"]) expect(refusal(smiles), smiles).toBeNull();
    expect(refusal("C\\1CCCC\\1")).toMatchObject({ code: "directions-conflict", message: "ring 1 has a \\ at both ends, which point it opposite ways: write it at one end only, or / at the other" });
    expect(refusal("C/1CCCC-1")?.code).toBe("ring-bonds-differ");
    // (the specification's own all-cis cyclooctatetraene: a / at one end and a \ at the other say one direction, read from each atom -
    //  the same as with the mark at one end only)
    const cot = (smiles: string) => readSmiles(smiles).bonds.flatMap((b) => (b.order === 2 ? [b.cisTrans?.cis] : []));
    expect(cot("C/1=C/C=C\\C=C/C=C\\1")).toEqual([true, true, true, true]);
    expect(cot("C/1=C/C=C\\C=C/C=C1")).toEqual([true, true, true, true]);
    // (and the closing mark turned over says another compound: the ring bond's double bond trans)
    expect(cot("C1=C/C=C\\C=C/C=C/1")).toContain(false);
  });

  it("reads the specification's aromatic symbols and Meno's te, its cations as their pyrylium; no other", () => {
    for (const smiles of ["c1cc[se+]cc1", "c1cc[te+]cc1", "c1cc[o+]cc1", "c1cc[s+]cc1"]) expect(readSmiles(smiles).hydrogens, smiles).toEqual([1, 1, 1, 0, 1, 1]);
    expect(readSmiles("[te]1cccc1").hydrogens).toEqual([0, 1, 1, 1, 1]);
    expect(refusal("[ge]1cccc1")?.message).toBe("ge is not written aromatic: only b, c, n, o, p, s, se, as and te are, so write [Ge] with its bonds");
  });

  it("reads any charge from -15 to +15 as written, a non-metal's too, as the specification has it: the page marks what it does not take", () => {
    expect(readSmiles("[C+5]").atoms[0].charge).toBe(5);
    expect(readSmiles("C[N-5]").atoms[1].charge).toBe(-5);
  });
});

describe("SO-Q6 (B): a carbonyl on a metal - as Meno writes it, [Ni]<-[C]#O, or plainly, O#C[Ni] - read as the page's carbonyl ligand", () => {
  /** A SMILES read, as its atoms - element, charge, H - and its bonds, each lent one by its donor. */
  const graph = (smiles: string) => {
    const r = readSmiles(smiles);
    const atoms = r.atoms.map((a, i) => `${a.el}${a.charge ?? 0}H${r.hydrogens[i]}`);
    return { atoms: [...atoms].sort(), bonds: r.bonds.map((b) => [atoms[b.a1], atoms[b.a2]].sort().join(b.coordination ? ` lent by ${atoms[b.a1]} ` : ` ${b.order} `)).sort() };
  };

  it("reads the form Meno writes, its O of three bonds not refused", () => {
    const r = readSmiles("[Ni](<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O");
    expect(r.bonds.filter((b) => b.coordination).map((b) => [r.atoms[b.a1].el, r.atoms[b.a2].el])).toEqual(Array(4).fill(["C", "Ni"]));
    expect(r.atoms.every((a) => !a.charge)).toBe(true);
  });

  it("reads a neutral C#O on a metal by a plain bond as the same drawing", () => {
    expect(graph("O#C[Ni](C#O)(C#O)C#O")).toEqual(graph("[Ni](<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O"));
    expect(graph("O#C[Fe](C#O)(C#O)(C#O)C#O")).toEqual(graph("[Fe](<-[C]#O)(<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O"));
    expect(graph("Cl[Ir](C#O)(<-[P](C)(C)C)<-[P](C)(C)C")).toEqual(graph("Cl[Ir](<-[C]#O)(<-[P](C)(C)C)<-[P](C)(C)C"));
  });

  it("reads any other C#O as written: charged, on two metals, lent by the metal, on no metal", () => {
    expect(readSmiles("[Ni][C-]#[O+]").bonds.some((b) => b.coordination)).toBe(false);
    expect(refusal("[Ni]C(#O)[Ni]")).toMatchObject({ code: "too-many-bonds", message: "its 3rd atom, O, has 3 bonds, more than it can take" });
    expect(refusal("[Ni]->[C]#O")?.code).toBe("too-many-bonds");
    expect(refusal("O#C")).toMatchObject({ code: "too-many-bonds", at: 0, message: "its 1st atom, O, has 3 bonds, more than it can take" });
    expect(refusal("CC#O")).toMatchObject({ code: "too-many-bonds", at: 3, message: "its 3rd atom, O, has 3 bonds, more than it can take" });
    // (on an atom that is no metal - a metalloid's Si, a P - as on a C)
    expect(refusal("O#C[Si]")).toMatchObject({ code: "too-many-bonds", at: 0, message: "its 1st atom, O, has 3 bonds, more than it can take" });
    expect(refusal("O#CP")?.code).toBe("too-many-bonds");
    // (and with a metal elsewhere in the text, not on the C)
    expect(refusal("[Ni].CC#O")).toMatchObject({ code: "too-many-bonds", message: "its 4th atom, O, has 3 bonds, more than it can take" });
  });

  it("changes only such a C#O, in place: its plain bond to the metal made lent by the C; each such O, by index", () => {
    const atoms = [{ el: "O" }, { el: "C" }, { el: "Ni" }, { el: "C" }, { el: "O", charge: 1 }];
    const bonds = [
      { a1: 0, a2: 1, order: 3 },
      { a1: 2, a2: 1, order: 1 },
      { a1: 2, a2: 3, order: 1 },
      { a1: 3, a2: 4, order: 3 },
    ];
    expect([...carbonylLigands(atoms, bonds)]).toEqual([0]);
    expect(bonds[1]).toEqual({ a1: 1, a2: 2, order: 1, coordination: true });
    expect(bonds[2]).toEqual({ a1: 2, a2: 3, order: 1 });
  });
});
