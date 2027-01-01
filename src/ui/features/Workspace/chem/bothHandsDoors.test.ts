// A name that says both hands (DL-, rac-: P-93.1.3) or one or the other (trans- alone, rel-: P-93.1.2.1), and a SMILES with that said
// in the block after it, through each door of the page: what is put down is drawn in that group, and what is taken from it says it again.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { writeClipboard } from "../../../../lib/clipboard";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { planStructure } from "../conversation/change";
import { emptyWorkspaceDocument } from "../document";
import { seenDrawingSvg } from "../exportMade";
import { enterDoes, fieldReadings, fieldRows, nameReadings, readSmiles, withNames } from "../quickAddSmiles";
import type { Model } from "../store/types";
import { wordsForField } from "../utils/drawWords";
import { smilesListIn } from "../utils/smilesList";
import { smilesListDrawn } from "../utils/smilesListDrawn";

import { smilesToCopy } from "./drawnSmiles";
import { structureOnClipboard } from "./fromClipboard";
import { smilesArriving } from "./fromSmiles";
import { namesOfDrawn } from "./namesOfDrawn";
import { namesListed } from "./namesTyped";
import { namesRead, patternFound } from "./patternOff";
import "../../../../testing/cleaningThere";

// (no plugin at hand: a name is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", async (original) => ({
  ...(await original<typeof import("../../../../lib/roles/worker")>()),
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));
// (a paste waits 300 ms for a name to be read: the words of names are made before, as in a worker that has started)
beforeAll(async () => void (await namesRead(["ethane"])));

const style = styleOf(DEFAULT_STYLE_CHOICE);
const groups = (m: Pick<Model, "atoms"> | null | undefined) => m?.atoms.flatMap((a) => (a.stereoGroup ? [`${a.stereoGroup.kind}${a.stereoGroup.n}`] : [])).join(" ");
const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];
const pasted = async (text: string) => {
  await writeClipboard([{ flavor: "text", text }]);
  return groups(await structureOnClipboard(style));
};

/** The name; the groups it is drawn with; its SMILES by hand, each centre's atom counted from 0; what Copy as name gives. */
const NAMES: [string, string, string, string | null][] = [
  // (N0 C1 C2 C3: the centre is atom 1)
  ["DL-alanine", "and1", "N[C@@H](C)C(=O)O |&1:1|", "DL-alanine"],
  // (both OH on opposite sides of the ring: 1R,2R or 1S,2S)
  ["trans-cyclohexane-1,2-diol", "or1 or1", "[C@H]1([C@H](CCCC1)O)O |o1:0,1|", "rel-(1R,2R)-cyclohexane-1,2-diol"],
  // (the acid's centre alone differs between its hands; the base is its own mirror image, and its places are not said in a name by R and S yet)
  ["atropine", "and1", "C([C@H](CO)C1=CC=CC=C1)(=O)O[C@H]1C[C@H]2CC[C@@H](C1)N2C |&1:1|", null],
];

describe.each(NAMES)("%s", (name, drawn, smiles, copied) => {
  it("typed in the field: its row, the row's picture, Enter, and the same by the words of a text", async () => {
    for (const typed of [name, wordsForField(` ${name}\n`)]) {
      const [read] = await namesRead([typed], undefined, 8);
      const { readings, group } = withNames(fieldReadings(typed, true, { on: "point", draw: () => {} }), nameReadings(typed, read));
      const rows = fieldRows(readings, false, group);
      expect([rows.first, enterDoes(rows, 0, false, group), readings[0]]).toMatchObject([0, "name", { smiles }]);
    }
    let put: Model | undefined;
    expect(await readSmiles(smiles, async (s) => void (put = await smilesArriving(s, style, "refuse")), "a plugin")).toBeNull();
    expect(groups(put)).toBe(drawn);
    // (the row's picture says it in words, as the page does)
    const words = (await seenDrawingSvg(put!, { aromaticEnabled: false, aromaticRings: [] }, style)).replace(/<[^>]*>/g, "");
    expect(words).toContain(drawn.startsWith("and") ? "and enantiomer" : "or enantiomer");
  });

  it("pasted, alone and in a list whose rows are placed", async () => {
    expect(await pasted(name)).toBe(drawn);
    const list = (await namesListed(`ethanol\n${name}`))!;
    expect(list.rows.map((r) => r.smiles)).toEqual([expect.any(String), smiles]);
    const placed = await smilesListDrawn(list.rows, style, new AbortController().signal);
    expect(JSON.stringify(placed).match(/"stereoGroup"/g)).toHaveLength(drawn.split(" ").length);
  });

  it("its SMILES with the block after a space: typed, pasted, in a list and in a table", async () => {
    expect(fieldReadings(smiles, true, { on: "point", draw: () => {} })).toMatchObject({ refused: null, readings: [{ as: "smiles", typed: smiles }] });
    expect(await pasted(smiles)).toBe(drawn);
    const named = (text: string) => smilesListIn(text)?.rows.map((r) => [r.smiles, r.name]);
    expect(named(`${smiles} mine\nCCO`)).toEqual([[smiles, "mine"], ["CCO", ""]]);
    expect(named(`Name\tSMILES\nmine\t${smiles}\nother\tCCO`)).toEqual([[smiles, "mine"], ["CCO", "other"]]);
    expect(named(`Name,SMILES\nmine,"${smiles}"\nother,CCO`)).toEqual([[smiles, "mine"], ["CCO", "other"]]);
    // (no pattern: a SMARTS has no such words after it, and none is looked for without them)
    await expect(patternFound(smiles, { model: { atoms: [], bonds: [] }, molecules3d: [] })).rejects.toThrow("a SMARTS has none");
  });

  it("put on the page in a conversation", async () => {
    const put = await planStructure(emptyWorkspaceDocument(), ROOMY, smiles);
    expect(put.ok ? groups(put.plan) : put.why).toBe(drawn);
  });

  it("taken from the page again: as SMILES, and as a name or none, never one hand's", async () => {
    const put = await smilesArriving(smiles, style);
    expect(smilesToCopy(put)).toEqual({ smiles, left: [] });
    const names = await namesOfDrawn(put);
    if (copied === null) expect(names).toHaveProperty("why");
    else {
      expect(names).toHaveProperty("text", copied);
      // (and the name copied is the same compound: read again, the same group)
      const [again] = await namesRead([copied]);
      expect(groups(await smilesArriving("readings" in again ? again.readings[0].smiles : "", style))).toBe(drawn);
      for (const n of "each" in names && names.each ? names.each : []) expect(n.name).toMatch(/^(DL|rac|rel)-/);
    }
  });
});
