import { beforeEach, describe, expect, it, vi } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { groupsParted, identity, unitsOf, waysAt, type IdentityInput } from "./identity";
import { canonicalWritten } from "./perception/symmetry";

// (each writing of a whole structure counted: what a centre asked by its definition costs, twice over)
vi.mock("./perception/symmetry", async (real) => {
  const as = await real<typeof import("./perception/symmetry")>();
  return { ...as, canonicalWritten: vi.fn(as.canonicalWritten) };
});
const writings = () => vi.mocked(canonicalWritten).mock.calls.length;
beforeEach(() => void vi.mocked(canonicalWritten).mockClear());

const read = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const centres = (g: IdentityInput) => g.atoms.flatMap((a, at) => (a.tetra ? [at] : []));
/** A made-up peptide of `n` residues, alanine, serine and phenylalanine in turn, each centre given, every fourth of the other hand. */
const peptide = (n: number) => Array.from({ length: n }, (_, i) => `N[C@${i % 4 === 3 ? "" : "@"}H](${["C", "CO", "Cc1ccccc1"][i % 3]})C(=O)`).join("") + "O";

describe("a centre whose groups the constitution parts", () => {
  it.each([6, 12, 24])("is told with no writing of the structure: a peptide of %i residues", (n) => {
    const g = read(peptide(n));
    const sets = unitsOf(g);
    expect(centres(g)).toHaveLength(n);
    expect(centres(g).every((at) => sets({ kind: "centre", at }))).toBe(true);
    expect(writings()).toBe(0);
  });

  it("is told so in a ring of alike residues, where no centre stands alone", () => {
    const g = read(`N9[C@@H](C)C(=O)${"N[C@@H](C)C(=O)".repeat(4)}N[C@@H](C)C9(=O)`);
    const sets = unitsOf(g);
    expect(centres(g).map((at) => sets({ kind: "centre", at }))).toEqual(Array(6).fill(true));
    expect(writings()).toBe(0);
  });

  it("is written where two of its groups share a class, and only then", () => {
    // (an isopropyl's CH; the middle of a pentane-2,3,4-triol between two of one hand; between two of two)
    for (const [smiles, at, sets] of [
      ["C[C@H](C)[C@H](O)F", 1, false],
      ["C[C@H](O)[C@H](O)[C@H](O)C", 3, null],
      ["C[C@H](O)[C@H](O)[C@@H](O)C", 3, null],
    ] as const) {
      const g = read(smiles);
      expect(groupsParted(g)(at)).toBe(false);
      const answer = unitsOf(g)({ kind: "centre", at });
      expect(writings()).toBeGreaterThan(0);
      if (sets != null) expect(answer).toBe(sets);
      expect(answer).toBe(identity(waysAt(g, { kind: "centre", at })[1]).text !== identity(g).text);
    }
  });

  it("is what its definition says, for symmetrical and meso structures", () => {
    for (const smiles of [
      "O[C@H]1[C@H](O)[C@@H](O)[C@H](O)[C@H](O)[C@@H]1O",
      "O[C@@H]([C@H](O)C(=O)O)C(=O)O",
      "O[C@H]([C@H](O)C(=O)O)C(=O)O",
      "C[C@H]1CC[C@@H](C)CC1",
      "C[C@H]1C[C@@H](C)C[C@H](C)C1",
      "N([C@@H](C)c1ccccc1)([C@@H](C)c1ccccc1)[C@@H](C)c1ccccc1",
      "C([C@H](C)O)([C@H](C)O)[C@@H](C)O",
      "[H][C@](C)(O)F",
      "C[S@](=O)c1ccccc1",
      "[Na+].C[C@H](O)C(=O)[O-].C[C@@H](O)C(=O)[O-].[Na+]",
    ]) {
      const g = read(smiles);
      const sets = unitsOf(g);
      for (const at of centres(g)) expect([smiles, at, sets({ kind: "centre", at })]).toEqual([smiles, at, identity(waysAt(g, { kind: "centre", at })[1]).text !== identity(g).text]);
    }
  });

  it("is not told so in an AND group: the one centre of a racemate turned over is the same mixture", () => {
    const g = read("C[C@H](O)F");
    const racemate: IdentityInput = { ...g, groups: [{ kind: "and", atoms: centres(g) }] };
    const [at] = centres(g);
    expect(unitsOf(g)({ kind: "centre", at })).toBe(true);
    expect(groupsParted(racemate)(at)).toBe(false);
    expect(unitsOf(racemate)({ kind: "centre", at })).toBe(false);
  });
});

describe("a double bond whose groups the constitution parts", () => {
  const bonds = (g: IdentityInput) => g.bonds.flatMap((b, at) => (b.order === 2 && b.stereo ? [at] : []));
  it("is told with no writing of the structure: a chain of five", () => {
    const g = read(`CC${"/C=C\\C".repeat(5)}CCC(=O)OC`);
    const sets = unitsOf(g);
    expect(bonds(g)).toHaveLength(5);
    expect(bonds(g).map((at) => sets({ kind: "bond", at }))).toEqual(Array(5).fill(true));
    expect(writings()).toBe(0);
  });
  it("is asked by writing in a ring, at another atom than carbon and where two groups of an end share a class, and is what its definition says", () => {
    for (const [smiles, parted] of [
      ["C/C=C/C(C)C", true],
      ["C/C=C/C", true],
      ["C/C(CC)=C(/C)O", true],
      ["C/C=C(/C)C", false],
      ["C/C=N/O", false],
      ["C1CCCC/C=C/CCCCC1", false],
      ["C/C=C/C=C/C", true],
    ] as const) {
      const g = read(smiles);
      const at = g.bonds.findIndex((b) => b.order === 2);
      const ways = waysAt(g, { kind: "bond", at });
      expect([smiles, groupsParted(ways[0])(at, "bond")]).toEqual([smiles, parted]);
      if (parted) expect(identity(ways[0]).text).not.toBe(identity(ways[1]).text);
      expect(unitsOf(ways[0])({ kind: "bond", at })).toBe(!!g.bonds[at].stereo && identity(ways[0]).text !== identity(ways[1]).text);
    }
  });
});
