// A stereoisomer is asked for, and its conformers held to it, by how its centres stand to each other, not by which of them has a sense of its
// own: in the trans 1,3,5-trimethylcyclohexane (one methyl across from two) either of the two may be turned alone and the compound is the same,
// and both turned is the cis one. With only the third held, a search for the trans compound gave the cis one among its conformers. So of
// every stereoisomer of a structure: turned in any way, the centres that are not held leave it the compound it is.
import { describe, expect, it } from "vitest";
import { identityKey, type IdentityInput } from "../../../../lib/chem/identity";
import { isomersOf } from "../../../../lib/chem/isomers";
import { measured } from "../../../../testing/timeouts";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { blocksOf } from "./blocks3d";
import { asGiven, blocksRead } from "./menoIsomers";
import { elementsOf } from "./pageMirror";

const blockOf = (smiles: string) => {
  const m = drawnFromSmiles(smiles);
  return blocksOf(m, m.atoms.map((a) => a.id))[0];
};

/** How many ways of turning centres of `g` other than `held` make another compound of it. */
function turnedIntoAnother(g: IdentityInput, held: ReadonlySet<number>): number {
  const left = g.atoms.flatMap((a, i) => (a.tetra && !held.has(i) ? [i] : []));
  const here = identityKey(g);
  let another = 0;
  for (let way = 1; way < 2 ** left.length; way++) {
    const over = new Set(left.filter((_, k) => way & (1 << k)));
    const atoms = g.atoms.map((a, i) => (over.has(i) ? { ...a, tetra: { ...a.tetra!, volume: -a.tetra!.volume as 1 | -1 } } : a));
    if (identityKey({ ...g, atoms }) !== here) another++;
  }
  return another;
}

/** Each structure, how many stereoisomers it has, and how many centres each of them is held by, fewest first. */
const KNOWN: [string, string, number, number[]][] = [
  ["1,3,5-trimethylcyclohexane", "CC1CC(C)CC(C)C1", 2, [3, 3]],
  ["cyclohexane-1,3,5-triol", "OC1CC(O)CC(O)C1", 2, [3, 3]],
  ["1,2,3-trimethylcyclopropane", "CC1C(C)C1C", 2, [3, 3]],
  ["2,4,6-trimethyl-1,3,5-trithiane", "CC1SC(C)SC(C)S1", 2, [3, 3]],
  ["1,3,5-trithiane 1,3,5-trioxide", "O=S1CS(=O)CS(=O)C1", 2, [3, 3]],
  ["1,2,3-trimethyltriphosphirane", "CP1P(C)P1C", 2, [3, 3]],
  ["cyclopentane-1,2,3,4,5-pentol", "OC1C(O)C(O)C(O)C1O", 4, [5, 5, 5, 5]],
  ["1,3,5-tri(prop-1-enyl)cyclohexane", "CC=CC1CC(C=CC)CC(C=CC)C1", 12, [2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3]],
  // (the isopropyls' own CH says nothing)
  ["1,3,5-triisopropylcyclohexane", "CC(C)C1CC(C(C)C)CC(C(C)C)C1", 2, [3, 3]],
  ["inositol", "OC1C(O)C(O)C(O)C(O)C1O", 9, Array(9).fill(6)],
  ["1,4-dimethylcyclohexane", "CC1CCC(C)CC1", 2, [2, 2]],
  ["1,2,3,4-tetramethylcyclobutane", "CC1C(C)C(C)C1C", 4, [4, 4, 4, 4]],
  // (C3 only where C2 and C4 are unlike, a meso form's)
  ["pentane-2,3,4-triol", "CC(O)C(O)C(C)O", 4, [2, 2, 3, 3]],
  // (C4 only between an E and a Z)
  ["hepta-2,5-dien-4-ol", "CC=CC(O)C=CC", 4, [0, 0, 1, 1]],
  // (C5 only between two allenes of unlike hand)
  ["nona-2,3,6,7-tetraen-5-ol", "CC=C=CC(O)C=C=CC", 4, [0, 0, 1, 1]],
  ["2,6-dimethylspiro[3.3]heptane", "CC1CC2(C1)CC(C)C2", 2, [3, 3]],
  ["norbornan-2-ol", "OC1CC2CCC1C2", 4, [3, 3, 3, 3]],
  // (its bridgeheads turned are the same ones, by its two other bridges)
  ["bicyclo[2.2.2]octan-2-ol", "OC1CC2CCC1CC2", 2, [1, 1]],
];

describe("a stereoisomer is held by how its centres stand to each other", () => {
  it.each(KNOWN)("%s: no way of turning those not held is another compound, in what is asked for and in what a conformer is held to", (_, smiles, many, held) => {
    const block = blockOf(smiles);
    const read = blocksRead([block.molblock])!;
    const counted = isomersOf(read.input);
    if (!("isomers" in counted)) throw new Error("not counted");
    expect(counted.isomers).toHaveLength(many);
    const numbers = counted.isomers.map((isomer) => {
      const { configuration } = asGiven(read, [block.molblock], isomer);
      const asked = new Set(configuration.centres.map((c) => read.inputAt.indexOf(c.atom)));
      const kept = new Set(elementsOf(block.part, configuration)!.flatMap((x) => (x.place.of === "atom" ? [read.inputAt.indexOf(x.place.atoms[0])] : [])));
      expect([turnedIntoAnother(isomer.input, asked), turnedIntoAnother(isomer.input, kept)]).toEqual([0, 0]);
      return asked.size;
    });
    expect(numbers.sort((p, q) => p - q)).toEqual(held);
  }, measured(1500));
});
