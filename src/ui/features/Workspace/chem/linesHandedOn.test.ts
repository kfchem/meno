/**
 * A line read as the wedge it states - hashes or a bold line from a centre to an end group, a ring of three's two bonds to one atom - is
 * handed on as that wedge: what 3D is made from (and a file, the clipboard, the plugin) states the configuration the page reads and
 * labels, so 3D asks no "which stereoisomer" of it; a line that states nothing leaves its centre open there as on the page. And Clean-up
 * states each centre once: its own wedge, the line that stated it made plain. Every drawing is made here; y runs down, as the page's.
 */
import { describe, expect, it } from "vitest";
import type { ChemClient } from "../../../../lib/roles/client";
import { cipLabels } from "../../../../lib/chem/cip";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { identityInputOf } from "./identityOf";
import { asksFirst, blocksOf, openIn } from "./blocks3d";
import { blocksRead } from "./menoIsomers";
import { isomersToMake } from "./openStereo";
import { wedgesStating } from "./drawing";

const D = 1.5;
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });
type Look = "hashed" | "bold" | undefined;

/** 2-butanol: C1 a methyl, C2 the centre, O3 on the line `look`, C4 and C5 its ethyl. */
const butanol = (look: Look): Model => ({
  atoms: [atom(1, -0.866 * D, 0.5 * D), atom(2, 0, 0), atom(3, 0, -D, "O"), atom(4, 0.866 * D, 0.5 * D), atom(5, 1.732 * D, 0)],
  bonds: [
    { id: 11, a: 1, b: 2, order: 1 },
    { id: 12, a: 2, b: 3, order: 1, ...(look ? { display: look } : {}) },
    { id: 13, a: 2, b: 4, order: 1 },
    { id: 14, a: 4, b: 5, order: 1 },
  ],
});

/** A six-ring (atoms 1-6, 1 and 2 the ring-fusion carbons) with a ring of three on 1-2 through atom 7 (`apex`), its two bonds to 7 drawn as given. */
function fused(apex: "O" | "C" | "CMe2", looks: [Look, Look]): Model {
  const p = [30, 90, 150, 210, 270, 330].map((d) => [Math.cos((d * Math.PI) / 180) * D, -Math.sin((d * Math.PI) / 180) * D]);
  const m: Model = {
    atoms: [...p.map(([x, y], i) => atom(i + 1, x, y)), atom(7, 0.866 * D, -1.5 * D, apex === "O" ? "O" : "C")],
    bonds: [
      ...p.map((_, k): Bond => ({ id: 20 + k, a: k + 1, b: ((k + 1) % 6) + 1, order: 1 })),
      { id: 30, a: 1, b: 7, order: 1, ...(looks[0] ? { display: looks[0] } : {}) } as Bond,
      { id: 31, a: 2, b: 7, order: 1, ...(looks[1] ? { display: looks[1] } : {}) } as Bond,
    ],
  };
  if (apex === "CMe2") {
    m.atoms.push(atom(8, 0.366 * D, -2.366 * D), atom(9, 1.366 * D, -2.366 * D));
    m.bonds.push({ id: 32, a: 7, b: 8, order: 1 }, { id: 33, a: 7, b: 9, order: 1 });
  }
  return m;
}

/** 2,3-dimethyloxirane: C1 and C2 the ring carbons, O3, methyls 4 on 1 and 5 on 2; both C-O bonds drawn as `look`. */
const dimethyloxirane = (look: Look): Model => ({
  atoms: [atom(1, 0, 0), atom(2, D, 0), atom(3, 0.5 * D, -0.866 * D, "O"), atom(4, -0.5 * D, 0.866 * D), atom(5, 1.5 * D, 0.866 * D)],
  bonds: [
    { id: 11, a: 1, b: 2, order: 1 },
    { id: 12, a: 1, b: 3, order: 1, display: look },
    { id: 13, a: 2, b: 3, order: 1, display: look },
    { id: 14, a: 1, b: 4, order: 1 },
    { id: 15, a: 2, b: 5, order: 1 },
  ],
});

/** The R or S of each centre of an identity input, by atom place. */
const labelled = (input: Parameters<typeof cipLabels>[0]) =>
  Object.fromEntries([...cipLabels(input).centres].flatMap(([i, r]) => ("label" in r ? [[i, r.label]] : [])));

/** The page's R and S of `m`, by atom place: the one reading (chem/identityOf). */
const pageLabels = (m: Model) => labelled(identityInputOf(m).input);

/** No plugin asked: Meno counts what is open itself. */
const chem = { request: async () => ({ isomers: [], free: true }) } as unknown as ChemClient;

/** What 3D is handed for `m`: the R and S its block states, the centres it leaves open (by atom id), and whether 3D asks first (here with no plugin to count by). */
async function handedOn(m: Model) {
  const block = blocksOf(m, m.atoms.map((a) => a.id))[0];
  const read = blocksRead([block.molblock])!;
  const open = openIn(block, await isomersToMake(chem, block.molblock, block.like, "all"));
  return { labels: labelled(read.input), open: open.atoms.sort((p, q) => p - q), asks: asksFirst(open) };
}

describe("a line read as a wedge is handed on for 3D as that wedge", () => {
  it("a hashed or bold line from a centre to an end group (2-butanol's OH): no open centre, no question, the page's R or S", async () => {
    for (const look of ["hashed", "bold"] as const) {
      const m = butanol(look);
      const got = await handedOn(m);
      expect(Object.keys(pageLabels(m)), look).toEqual(["1"]);
      expect(got.labels, look).toEqual(pageLabels(m));
      expect(got.open, look).toEqual([]);
      expect(got.asks, look).toBe(false);
    }
    // (with no line its centre is open)
    expect((await handedOn(butanol(undefined))).open).toEqual([2]);
  });

  it("cyclohexene oxide with both C-O bonds hashed, or both bold: both carbons stated as the page labels them, nothing asked", async () => {
    for (const look of ["hashed", "bold"] as const) {
      const m = fused("O", [look, look]);
      const got = await handedOn(m);
      expect(Object.keys(pageLabels(m)), look).toEqual(["0", "1"]);
      expect(got.labels, look).toEqual(pageLabels(m));
      expect([got.open, got.asks], look).toEqual([[], false]);
    }
  });

  it("2,3-dimethyloxirane, both C-O hashed: the cis isomer stated, nothing asked", async () => {
    const m = dimethyloxirane("hashed");
    const got = await handedOn(m);
    // (the meso compound: one carbon R, the other S)
    expect(pageLabels(m)).toEqual({ 0: "R", 1: "S" });
    expect(got.labels).toEqual(pageLabels(m));
    expect([got.open, got.asks]).toEqual([[], false]);
  });

  it("a cyclopropane's CMe2 apex on a six-ring, both bonds hashed or both bold: the ring-fusion carbons stated, nothing asked", async () => {
    for (const look of ["hashed", "bold"] as const) {
      const m = fused("CMe2", [look, look]);
      const got = await handedOn(m);
      expect(Object.keys(pageLabels(m)), look).toEqual(["0", "1"]);
      expect(got.labels, look).toEqual(pageLabels(m));
      expect([got.open, got.asks], look).toEqual([[], false]);
    }
  });

  it("one C-O hashed and one bold, or only one hashed: nothing stated, both carbons open - as the page marks them", async () => {
    for (const looks of [["hashed", "bold"], ["hashed", undefined]] as [Look, Look][]) {
      const m = fused("O", looks);
      const got = await handedOn(m);
      expect(pageLabels(m), String(looks)).toEqual({});
      expect(got.labels, String(looks)).toEqual({});
      expect(got.open, String(looks)).toEqual([1, 2]);
    }
  });
});

/** A canvas holding `m`, as a workspace tab is put together. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

describe("Clean-up states each centre once: its own wedge, a line that stated the centre made plain", () => {
  const drawings: [string, Model][] = [
    ["2-butanol, a hashed line to the OH", butanol("hashed")],
    ["2-butanol, a bold line to the OH", butanol("bold")],
    ["cyclohexene oxide, both C-O hashed", fused("O", ["hashed", "hashed"])],
    ["cyclohexene oxide, both C-O bold", fused("O", ["bold", "bold"])],
    ["the CMe2 bicycloheptane, both hashed", fused("CMe2", ["hashed", "hashed"])],
  ];
  for (const [name, m] of drawings) {
    it(`${name}: the configuration read after is the one before, and no centre is stated twice`, async () => {
      const before = pageLabels(m);
      const store = canvas(m);
      await cleanUp(store);
      const after = store.getState().model;
      // (the drawing's own atoms first, in their order: an H Clean-up adds comes after them)
      expect(Object.fromEntries(Object.entries(pageLabels(after)).filter(([i]) => Number(i) < m.atoms.length))).toEqual(before);
      const centres = [...wedgesStating(after).values()].map((s) => s.at);
      expect(centres.length, name).toBe(Object.keys(before).length);
      expect(new Set(centres).size, name).toBe(centres.length);
      // (no line left to state a centre a second time)
      expect(after.bonds.filter((b) => b.display === "hashed" || b.display === "bold"), name).toEqual([]);
    });
  }

  it("a line that states nothing - one C-O hashed, the other bold - stays as drawn", async () => {
    const store = canvas(fused("O", ["hashed", "bold"]));
    await cleanUp(store).catch(() => undefined);
    const after = store.getState().model;
    expect(after.bonds.find((b) => b.id === 30)?.display).toBe("hashed");
    expect(after.bonds.find((b) => b.id === 31)?.display).toBe("bold");
  });
});
