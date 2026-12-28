/**
 * What the guard on groups held under their labels (./heldGroup `heldSaying`) reads to do its work (docs/EDITOR-2D.md, *A group held under
 * its label*): the structures an act drew anew, each by itself, and as many readings for sixty labels in one as for one - counted in
 * readings and in the atoms given to them, not in time. And that many put right at once are each right: the answers are the structures'
 * own, as they were drawn before any group was put under a label.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { contractToAbbreviation, createWorkspaceDocument, emptyWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";
import { heldSaying, heldSaysOther } from "./heldGroup";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";

/** The atoms given to each reading of a drawing's configuration, in the order they were asked. */
const read = vi.hoisted(() => [] as number[]);
vi.mock("./stereoOf", async (own) => {
  const real = await own<typeof import("./stereoOf")>();
  return {
    ...real,
    stereoOf: (m: Parameters<typeof real.stereoOf>[0]) => {
      read.push(m.atoms.length);
      return real.stereoOf(m);
    },
  };
});
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("the plugin is not here");
  },
}));
beforeEach(() => void (read.length = 0));

const keyOf = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
const drawn = (smiles: string) => drawnFromSmiles(smiles, "flat", true) as Model;
/** `m` with the atoms at each of `groups` (by their places) put under a label. */
const holding = (m: Model, groups: readonly (readonly number[])[], label: string): Model =>
  groups.reduce((now, g, k) => contractToAbbreviation({ ...emptyWorkspaceDocument(), model: now, nextId: 500 + k }, new Set(g.map((i) => m.atoms[i].id)), label).model, m);
const moved = (m: Model, by: number, right: number): Model => ({
  atoms: m.atoms.map((a) => ({ ...a, id: a.id + by, x: a.x + right })),
  bonds: m.bonds.map((b) => ({ ...b, id: b.id + by, a: b.a + by, b: b.b + by, ...(b.narrow != null ? { narrow: b.narrow + by } : {}) })),
});
/** Drawings side by side, each with ids of its own, a thousand apart. */
const page = (...parts: Model[]): Model => {
  const all = parts.map((p, k) => moved(p, 1000 * k, 40 * k));
  return { atoms: all.flatMap((p) => p.atoms), bonds: all.flatMap((p) => p.bonds) };
};
const only = (m: Model, k: number): Model => ({ atoms: m.atoms.filter((a) => Math.floor(a.id / 1000) === k), bonds: m.bonds.filter((b) => Math.floor(b.a / 1000) === k) });
/** `m` mirrored across an upright line, nothing else said: a wedge says the other hand, a held group lies on the other side of its bond. */
const mirrored = (m: Model, which: (id: number) => boolean = () => true): Model => ({ ...m, atoms: m.atoms.map((a) => (which(a.id) ? { ...a, x: -a.x } : a)) });

const OXIME = "CC/C(C)=N/OC";
const oxime = (smiles = OXIME) => holding(drawn(smiles), [[4, 5, 6]], "NOMe");
/** `n` E oxime ethers along one chain, each N with its OMe under a label. */
const chain = (n: number) => holding(drawn(`C${"C(/C(C)=N/OC)C".repeat(n)}C`), Array.from({ length: n }, (_, k) => [4, 5, 6].map((i) => i + 7 * k)), "NOMe");
const wholeOf = (m: Model) => labelsDrawnOut(m).atoms.length;

describe("the guard on held groups", () => {
  it("reads the structure an act drew anew and nothing of thirty others, which hold groups too", () => {
    const one = oxime();
    read.length = 0;
    const alone = heldSaying(one, mirrored(one));
    const readings = [...read];
    expect(keyOf(alone)).toBe(keyOf(drawn(OXIME)));
    expect(new Set(readings)).toEqual(new Set([wholeOf(one)]));
    const all = page(...Array.from({ length: 31 }, () => oxime()));
    read.length = 0;
    const after = heldSaying(all, mirrored(all, (id) => Math.floor(id / 1000) === 15));
    expect(read).toEqual(readings);
    expect(keyOf(only(after, 15))).toBe(keyOf(drawn(OXIME)));
    // (the others are the very atoms they were)
    expect(after.atoms.filter((a) => Math.floor(a.id / 1000) !== 15).every((a) => all.atoms.includes(a))).toBe(true);
    read.length = 0;
    expect(heldSaysOther(all, after)).toBe(false);
    expect(Math.max(...read)).toBe(wholeOf(one));
    // (nothing drawn anew, nothing read)
    read.length = 0;
    expect(heldSaying(all, { ...all, atoms: all.atoms.map((a) => ({ ...a })) }).atoms).toEqual(all.atoms);
    expect(read).toEqual([]);
  });

  it("reads one structure as often for twelve labels in it, all to be put right, as for two", () => {
    const times = [2, 12].map((n) => {
      const m = chain(n);
      const known = keyOf(drawn(`C${"C(/C(C)=N/OC)C".repeat(n)}C`));
      expect(keyOf(m)).toBe(known);
      expect(keyOf(mirrored(m))).not.toBe(known);
      read.length = 0;
      const after = heldSaying(m, mirrored(m));
      const readings = read.length;
      expect(new Set(read)).toEqual(new Set([wholeOf(m)]));
      expect(keyOf(after)).toBe(known);
      return readings;
    });
    expect(times[1]).toBe(times[0]);
  });

  it("puts a double bond between two labels right once: an azo compound with both ends held keeps its E or Z", () => {
    for (const smiles of ["c1ccccc1/N=N/c1ccccc1", "c1ccccc1/N=N\\c1ccccc1"]) {
      const m = holding(drawn(smiles), [[0, 1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12, 13]], "NPh");
      const known = keyOf(drawn(smiles));
      expect(keyOf(m)).toBe(known);
      const labels = m.atoms.filter((a) => a.abbrev);
      expect(labels).toHaveLength(2);
      for (const l of labels) {
        // (one group left on the other side of its bond: a mirror across that bond)
        const t = l.abbrev!.toward!;
        const d = t.x * t.x + t.y * t.y;
        const across = l.abbrev!.atoms.map((a) => {
          const along = (2 * (a.x * t.x + a.y * t.y)) / d;
          return { ...a, x: along * t.x - a.x, y: along * t.y - a.y };
        });
        const wrong: Model = { ...m, atoms: m.atoms.map((a) => (a.id === l.id ? { ...a, abbrev: { ...a.abbrev!, atoms: across } } : a)) };
        expect(keyOf(wrong), smiles).not.toBe(known);
        expect(keyOf(heldSaying(m, wrong)), smiles).toBe(known);
      }
    }
  });

  it("Turn over and Clean-up of one structure read none of thirty others, which hold groups too", async () => {
    const all = page(...Array.from({ length: 31 }, (_, k) => oxime(k === 15 ? OXIME : "CC/C(C)=N\\OC")));
    expect(all.atoms.filter((a) => a.abbrev)).toHaveLength(31);
    const own = only(all, 15);
    const largest = wholeOf(own);
    for (const act of ["turn over", "clean-up"] as const) {
      const doc = createWorkspaceDocument();
      doc.reset({ ...doc.getState(), model: all, nextId: 100_000 });
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      read.length = 0;
      if (act === "turn over") store.getState().turnOver(new Set(own.atoms.map((a) => a.id)), "vertical");
      else await cleanUp(store, own.atoms[0].id, { ...CLEAN_UP_DEFAULTS, labels: "kept" });
      expect(store.getState().model, act).not.toBe(all);
      expect(Math.max(0, ...read), act).toBeLessThanOrEqual(largest);
      expect(keyOf(only(store.getState().model, 15)), act).toBe(keyOf(drawn(OXIME)));
    }
  });
});
