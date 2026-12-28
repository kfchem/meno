import { describe, expect, it, vi } from "vitest";
import { MENO } from "../../../../lib/chem/style";
import { identity } from "../../../../lib/chem/identity";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import type { ChemClient } from "../../../../lib/roles/client";
import { identityOfDrawn } from "./identityOf";
import { noPlugin, seedIn3d } from "./testdata/flatSeed";
import { configurationOf, molblockOf, polygon } from "./testdata/givenPictures";

/**
 * Every route that lays out a plugin's drawing passes the configuration the plugin sent beside it (backlog 106 B): a step's
 * stereoisomers. The plugin stood in for: a ring-36 lactone's polygon, whose centre its picture cannot state, and the field naming it. A
 * typed SMILES, a molecule in 3D and a step's structures made as SMILES are read and drawn by Meno itself, each centre as the SMILES
 * writes it or its places have it, no plugin asked.
 */

const LACTONE = "C[C@@H]1CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC(=O)O1";
const MIRROR = "C[C@H]1CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC(=O)O1";
const BLOCK = molblockOf(polygon(LACTONE));
const own = (smiles: string) => identity(smilesInput(smiles)).text;

/** A plugin that answers `op` with the block and `configuration`, and nothing else. */
function plugin(op: string, answer: (args: Record<string, unknown>) => unknown): ChemClient {
  return { request: async (asked: string, args: Record<string, unknown>) => (asked === op ? answer(args) : Promise.reject(new Error(`no ${asked} here`))) } as unknown as ChemClient;
}

let smilesPlugin: ChemClient;
vi.mock("../../../../lib/roles/worker", async (actual) => ({ ...(await actual<typeof import("../../../../lib/roles/worker")>()), chemWorker: async () => smilesPlugin }));

describe("a typed SMILES (structureFromSmiles)", () => {
  it("is read and drawn by Meno itself, no plugin asked: the ring-36 lactone and its mirror image each its own SMILES", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    smilesPlugin = plugin("none", () => null);
    for (const smiles of [LACTONE, MIRROR]) {
      const drawn = await structureFromSmiles(smiles, MENO);
      expect(drawn.asCame, smiles).toBeUndefined();
      expect(identityOfDrawn(drawn).text, smiles).toBe(own(smiles));
    }
  }, 60000);
});

describe("a formula drawn of a molecule in 3D (formulaOf)", () => {
  it("is laid out from the configuration its places have, no plugin asked", async () => {
    const { formulaOf } = await import("./make3d");
    for (const smiles of [LACTONE, MIRROR]) {
      const { model } = await formulaOf(noPlugin, seedIn3d(smiles), 0, MENO);
      expect(identityOfDrawn(model).text, smiles).toBe(own(smiles));
    }
  }, 60000);
});

describe("a step's structures", () => {
  it("made as drawings (madeDrawn): each laid out from its own field, the second's from the second", async () => {
    const { madeDrawn } = await import("./fromSmiles");
    const drawn = await madeDrawn({ made: [BLOCK, BLOCK], configurations: [configurationOf(LACTONE), configurationOf(MIRROR)] }, MENO);
    expect(drawn.map((d) => identityOfDrawn(d).text)).toEqual([own(LACTONE), own(MIRROR)]);
  }, 60000);

  it("made as SMILES (smilesMadeDrawn): read and drawn by Meno itself, as a SMILES pasted is", async () => {
    const { smilesMadeDrawn } = await import("./fromSmiles");
    smilesPlugin = plugin("none", () => null);
    for (const smiles of [LACTONE, MIRROR]) {
      const drawn = await smilesMadeDrawn(smiles, MENO);
      expect(identityOfDrawn(drawn).text, smiles).toBe(own(smiles));
    }
  }, 60000);
});

