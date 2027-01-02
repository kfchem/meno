/** What a name says both hands of, or one hand or the other (P-93.1.3 rac and rel, P-91.2.1.2.1 cis and trans, P-103.1.3.1 DL), comes along to the whole compound, and names the centres that must turn. Structures worked out by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityGroup } from "../identity";
import { leastGroups } from "./leastGroups";
import { readName } from "./read";

const GLC = "[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O";
const or = (...atoms: number[]): IdentityGroup => ({ kind: "or", atoms });
const and = (...atoms: number[]): IdentityGroup => ({ kind: "and", atoms });
/** Name, structure, its groups by place in that line, and how many centres each group names. */
const SAID: readonly (readonly [string, string, readonly IdentityGroup[], readonly number[]])[] = [
  ["trans-2-hydroxycyclohexyl beta-D-glucopyranoside", `O[C@@H]1CCCC[C@H]1O${GLC}`, [or(1, 6)], [2]],
  ["trans-2-(beta-D-glucopyranosyloxy)cyclohexan-1-ol", `O[C@@H]1CCCC[C@H]1O${GLC}`, [or(1, 6)], [2]],
  ["rac-(2R)-2-hydroxypropyl beta-D-glucopyranoside", `C[C@@H](O)CO${GLC}`, [and(1)], [1]],
  ["trans-4-hydroxycyclohexyl beta-D-glucopyranoside", `O[C@H]1CC[C@@H](CC1)O${GLC}`, [], []],
  ["methyl 2,3-bis-O-[rac-(2R)-2-hydroxypropyl]-beta-D-glucopyranoside", "CO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](OC[C@@H](C)O)[C@H]1OC[C@@H](C)O", [and(12), and(18)], [1, 1]],
  ["trans-2-[(2S)-2-hydroxypropyl]cyclohexan-1-ol", "O[C@@H]1CCCC[C@H]1C[C@H](C)O", [or(1, 6)], [2]],
  ["(2S)-2-hydroxypropyl DL-lactate", "C[C@H](O)C(=O)OC[C@H](C)O", [and(1)], [1]],
  ["(1R)-trans-2-methylcyclohexan-1-ol", "O[C@@H]1CCCC[C@H]1C", [], []],
  ["rac-(1R,2R)-cyclohexane-1,2-diol", "O[C@@H]1CCCC[C@H]1O", [and(1, 6)], [2]],
];

describe("both hands, and one hand or the other", () => {
  for (const [name, smiles, groups, sizes] of SAID) {
    it(name, () => {
      const read = readName(name);
      if ("stopped" in read) throw new Error(read.stopped.said);
      const [{ input, identity: text }] = read.readings;
      expect(text).toBe(identity({ ...smilesInput(smiles), ...(groups.length ? { groups } : {}) }).text);
      expect(identity(input).text).toBe(text);
      expect((input.groups ?? []).map((g) => g.atoms.length)).toEqual(sizes);
    });
  }
  it("atropine's group is the carbon of its acid alone, for its tropane is its own mirror image", () => {
    const read = readName("atropine");
    if ("stopped" in read) throw new Error(read.stopped.said);
    const [{ input, identity: text }] = read.readings;
    expect(input.groups).toEqual([{ kind: "and", atoms: [expect.any(Number)] }]);
    const at = input.groups![0].atoms[0];
    const beside = input.bonds.flatMap((b) => (b.a === at ? [b.b] : b.b === at ? [b.a] : []));
    expect(beside.some((c) => input.bonds.some((b) => b.order === 2 && (b.a === c || b.b === c) && (input.atoms[b.a].el === "O" || input.atoms[b.b].el === "O")))).toBe(true);
    expect(identity({ ...input, groups: [{ kind: "and", atoms: input.atoms.flatMap((a, i) => (a.tetra ? [i] : [])) }] }).text).toBe(text);
  });
  it("a group whose turning gives the same compound is none", () => {
    const meso = smilesInput("O[C@@H]1CCCC[C@@H]1O");
    expect(leastGroups({ ...meso, groups: [or(1, 6)] }).groups).toBeUndefined();
  });
  for (const name of ["cis-(1R,2R)-2-methylcyclohexan-1-ol", "cis-(2E)-but-2-ene"]) {
    it(`${name} is refused`, () => {
      const read = readName(name);
      expect("stopped" in read ? read.stopped.said : read.readings.map((r) => r.smiles)).toMatch(/and cis at 2 do not go together/);
    });
  }
});
