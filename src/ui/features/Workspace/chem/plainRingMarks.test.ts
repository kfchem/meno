// A ring bound to a metal face-on has the metal on one side of all its atoms alike, so none of them has a mark of its own in a SMILES: which face
// it is on is said where the ring's groups make its two faces unlike and the drawing shows one, and nothing is said of a plain ring.
import { describe, expect, it, vi } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { readWorkspace } from "../utils/workspace";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./pieces";
import { linesToMiddles } from "./etaLines";
import { facesDrawn } from "./facesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { sandwichPage } from "./testdata/olderSandwiches";
import { CASES, CP } from "./testdata/planarChiral";
import { measured } from "../../../../testing/timeouts";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const storeOf = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
};
const all = (m: Model) => new Set(m.atoms.map((a) => a.id));
const over = (m: Model, axis: "vertical" | "horizontal") => {
  const store = storeOf(m);
  store.getState().turnOver(all(m), axis);
  return store.getState().model;
};
const round = (m: Model, degrees: number) => {
  const store = storeOf(m);
  store.getState().turnDrawn(all(m), (degrees * Math.PI) / 180);
  return store.getState().model;
};
/** `m` as it lies, turned over both ways, once and twice, and turned round. */
const ways = (m: Model): [string, Model][] => [
  ["as it lies", m],
  ["left to right", over(m, "vertical")],
  ["top to bottom", over(m, "horizontal")],
  ["over and back", over(over(m, "vertical"), "vertical")],
  ["a quarter round", round(m, 90)],
  ["half round", round(m, 180)],
];
const drawn = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as Model;
const flat = (m: Model): Model => ({ ...m, atoms: m.atoms.map(({ z: _z, ...a }) => a) });
/** With the edge in front taken off each ring that has two unlike faces: it shows none. */
const noFace = (m: Model): Model => {
  const rings = facesDrawn(m).map((f) => f.ring);
  const of = (b: Bond) => rings.some((r) => r.includes(b.a) && r.includes(b.b));
  return {
    ...m,
    bonds: m.bonds.map((b) => {
      if (!of(b)) return b;
      const { display: _d, narrow: _n, ...rest } = b;
      return rest;
    }),
  };
};
const said = (m: Model) => smilesToCopy(m).smiles;
const named = (name: string) => CASES.find(([n]) => n === name)![1];
const among = (m: Model, first: number, last: number): Model => ({ atoms: m.atoms.filter((a) => a.id >= first && a.id <= last), bonds: m.bonds.filter((b) => b.a >= first && b.a <= last) });

describe("a SMILES's marks at the atoms of a ring bound to a metal", () => {
  // (worked out by hand: neither has two unlike faces, so no atom of either has a mark)
  it.each([
    ["ferrocene", `[CH]12[CH]3[CH]4[CH]5[CH]1[Fe]23451678${CP}`, "C12C3C4C5C1[Fe]23451234C5C1C2C3C54"],
    ["(benzene)Cr(CO)3", "[CH]%11%12[CH]%13[CH]%14[CH]%15[CH]%16[CH]%11%17.[Cr]%12%13%14%15%16%17([C-]#[O+])([C-]#[O+])[C-]#[O+]", "C12C3C4C5C6C1[Cr]23456([C-]#[O+])([C-]#[O+])[C-]#[O+]"],
  ])("%s has none, with its depth kept and without, turned over or round", async (_name, smiles, text) => {
    const m = await drawn(smiles);
    for (const [kept, q] of [["depth kept", m], ["no depth", flat(m)]] as const) for (const [way, x] of ways(q)) expect(said(x), `${kept}, ${way}`).toBe(text);
  });

  // (1,2-disubstituted: the five of its own ring, one after the other round it; the plain ring's five never)
  it.each([
    ["2-methylferrocenecarbaldehyde", 5, 5],
    ["(o-methylanisole)Cr(CO)3", 6, 0],
    ["2,2'-dimethyl-1,1''-biferrocene", 10, 10],
  ])("%s has them at the ring whose face is shown, and none where none is", async (name, own, plain) => {
    const m = await drawn(named(name));
    const plainAtoms = (text: string) => text.split(/\[(?:Fe|Cr)\]/).slice(1).join("").match(/C\d/g)?.length ?? 0;
    for (const q of [m, flat(m)]) {
      const text = said(q);
      expect(text.match(/@+/g)).toHaveLength(own);
      expect(plainAtoms(text)).toBeGreaterThanOrEqual(plain);
      for (const [way, x] of ways(q)) expect(said(x), way).toBe(text);
    }
    const none = noFace(flat(m));
    expect(facesDrawn(none).every((f) => f.sense == null)).toBe(true);
    for (const [way, x] of ways(none)) expect(said(x), way).not.toContain("@");
  });

  it("nor on a page of an earlier version, its depth kept or not, nor on one turned over and saved with each atom of the ring said to be a centre", () => {
    for (const as of ["pasted", "turned over"] as const) {
      const page = readWorkspace(sandwichPage(as))!.drawn as Model;
      for (const [first, last, own] of [[1, 16, 5], [32, 48, 6]] as const) {
        const m = among(page, first, last);
        for (const q of [m, flat(m)]) for (const [way, x] of ways(q)) expect(said(x).match(/@+/g), `${as}, ${way}`).toHaveLength(own);
        for (const [way, x] of ways(noFace(flat(m)))) expect(said(x), `${as}, ${way}`).not.toContain("@");
      }
      // (as Turn over kept it: a depth on each atom of the ring and the word that it is a centre)
      const m = over(noFace(flat(among(page, 1, 16))), "vertical");
      expect(m.atoms.filter((a) => a.stereoCentre)).toHaveLength(5);
      expect(said(m)).not.toContain("@");
    }
  });

  it("nor for an edge in front drawn by hand with wedges, the metal joined to each atom by a line", async () => {
    const m = linesToMiddles(flat(await drawn(`[CH]12[CH]3[CH]4[CH]5[CH]1[Fe]23451678${CP}`)));
    const ring = [1, 2, 3, 4, 5];
    // (a wedge from each side to the bond in front, and that bond bold, or a wedge as well)
    for (const k of ring)
      for (const third of ["bold", "wedge"] as const) {
        const [p0, p1, p2, p3] = [0, 1, 2, 3].map((i) => ring[(k + i) % 5]);
        const between = (b: Bond, p: number, q: number) => [b.a, b.b].includes(p) && [b.a, b.b].includes(q);
        const from = (b: Bond, narrow: number): Bond => ({ ...b, display: undefined, stereo: "up", narrow });
        const byHand: Model = {
          ...m,
          bonds: m.bonds.map((b) =>
            between(b, p0, p1) ? from(b, p0) : between(b, p3, p2) ? from(b, p3) : between(b, p1, p2) ? (third === "wedge" ? from(b, p1) : { ...b, display: "bold", narrow: undefined }) : ring.includes(b.a) && ring.includes(b.b) ? { ...b, display: undefined, narrow: undefined } : b,
          ),
        };
        expect(byHand.bonds.filter((b) => b.stereo === "up")).toHaveLength(third === "wedge" ? 3 : 2);
        for (const [way, x] of ways(byHand)) expect(said(x), `${k}, ${third}, ${way}`).toBe("C12C3C4C5C1[Fe]23451234C5C1C2C3C54");
        // (nor anything said to be left out of it: a wedge in the ring is its depth)
        for (const [way, x] of ways(byHand)) expect(smilesToCopy(x).left, `${k}, ${third}, ${way}`).toEqual([]);
      }
  }, measured(1_050));

  it("wedges out of the ring that do not read together are still said to be left out", async () => {
    // (one of its carbons, joined to the metal by a line: its methyl and the metal both on wedges, and which of its two neighbours in the ring
    //  is behind is not said)
    const m = linesToMiddles(noFace(flat(await drawn(`C[C]12[CH]3[CH]4[CH]5[CH]1[Fe]23451678${CP}`))));
    const own = m.atoms[1].id;
    const wide = new Set([m.atoms[0].id, m.atoms.find((a) => a.el === "Fe")!.id]);
    const both: Model = { ...m, bonds: m.bonds.map((b) => ((b.a === own && wide.has(b.b)) || (b.b === own && wide.has(b.a)) ? { ...b, stereo: "up", narrow: own } : b)) };
    expect(smilesToCopy(both).left).toEqual([own]);
    expect(smilesToCopy(m).left).toEqual([]);
  });

  it("a wedge drawn at one of them, the metal joined to each by a line, is a mark of its own", async () => {
    const m = linesToMiddles(noFace(flat(await drawn(named("2-methylferrocenecarbaldehyde")))));
    const cho = m.atoms.find((a) => a.el === "O")!.id + 1;
    const wedged = (stereo: "up" | "down"): Model => ({
      ...m,
      bonds: m.bonds.map((b) => {
        const at = b.a === cho ? b.b : b.b === cho ? b.a : null;
        return at != null && m.bonds.some((x) => (x.a === at || x.b === at) && [x.a, x.b].some((o) => m.atoms.find((a) => a.id === o)!.el === "Fe")) ? { ...b, stereo, narrow: at } : b;
      }),
    });
    const [up, down] = [said(wedged("up")), said(wedged("down"))];
    expect(up.match(/@+/g)).toHaveLength(1);
    expect(down.match(/@+/g)).toHaveLength(1);
    expect(up).not.toBe(down);
  });
});
