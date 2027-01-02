import { describe, expect, it } from "vitest";
import { cipInput } from "./testdata/cipFrom";
import { cipLabels } from "./index";

/**
 * A centre two of whose groups are alike has no letter, whatever wedge is
 * on it (P-92.1.1: a centre is four groups all different). Every structure
 * here is written with a configuration at its first centre, is asked as
 * the page asks it, and beside each kind stands the centre with two groups
 * that differ, which has a letter: so "none" is not said for another
 * reason.
 */

/** What is said of the first configured centre: its letter, or why it has none. */
function first(smiles: string): string {
  const input = cipInput(smiles);
  const at = input.atoms.findIndex((a) => a.tetra);
  const said = cipLabels(input, { centres: [at] }).centres.get(at)!;
  return "label" in said ? said.label : said.why;
}
const LETTER = /^[RS]$/;

/** Groups to stand twice at one centre, written from the atom that is bonded to it; `b`, the same group written another way. */
const GROUPS: readonly (readonly [a: string, b?: string])[] = [
  ["C"],
  ["CC"],
  ["C(C)C"],
  ["C(C)(C)C"],
  ["C=C"],
  ["C#C"],
  ["C#N"],
  ["C=O"],
  ["CO"],
  ["C(F)(F)F"],
  ["C(=O)O", "C(O)=O"],
  ["C(=O)[O-]", "C([O-])=O"],
  ["C(=O)OC", "C(OC)=O"],
  ["C(=O)N", "C(N)=O"],
  ["CN(=O)=O", "C[N+]([O-])=O"],
  ["CS(=O)(=O)C", "C[S+2]([O-])([O-])C"],
  ["C([2H])([2H])[2H]"],
  ["[13CH3]"],
  ["c1ccccc1", "C=2C=CC=CC=2"],
  ["c1ccccn1", "C=2N=CC=CC=2"],
  ["c1ccc2ccccc2c1", "c1cc2ccccc2cc1"],
  ["C1CC1"],
  ["C1CCOCC1"],
  [String.raw`C/C=C\C`],
  [String.raw`C/C=C/C`],
  ["[C@H](C)Cl", "[C@@H](Cl)C"],
];

/** Centres with a place for each of the two groups: the first, and the second at the end of the SMILES. */
const CENTRES: readonly (readonly [what: string, write: (a: string, b: string) => string])[] = [
  ["a carbon with a hydrogen", (a, b) => `O[C@H](${a})${b}`],
  ["a carbon with four groups", (a, b) => `Br[C@](OC)(${a})${b}`],
  ["a sulfoxide's sulfur", (a, b) => `O=[S@](${a})${b}`],
  ["a sulfonium's sulfur", (a, b) => `CCCCC[S@+](${a})${b}`],
  ["a phosphine's phosphorus", (a, b) => `CCCCC[P@](${a})${b}`],
  ["a phosphine oxide's phosphorus", (a, b) => `O=[P@](CCCCC)(${a})${b}`],
  ["an ammonium's nitrogen", (a, b) => `CCCCC[N@+](CCCCCC)(${a})${b}`],
  ["a silane's silicon", (a, b) => `CCCCC[Si@](F)(${a})${b}`],
];

/** Centres in rings, the same either way round, or with two end atoms alike on the ring or the centre - and the same made unlike by one atom. */
const RINGS: readonly (readonly [alike: string, unlike: string])[] = [
  ["O[C@H]1CCNCC1", "O[C@H]1CCCNC1"],
  ["C[C@]1(O)CCCCC1", "C[C@]1(O)CCCCO1"],
  ["C[C@]1(O)CC=CC1", "C[C@]1(O)C=CCC1"],
  ["C[C@H]1COCOC1", "C[C@H]1COCCO1"],
  ["C[C@H]1CC1", "C[C@H]1CO1"],
  ["C[C@H]1COC1", "C[C@H]1CCO1"],
  ["F[C@]1(Cl)CCC1", "F[C@]1(Cl)CCO1"],
  ["C[C@H]1CCC(=C(C)C)CC1", "C[C@H]1CCCC(=C(C)C)C1"],
  ["C[C@H]1C=CC(=O)C=C1", "C[C@H]1C=CC(=O)CC1"],
  ["C[C@H]1C=CNC=C1", "C[C@H]1C=CCNC1"],
  ["C[C@H]1c2ccccc2Cc2ccccc21", "C[C@H]1c2ccccc2Cc2cccnc21"],
  ["C[C@H]1c2ccccc2-c2ccccc21", "C[C@H]1c2ccccc2-c2ccc(Cl)cc21"],
  ["C[C@]1(O)c2ccccc2C=Cc2ccccc21", "C[C@]1(O)c2ccccc2C=Cc2cccnc21"],
  ["C1CC[C@]2(C1)CCCCC2", "C1OC[C@]2(C1)CCCCO2"],
  ["O[C@H]1CC[N+]2(CC1)CCCC2", "O[C@H]1CCC[N+]2(C1)CCCC2"],
  ["C[C@]12CCC(CC1)CC2", "C[C@]12CNC(CC1)CO2"],
  ["C[N@+]1(CC)CCOCC1", "C[N@+]1(CC)CCCOC1"],
  ["O=[S@]1CCOCC1", "O=[S@]1CCCOC1"],
  ["C[P@]1(=O)CCCC1", "C[P@]1(=O)CCCO1"],
  ["C[Si@]1(O)CCCC1", "C[Si@]1(O)CCCO1"],
];

/** Two end atoms alike at S, P, N+ and C, one of them drawn double or charged, or not - and the same with one of them another atom or isotope. */
const ENDS: readonly (readonly [alike: string, unlike: string])[] = [
  ["C[S@](=O)(=O)CC", "C[S@](=O)(=[18O])CC"],
  ["CC[S@](=O)[O-]", "CC[S@](=O)OC"],
  ["CCC[S@](=N)(=N)CC", "CCC[S@](=N)(=O)CC"],
  ["CO[P@](=O)([O-])CC", "CO[P@](=[18O])([O-])CC"],
  ["CO[P@](=O)(OC)CC", "CO[P@](=O)(OCC)CC"],
  ["CO[P@](=S)([O-])[O-]", "CO[P@](=S)([O-])OCC"],
  ["CO[P@](=O)([O-])[S-]", "CO[P@](=[18O])([O-])[S-]"],
  ["CC[P@](C)C", "CC[P@](C)CCC"],
  ["CC[N@+]([O-])(C)C", "CC[N@+]([O-])(C)CCC"],
  ["CC[C@](F)(F)O", "CC[C@](F)(Cl)O"],
  ["CC[C@]([2H])([2H])O", "CC[C@]([2H])([3H])O"],
  ["CC[C@H]([H])O", "CC[C@H]([2H])O"],
];

describe("a centre with two groups alike has no letter", () => {
  for (const [what, write] of CENTRES)
    it(`${what}: none with a group twice, a letter with it and another`, () => {
      const twice = GROUPS.map(([a, b = a]) => write(a, b));
      expect(twice.filter((s) => first(s) !== "alike")).toEqual([]);
      const unlike = GROUPS.slice(1).map(([a], i) => write(a, GROUPS[i][0]));
      expect(unlike.filter((s) => !LETTER.test(first(s)))).toEqual([]);
    });

  for (const [where, pairs] of [["in a ring the same either way round", RINGS], ["with two end atoms alike", ENDS]] as const)
    it(`${where}: none, and a letter with one atom changed`, () => {
      expect(pairs.filter(([alike]) => first(alike) !== "alike")).toEqual([]);
      expect(pairs.filter(([, unlike]) => !LETTER.test(first(unlike)))).toEqual([]);
    });
});
