// Which face of a ring its metal is on: read from the drawing, given by a SMILES, kept by Clean-up and by Turn over.
import { describe, expect, it, vi } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { nextFree } from "./pieces";
import { facesDrawn } from "./facesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { apart, same } from "./testdata/oneDrawing";
import { CASES, CP, hands, inEachRing, josiphos, mirrored, pair, turned } from "./testdata/planarChiral";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const pageOf = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
};
const cleaned = async (m: Model) => {
  const store = pageOf(m);
  await cleanUp(store);
  return store.getState().model;
};
const turnedOver = (m: Model, axis: "vertical" | "horizontal") => {
  const store = pageOf(m);
  store.getState().turnOver(new Set(m.atoms.map((a) => a.id)), axis);
  return store.getState().model;
};
describe("the face of a ring its metal is on", () => {
  for (const [name, smiles, unlike] of CASES)
    it(`is kept, as drawn, mirrored, turned and turned over: ${name}`, async () => {
      const P = await placed(smiles);
      expect(facesDrawn(P).map((f) => f.sense != null)).toEqual(Array(unlike).fill(true));
      expect(hands(mirrored(P))).not.toBe(hands(P));
      for (const way of ["vertical", "horizontal"] as const) expect(hands(turnedOver(P, way))).toBe(hands(P));
      for (const m of [P, mirrored(P), turnedOver(P, "vertical"), turned(P, 90), turned(P, 180), turned(mirrored(P), 90), turned(mirrored(P), 180)]) {
        const once = await cleaned(m);
        const twice = await cleaned(once);
        expect([hands(once), hands(twice)]).toEqual([hands(m), hands(m)]);
        expect(same(apart(once, twice))).toBe(true);
      }
    }, 120_000);

  it("is the one a SMILES gives by its marks at the ring: both hands of a pair, Josiphos's four, a pair and a meso form", async () => {
    // (worked out by hand: `O=C[C@]12`, seen from the CHO's carbon, has the ring's other substituted atom, the iron and the next CH against
    //  the clock, so that from the iron the ring runs from it to that CH with the clock)
    expect([hands(await placed(pair("Fe", "@", "@@"))), hands(await placed(pair("Fe", "@@", "@")))]).toEqual(["3-", "3+"]);
    const four = await Promise.all([["@", "@"], ["@", "@@"], ["@@", "@"], ["@@", "@@"]].map(async ([c, p]) => hands(await placed(josiphos(c, p)))));
    expect(new Set(four).size).toBe(4);
    const each = await Promise.all([["@", "@"], ["@", "@@"], ["@@", "@@"]].map(async ([p, q]) => hands(await placed(inEachRing(p, q)))));
    expect(each).toEqual(["1- 10-", "1- 10+", "1+ 10+"]);
  }, 120_000);

  it("is none where the groups are alike, and not made up for a ring drawn flat", async () => {
    const alike = [`C[C]12[CH]3[CH]4[CH]5[C]1(C)[Fe]23451678${CP}`, "[Fe]%12%13%14%15%16%22%23%24%25%26.[C]%11%12(C)[CH]%13[CH]%14[CH]%15[CH]%11%16.[C]%21%22(CC)[CH]%23[CH]%24[CH]%25[CH]%21%26"];
    for (const smiles of alike) expect(facesDrawn(await placed(smiles))).toEqual([]);
    const P = await placed(pair("Fe"));
    const ring = new Set(P.bonds.flatMap((b) => b.endpoints ?? []));
    const flat: Model = {
      atoms: P.atoms.map(({ z: _z, ...a }) => a as Model["atoms"][number]),
      bonds: P.bonds.map((b) => (ring.has(b.a) && ring.has(b.b) ? (({ display: _d, narrow: _n, ...rest }) => rest)(b) as Model["bonds"][number] : b)),
    };
    expect(facesDrawn(flat).map((f) => f.sense)).toEqual([null]);
  }, 60_000);
});
