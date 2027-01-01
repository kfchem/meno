// A structure drawn with its metal on one face of a ring, made in 3D by a plugin that gives both: what goes on the page has the face drawn.
import { describe, expect, it, vi } from "vitest";
import { type ChemClient, ChemRefusal } from "../../../../lib/roles/client";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { facesShown } from "./facesDrawn";
import { FACE_ROW } from "./facesMade";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { conformersGrowing, conformersOf } from "./make3d";
import { blockOf } from "./blocks3d";
import { answerOf, frameOf, handsIn } from "./testdata/madeIn3d";
import { inEachRing, josiphos, mirrored, pair } from "./testdata/planarChiral";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
/** No ring drawn with an edge in front, nor in depth. */
const flat = (m: Model): Model => ({ atoms: m.atoms.map(({ z: _z, ...a }) => a), bonds: m.bonds.map(({ display: _d, narrow: _n, ...b }) => b) }) as Model;
const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
type Hand = 1 | -1;
/** A plugin that gives, request by request, frames of these hands - and what it was asked. */
const giving = (m: Model, rounds: Hand[][][]) => {
  const asked: unknown[] = [];
  const chem = {
    request: async (_op: string, args: unknown) => {
      const hands = rounds[Math.min(asked.length, rounds.length - 1)];
      asked.push(args);
      return { isomers: [answerOf(m, hands.map((h, k) => frameOf(m, h, 10 * asked.length + k)))] };
    },
  } as unknown as ChemClient;
  return { chem, asked };
};
const MIXED: Hand[][] = [[-1], [-1], [1], [1], [-1], [1], [-1], [-1]];
const row = (c: { how?: { label: string; text: string }[] }) => c.how!.filter((h) => h.label === FACE_ROW).map((h) => h.text);
const ROUNDS = { window: 3, first: 8, most: 24 };

describe("made in 3D with the metal on the face of the ring it is drawn on", () => {
  it("both hands of 2-methylferrocenecarbaldehyde: every conformer the drawn one, the mirror images among them reflected, each with its energy", async () => {
    const one = await placed(pair("Fe", "@", "@@"));
    const senses = [];
    for (const m of [one, mirrored(one)]) {
      senses.push(facesShown(m)[0].sense);
      const [c] = await conformersOf(giving(m, [MIXED]).chem, stereo, blockOf(m), "one", {}, 8);
      expect(c.frames).toHaveLength(8);
      expect(c.frames.map((f) => handsIn(m, f)[0])).toEqual(Array(8).fill(1));
      expect(c.energies).toHaveLength(8);
      expect(row(c)).toEqual(["3 of 8 made with the metal on the face drawn; 5 as the mirror image: reflected"]);
    }
    expect(senses[0]).toBe(-senses[1]);
  });

  it("Josiphos, whose centre has a hand too: those with the metal on the other face set aside, never reflected", async () => {
    for (const [centre, plane] of [["@", "@"], ["@", "@@"], ["@@", "@"], ["@@", "@@"]]) {
      const m = await placed(josiphos(centre, plane));
      const { chem } = giving(m, [MIXED]);
      const [c] = await conformersOf(chem, stereo, blockOf(m), "one", {}, 8);
      expect(c.frames.map((f) => handsIn(m, f)[0])).toEqual([1, 1, 1]);
      // (each as it was given, with its own energy: the third, fourth and sixth)
      expect(c.energies!.map((e) => Math.round((e - c.energies![0]) * 1e4))).toEqual([0, 1, 3]);
      expect(row(c)).toEqual(["3 of 8 made with the metal on the face drawn; 5 on another face: set aside"]);
    }
  }, measured(1900));

  it("a hand in each ring: both as drawn, or both the other and reflected; one of the two set aside", async () => {
    const m = await placed(inEachRing("@", "@"));
    const [c] = await conformersOf(giving(m, [[[1, 1], [1, -1], [-1, -1], [-1, 1]]]).chem, stereo, blockOf(m), "one", {}, 4);
    expect(c.frames.map((f) => handsIn(m, f))).toEqual([[1, 1], [1, 1]]);
    expect(row(c)).toEqual(["1 of 4 made with the metal on the face drawn; 1 as the mirror image: reflected; 2 on another face: set aside"]);
  });

  it("none with the drawn face: refused in plain words, asked once or in rounds, and as its search goes on", async () => {
    const m = await placed(josiphos("@", "@"));
    const why = "none of the conformers made has the metal on the face of the ring it is drawn on";
    await expect(conformersOf(giving(m, [[[-1], [-1]]]).chem, stereo, blockOf(m), "one", {}, 2)).rejects.toThrow(why);
    const inRounds = giving(m, [[[-1], [-1]]]);
    await expect(conformersOf(inRounds.chem, stereo, blockOf(m), "one", {}, null, ROUNDS)).rejects.toThrow(why);
    // (every round asked before it is said)
    expect(inRounds.asked).toHaveLength(3);
    const growing = giving(m, [[[-1], [-1]]]);
    await expect(conformersGrowing(growing.chem, stereo, blockOf(m), "one", {}, { calculations: { cores: null, coresAll: false } } as never, ROUNDS, () => false)).rejects.toThrow(why);
    expect(growing.asked).toHaveLength(3);
    // (no refusal of the plugin's, whose words are not shown)
    await conformersOf(giving(m, [[[-1]]]).chem, stereo, blockOf(m), "one", {}, 1).catch((e: unknown) => expect(e).not.toBeInstanceOf(ChemRefusal));
  });

  it("in rounds: only those kept are judged and counted, and one round with none of them is no end", async () => {
    const m = await placed(josiphos("@", "@"));
    const { chem, asked } = giving(m, [[[-1], [-1]], [[1], [-1]], [[-1], [1]]]);
    const [c] = await conformersOf(chem, stereo, blockOf(m), "one", {}, null, ROUNDS);
    expect(asked).toHaveLength(3);
    expect(c.frames).toHaveLength(2);
    expect(c.frames.every((f) => handsIn(m, f)[0] === 1)).toBe(true);
    const growth = await conformersGrowing(giving(m, [[[-1], [-1]], [[1], [-1]], [[-1], [1]]]).chem, stereo, blockOf(m), "one", {}, { calculations: { cores: null, coresAll: false } } as never, ROUNDS, () => false);
    expect(growth.first[0].frames.map((f) => handsIn(m, f)[0])).toEqual([1]);
    let last = growth.first[0];
    await growth.rest((_, grown) => (last = grown));
    expect(last.frames.map((f) => handsIn(m, f)[0])).toEqual([1, 1]);
  });

  it("a ring drawn flat, or with like groups: every conformer as it came, and nothing said", async () => {
    const drawn = await placed(pair("Fe", "@", "@@"));
    const like = await placed(pair("Fe").replace("(C)", "(C=O)"));
    // (the flat one's atoms are the drawn one's, in its order)
    for (const [m, frames] of [[flat(drawn), MIXED.map((h, k) => frameOf(drawn, h, k))], [like, MIXED.map((_, k) => frameOf(like, [], k))]] as [Model, number[][]][]) {
      expect(facesShown(m)).toEqual([]);
      const chem = { request: async () => ({ isomers: [answerOf(m, frames)] }) } as unknown as ChemClient;
      const [c] = await conformersOf(chem, stereo, blockOf(m), "one", {}, 8);
      expect(c.frames).toHaveLength(8);
      expect(row(c)).toEqual([]);
    }
  });
});
