/**
 * Each stereoisomer asked for is the one given, from a plugin that keeps its answers by the block alone and takes a wavy bond over what is
 * given (./testdata/keepingPlugin): what *Stereoisomers* makes and offers to choose from, what a 3D structure is made of, and what a
 * search of conformers is asked - each against stereoisomers written by hand as SMILES, compared by Meno's identity.
 */
import { describe, expect, it } from "vitest";
import { identityKey } from "../../../../lib/chem/identity";
import type { IsomerConfiguration } from "../../../../lib/chem/stereoOpen";
import { chemMolblock } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { ASK } from "../workflow/asked";
import { optionsOf } from "../workflow/kinds";
import { stereoisomersAnswer } from "../workflow/stereoisomers";
import { STEREO_OPTIONS } from "../workflow/stereoOptions";
import { searchedFor } from "./make3d";
import { blocksRead } from "./menoIsomers";
import { isomersToMake, openStereo, stereoisomersOf } from "./openStereo";
import { withConfiguration } from "./pageMirror";
import { drawnFromSmiles } from "./testdata/identityCases";
import { keepingPlugin } from "./testdata/keepingPlugin";

/** `smiles` drawn, with its bonds of `marks`, each by the places of its two atoms, wavy - or crossed, a double one. */
function drawn(smiles: string, marks: readonly (readonly [number, number])[] = []): string {
  const model = drawnFromSmiles(smiles) as Model;
  const id = (k: number) => model.atoms[k].id;
  const bonds = model.bonds.map((b) => {
    const marked = marks.some(([p, q]) => (b.a === id(p) && b.b === id(q)) || (b.a === id(q) && b.b === id(p)));
    return marked ? { ...b, stereo: b.order === 2 ? ("either" as const) : ("wavy" as const) } : b;
  });
  const block = chemMolblock({ ...model, bonds });
  expect(block.match(/ CFG=2/g)?.length ?? 0, smiles).toBe(marks.length);
  return block;
}
const keyOf = (smiles: string) => identityKey(blocksRead([chemMolblock(drawnFromSmiles(smiles))])!.input);
/** The structure of `block` with `c`, by its identity. */
const madeKey = (block: string, c: IsomerConfiguration) => identityKey(withConfiguration(blocksRead([block])!.input, c)!);

const BUTENOIC = ["C/C=C/C(=O)O", "C/C=C\\C(=O)O"];
const PENTENOL = ["C/C=C/[C@H](O)C", "C/C=C/[C@@H](O)C", "C/C=C\\[C@H](O)C", "C/C=C\\[C@@H](O)C"];
const SORBIC = ["C/C=C/C=C/C(=O)O", "C/C=C/C=C\\C(=O)O", "C/C=C\\C=C/C(=O)O", "C/C=C\\C=C\\C(=O)O"];
const ROWS: [name: string, smiles: string, marks: [number, number][], each: string[]][] = [
  ["but-2-ene", "CC=CC", [], ["C/C=C/C", "C/C=C\\C"]],
  ["but-2-enoic acid", "CC=CC(=O)O", [], BUTENOIC],
  ["but-2-enoic acid, its CH3 on a wavy bond", "C/C=C/C(=O)O", [[0, 1]], BUTENOIC],
  ["but-2-enoic acid, its COOH on a wavy bond", "C/C=C\\C(=O)O", [[2, 3]], BUTENOIC],
  ["but-2-enoic acid, its double bond crossed", "C/C=C/C(=O)O", [[1, 2]], BUTENOIC],
  ["stilbene", "C(=Cc1ccccc1)c1ccccc1", [], ["c1ccccc1/C=C/c1ccccc1", "c1ccccc1/C=C\\c1ccccc1"]],
  ["1-phenylpropene", "CC=Cc1ccccc1", [], ["C/C=C/c1ccccc1", "C/C=C\\c1ccccc1"]],
  ["hexa-2,4-dienoic acid", "CC=CC=CC(=O)O", [], SORBIC],
  ["hexa-2,4-dienoic acid, a wavy bond between its double bonds", "C/C=C/C=C/C(=O)O", [[2, 3]], SORBIC],
  ["pent-3-en-2-ol", "CC=CC(O)C", [], PENTENOL],
  ["pent-3-en-2-ol, a wavy bond to its OH and one to its CH3", "C/C=C/C(O)C", [[3, 4], [0, 1]], PENTENOL],
  ["pent-3-en-2-ol, one wavy bond between its centre and its double bond", "C/C=C/C(O)C", [[2, 3]], PENTENOL],
  ["butan-2-ol, its OH on a wavy bond", "CC(O)CC", [[1, 2]], ["C[C@H](O)CC", "C[C@@H](O)CC"]],
  ["3,7-dimethylocta-2,6-dien-1-ol, its CH2OH on a wavy bond", "CC(C)=CCC/C(C)=C/CO", [[8, 9]], ["CC(C)=CCC/C(C)=C/CO", "CC(C)=CCC/C(C)=C\\CO"]],
  ["cyclooctene", "C1CCCC=CCC1", [[4, 5]], ["C1CCC/C=C/CC1", "C1CCC/C=C\\CC1"]],
  ["acetaldehyde oxime", "CC=NO", [], ["C/C=N/O", "C/C=N\\O"]],
  ["acetophenone oxime", "CC(=NO)c1ccccc1", [[1, 2]], ["C/C(=N/O)c1ccccc1", "C/C(=N\\O)c1ccccc1"]],
];
const EVERY = optionsOf(STEREO_OPTIONS, {});
const sorted = (keys: readonly string[]) => [...keys].sort();

describe("each stereoisomer asked for, of a plugin that keeps its answers by the block alone", () => {
  for (const [name, smiles, marks, each] of ROWS) {
    const block = drawn(smiles, marks);
    const byHand = sorted(each.map(keyOf));

    it(`${name}: each of its ${each.length} once from Stereoisomers, the same to choose from, whichever was asked first`, async () => {
      expect(new Set(byHand).size).toBe(each.length);
      const { chem } = keepingPlugin();
      for (const options of [EVERY, { ...EVERY, open: ASK }, EVERY]) {
        const got = await stereoisomersAnswer(chem, [block], options, "Sketchkit");
        const every = "ask" in got ? got.made : got;
        if (!("made" in every)) throw new Error(JSON.stringify(got));
        expect(sorted(every.configurations!.map((c) => madeKey(block, c!)))).toEqual(byHand);
        // (each a drawing of its own, named as the drawing asked about is)
        expect(new Set(every.made).size).toBe(each.length);
        expect(every.made.map((b) => b.split("\n")[0])).toEqual(every.made.map(() => block.split("\n")[0]));
        if ("ask" in got) expect(new Set((got.ask as { choices: string[] }).choices).size).toBe(each.length);
      }
    });

    it(`${name}: a 3D structure of each, its conformers asked for as that one`, async () => {
      const { chem } = keepingPlugin();
      const to = await isomersToMake(chem, block, undefined, "all");
      expect(sorted(to.isomers.map((c) => madeKey(block, c)))).toEqual(byHand);
      for (const isomers of [to.isomers, ...to.isomers.map((c) => [c])]) {
        const { isomers: got } = (await chem.request("conformers", searchedFor(block, isomers))) as unknown as { isomers: { taken: IsomerConfiguration }[] };
        expect(got.map((c) => madeKey(block, c.taken))).toEqual(isomers.map((c) => madeKey(block, c)));
      }
    });
  }

  it("cycloheptene: Z alone, and nothing asked of the plugin", async () => {
    const { chem, asked } = keepingPlugin();
    expect(await stereoisomersAnswer(chem, [drawn("C1CCC=CCC1")], EVERY, "Sketchkit")).toEqual({ as: "drawn" });
    expect(asked).toEqual([]);
  });

  for (const [name, block] of [["", drawn("CC=CC=CC(=O)O")], [", a wavy bond between them", drawn("C/C=C/C=C/C(=O)O", [[2, 3]])], [", its COOH on a wavy bond", drawn("C/C=C/C=C/C(=O)O", [[1, 2], [4, 5]])]] as const) {
    it(`one of two double bonds given by a 3D structure made before, the other left open${name}: both of the other, with the one given`, async () => {
      const { chem } = keepingPlugin();
      const open = await openStereo(null, [block]);
      for (const cis of [true, false, true]) {
        const configured = { centres: [], doubles: [{ bond: 1, ends: [0, 3] as [number, number], cis }], groups: [] };
        const made = await stereoisomersOf(chem, [block], { ...open, configured }, { most: 32, drawings: true });
        if (!("isomers" in made)) throw new Error(JSON.stringify(made));
        expect(sorted(made.isomers.map((i) => madeKey(block, i.configured)))).toEqual(sorted((cis ? SORBIC.slice(2) : SORBIC.slice(0, 2)).map(keyOf)));
        expect(made.isomers.map((i) => i.molblock!.split("\n")[0])).toEqual(["", ""]);
      }
    });
  }

  it("gives none of them, and says so, where one still comes back as another or with its stereo left open", async () => {
    const block = drawn("CC=CC");
    const { chem } = keepingPlugin();
    const answering = (turn: (c: IsomerConfiguration) => IsomerConfiguration) =>
      ({
        request: async (op: "stereoisomers", args: never) => {
          const got = (await chem.request(op, args)) as { isomers: { configured: IsomerConfiguration }[] };
          return { ...got, isomers: got.isomers.map((i) => ({ ...i, configured: turn(i.configured) })) };
        },
      }) as unknown as typeof chem;
    const allZ = answering((c) => ({ ...c, doubles: c.doubles.map((d) => ({ ...d, cis: true })) }));
    const said = (n: number) => ({ aside: `${n} of its 2 stereoisomers came back as another one, or still open`, kind: "another stereoisomer" });
    expect(await stereoisomersAnswer(allZ, [block], EVERY, "Sketchkit")).toEqual(said(1));
    expect(await stereoisomersAnswer(answering(() => ({ centres: [], doubles: [] })), [block], EVERY, "Sketchkit")).toEqual(said(2));
    // (a 3D structure takes from it only that each can be made: which each is, is Meno's)
    expect((await isomersToMake(allZ, block, undefined, "all")).isomers.map((c) => c.doubles.map((d) => d.cis)).sort()).toEqual([[false], [true]]);
    // (and one that turns what a 3D structure made before gives is not taken)
    const diene = drawn("CC=CC=CC(=O)O");
    const open = await openStereo(null, [diene]);
    const configured = { centres: [], doubles: [{ bond: 1, ends: [0, 3] as [number, number], cis: false }], groups: [] };
    expect(await stereoisomersOf(allZ, [diene], { ...open, configured }, { most: 32 })).toEqual({ another: 2, of: 2 });
  });
});
