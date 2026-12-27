// Which bonds are seen to break and to form as the one structure of a reaction becomes the other: worked out by hand, reaction by
// reaction, and the same however the second is drawn - as it is, turned half round or a quarter, or mirrored.
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { atomsShared } from "./atomsShared";
import { drawnFromSmiles } from "./smilesDrawn";

type Pairs = [number, number][];

/** The bonds that change: of the first those broken, of the second those made, each by its two atoms' places, an end at least one that both have. */
function changed(a: Model, b: Model): { broken: Pairs; made: Pairs } | null {
  const of = atomsShared(a, b);
  if (!of) return null;
  const back = a.atoms.map((_, i) => of.indexOf(i));
  const bondsOf = (m: Model): Pairs => m.bonds.map((x) => [m.atoms.findIndex((p) => p.id === x.a), m.atoms.findIndex((p) => p.id === x.b)].sort((x, y) => x - y) as [number, number]);
  const [A, B] = [bondsOf(a), bondsOf(b)];
  const without = (mine: Pairs, theirs: Pairs, to: readonly number[]) =>
    mine
      .filter(([i, j]) => (to[i] >= 0 || to[j] >= 0) && !theirs.some(([k, l]) => (k === to[i] && l === to[j]) || (k === to[j] && l === to[i])))
      .sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return { broken: without(A, B, back), made: without(B, A, of) };
}

const placed = (m: Model, at: (x: number, y: number) => [number, number]): Model => ({ ...m, atoms: m.atoms.map((p) => ({ ...p, x: at(p.x, p.y)[0], y: at(p.x, p.y)[1] })) });
const LAID: [string, (x: number, y: number) => [number, number]][] = [
  ["as it is", (x, y) => [x, y]],
  ["turned half round", (x, y) => [-x, -y]],
  ["turned a quarter", (x, y) => [-y, x]],
  ["mirrored", (x, y) => [-x, y]],
  ["mirrored the other way", (x, y) => [x, -y]],
];

const REACTIONS: [string, string, string, { broken: Pairs; made: Pairs }][] = [
  ["dihydrocoumarin by methanol", "O=C1CCc2ccccc2O1", "COC(=O)CCc1ccccc1O", { broken: [[1, 10]], made: [[1, 2]] }],
  ["dihydrocoumarin by water", "O=C1CCc2ccccc2O1", "OC(=O)CCc1ccccc1O", { broken: [[1, 10]], made: [[0, 1]] }],
  ["dihydrocoumarin closed", "OC(=O)CCc1ccccc1O", "O=C1CCc2ccccc2O1", { broken: [[0, 1]], made: [[1, 10]] }],
  ["phthalide by methanol", "O=C1OCc2ccccc12", "COC(=O)c1ccccc1CO", { broken: [[1, 2]], made: [[1, 2]] }],
  ["an acid to its ester, turned about", "OC(=O)Cc1ccccc1", "COC(=O)Cc1ccccc1", { broken: [], made: [[0, 1]] }],
  ["an ester made from its alcohol", "OCCc1ccccc1", "CC(=O)OCCc1ccccc1", { broken: [], made: [[1, 3]] }],
  ["an ester cut, to its alcohol", "CC(=O)OCCc1ccccc1", "OCCc1ccccc1", { broken: [[1, 3]], made: [] }],
  ["an ethyl ester made, the acid alone", "OC(=O)c1ccccc1", "CCOC(=O)c1ccccc1", { broken: [], made: [[1, 2]] }],
  ["an acetate of a phenol", "Oc1ccccc1C", "CC(=O)Oc1ccccc1C", { broken: [], made: [[1, 3]] }],
  ["an acid to its amide", "OC(=O)c1ccccc1C", "CCNC(=O)c1ccccc1C", { broken: [[0, 1]], made: [[2, 3]] }],
  ["an acid chloride to its amide", "ClC(=O)c1ccccc1C", "CCNC(=O)c1ccccc1C", { broken: [[0, 1]], made: [[2, 3]] }],
  ["an amino ester to its dipeptide", "NCC(=O)OC", "CC(N)C(=O)NCC(=O)OC", { broken: [], made: [[3, 5]] }],
  ["an amino acid to its dipeptide", "CC(N)C(=O)O", "CC(N)C(=O)NCC(=O)OC", { broken: [[3, 5]], made: [[3, 5]] }],
  ["butadiene, to its adduct with acrolein", "C=CC=C", "O=CC1CCC=CC1", { broken: [], made: [[2, 7], [3, 4]] }],
  ["cyclopentadiene, to its adduct with maleic anhydride", "C1C=CC=C1", "O=C1OC(=O)C2C1C1C=CC2C1", { broken: [], made: [[5, 10], [6, 7]] }],
  ["maleic anhydride, to its adduct with cyclopentadiene", "O=C1C=CC(=O)O1", "O=C1OC(=O)C2C1C1C=CC2C1", { broken: [], made: [[5, 10], [6, 7]] }],
  ["ethyl acetate, to ethyl acetoacetate", "CCOC(C)=O", "CCOC(=O)CC(C)=O", { broken: [], made: [[5, 6]] }],
  ["crotyl phenyl ether, its allyl turned round", "CC=CCOc1ccccc1", "C=CC(C)c1ccccc1O", { broken: [[3, 4]], made: [[2, 4]] }],
  ["allyl phenyl ether", "C=CCOc1ccccc1", "C=CCc1ccccc1O", { broken: [[2, 3]], made: [[2, 3]] }],
  ["dimethyl malonate, to its adduct with butenone", "COC(=O)CC(=O)OC", "COC(=O)C(CCC(C)=O)C(=O)OC", { broken: [], made: [[4, 5]] }],
  ["butenone, to its adduct with dimethyl malonate", "C=CC(C)=O", "COC(=O)C(CCC(C)=O)C(=O)OC", { broken: [], made: [[4, 5]] }],
  ["butenone by a thiol", "C=CC(C)=O", "CCSCCC(C)=O", { broken: [], made: [[2, 3]] }],
  ["a fluoronitrobenzene to its aniline", "O=[N+]([O-])c1ccc(F)cc1", "O=[N+]([O-])c1ccc(NCC)cc1", { broken: [[6, 7]], made: [[6, 7]] }],
  ["fluorobenzene by an amine", "Fc1ccccc1", "CCNc1ccccc1", { broken: [[0, 1]], made: [[2, 3]] }],
  ["a fluoronitrobenzene, ortho, the amine not drawn", "O=[N+]([O-])c1ccccc1F", "O=[N+]([O-])c1ccccc1NCC", { broken: [[8, 9]], made: [[8, 9]] }],
  ["a difluoronitrobenzene by methoxide, at its para F", "O=[N+]([O-])c1ccc(F)cc1F", "O=[N+]([O-])c1ccc(OC)cc1F", { broken: [[6, 7]], made: [[6, 7]] }],
  ["a silyl ether put on", "CC(O)CCO", "CC(O)CCO[Si](C)(C)C(C)(C)C", { broken: [], made: [[5, 6]] }],
  ["a silyl ether taken off", "CC(O)CCO[Si](C)(C)C(C)(C)C", "CC(O)CCO", { broken: [[5, 6]], made: [] }],
  ["a benzyl ether taken off", "Oc1ccccc1OCc1ccccc1", "Oc1ccccc1O", { broken: [[7, 8]], made: [] }],
  ["Boc on a diamine's one end", "NCCc1ccccc1N", "CC(C)(C)OC(=O)NCCc1ccccc1N", { broken: [], made: [[5, 7]] }],
  ["an acetonide taken off", "CC1COC(C)(C)O1", "CC(O)CO", { broken: [[3, 4], [4, 7]], made: [] }],
  ["an Fmoc-like carbamate taken off an aniline", "COC(=O)Nc1ccccc1C", "Nc1ccccc1C", { broken: [[2, 4]], made: [] }],
];

describe("the bonds of a reaction that are seen to change", () => {
  it.each(REACTIONS)("%s", (_, from, to, by) => {
    const [a, b] = [drawnFromSmiles(from), drawnFromSmiles(to)];
    expect(LAID.map(([how, at]) => [how, changed(a, placed(b, at))])).toEqual(LAID.map(([how]) => [how, by]));
  });

  it("acrolein, to its adduct with butadiene: the bonds beside its double bond; where it lies on the ring's other side, it stays there", () => {
    const [a, b] = [drawnFromSmiles("C=CC=O"), drawnFromSmiles("O=CC1CCC=CC1")];
    for (const [how, at] of LAID.slice(1)) expect([how, changed(a, placed(b, at))]).toEqual([how, { broken: [], made: [[2, 7], [3, 4]] }]);
    expect(changed(a, b)).toEqual({ broken: [], made: [[2, 3], [6, 7]] });
  });

  it("an atom map wins: a phenol's lactone said to open beside its ring opens there", () => {
    const [a, b] = [drawnFromSmiles("O=C1CCc2ccccc2O1"), drawnFromSmiles("OC(=O)CCc1ccccc1O")];
    // (the O of the ring said to be the acid's)
    const said = new Map([[10, 0], [1, 1], [0, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10]].map(([i, j]) => [b.atoms[j].id, a.atoms[i].id]));
    expect(atomsShared(a, b, said)).toEqual([10, 1, 0, 2, 3, 4, 5, 6, 7, 8, 9, -1]);
  });
});
