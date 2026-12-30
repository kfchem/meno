/**
 * The bond out of a ring bound to a metal face-on (docs/EDITOR-2D.md, *An axis beside a ring on a metal*). The wedges on such a ring's own
 * bonds are its edge in front: a biferrocene's two rings turn about their bond, and no axis is read there but where large groups hold it.
 */
import { describe, expect, it, vi } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { drawnSmiles } from "./drawnSmiles";
import { stereoOf } from "./stereoOf";
import { ringsBound } from "./facesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("the plugin is not here");
  },
}));

const STYLE = styleOf(createWorkspaceDocument().getState().style);
const drawn = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, STYLE)) as Model;
const over = (m: Model, axis: "vertical" | "horizontal"): Model => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().turnOver(new Set(m.atoms.map((a) => a.id)), axis);
  return store.getState().model;
};
const axesOf = (m: Model) => [...stereoOf(m).axes];
const said = (m: Model) => ({ axes: axesOf(m), key: identityOfDrawn(m).text, smiles: drawnSmiles(m) });
const turnedSaid = (m: Model, axis: "vertical" | "horizontal") => said(over(m, axis));
/** Whether a mark on a ring's own bond is narrow at the one of its atoms that is bonded to another ring, a carbonyl or a P. */
const markedAtBond = (m: Model): boolean => {
  const near = (id: number) => m.bonds.flatMap((b) => (b.endpoints ? [] : b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const out = m.bonds.flatMap((b) => ((b.stereo === "up" || b.stereo === "down") && b.narrow != null ? [b.narrow] : []));
  return out.some((id) => near(id).some((n) => near(n).length === 3 && !m.bonds.some((b) => b.stereo && b.narrow === id && (b.a === n || b.b === n)) && !ringsBound(m).some((ring) => ring.includes(id) && ring.includes(n))));
};

/** `m` with the edge of `ring` drawn by hand from each of its atoms in turn: a wedge, or hashes, up from both ends of an edge, or one alone. */
function edgesByHand(m: Model, ring: readonly number[]): Model[] {
  return ring.flatMap((_, k) => {
    const [p0, p1, p2, p3] = [0, 1, 2, 3].map((i) => ring[(k + i) % ring.length]);
    const pairs: (readonly [number, number])[][] = [[[p0, p1], [p3, p2]], [[p1, p2]]];
    return (["up", "down"] as const).flatMap((stereo) =>
      pairs.map((wedges) => ({
        ...m,
        bonds: m.bonds.map((b): Bond => {
          if (!ring.includes(b.a) || !ring.includes(b.b)) return b;
          const { display: _d, narrow: _n, stereo: _s, ...rest } = b;
          const from = wedges.find((w) => w.includes(b.a) && w.includes(b.b));
          return from ? { ...rest, stereo, narrow: from[0] } : rest;
        }),
      })),
    );
  });
}
const byHand = async (smiles: string) => {
  const m = await drawn(smiles);
  return ringsBound(m).flatMap((ring) => edgesByHand(m, ring));
};

const CP = "[CH]%21%22[CH]%23[CH]%24[CH]%25[CH]%21%26";
/** A 1,1''-biferrocene with `p` and `q` in the 2 places of its two joined rings, and `r` in the first one's 5 place. */
const biferrocene = (p: string, q: string, r = "") =>
  `[C]%11%12(${p})[CH]%13[CH]%14[C]%15(${r})[C]%11%16([C]%31%32[C]%33(${q})[CH]%34[CH]%35[CH]%31%36).[Fe]%12%13%14%15%16%22%23%24%25%26.${CP}.[Fe]%32%33%34%35%36%42%43%44%45%46.[CH]%41%42[CH]%43[CH]%44[CH]%45[CH]%41%46`.replace(/\(\)/g, "").replace("[C]%11%12[CH]%13", "[CH]%11%12[CH]%13").replace("[C]%15[C]%11", "[CH]%15[C]%11").replace("[C]%33[CH]", "[CH]%33[CH]");
/** The ring `aryl` on a ring of six bound to Cr(CO)3, `a` and `b` in the 2 and 6 places there. */
const chromium = (aryl: string, a: string, b: string) =>
  `${aryl}[C]%12%13[C]%14(${a})[CH]%15[CH]%16[CH]%17[C]%12%18(${b}).[Cr]%13%14%15%16%17%18([C-]#[O+])([C-]#[O+])[C-]#[O+]`.replace("[C]%12%18().", "[CH]%12%18.");
const PPH2 = "P(c1ccccc1)c1ccccc1";

describe("the bond out of a ring bound to a metal face-on", () => {
  // (free to turn at room temperature: two rings of five with small or flat groups beside their bond, or a large one on one ring alone, the bond to a
  //  ketone's or an amide's C=O or to a P, and a biphenyl with two groups beside the bond, or two and an F)
  it.each([
    ["biferrocene", biferrocene("", "")],
    ["2,2''-dimethylbiferrocene", biferrocene("C", "C")],
    ["2,2'',5-trimethylbiferrocene", biferrocene("C", "C", "C")],
    ["2,2'',3,3'',4,4'',5-heptamethylbiferrocene", biferrocene("C", "C", "C").replace(/\[CH\](%13|%14|%34|%35)/g, "[C]$1(C)")],
    ["2,2''-diphenylbiferrocene", biferrocene("c1ccccc1", "c1ccccc1")],
    ["2-dimethylphosphinobiferrocene", biferrocene("P(C)C", "")],
    ["acetylferrocene", "CC(=O)[C]12[CH]3[CH]4[CH]5[CH]1[Fe]23451678[CH]2[CH]1[CH]6[CH]7[CH]28"],
    ["N,N-diisopropyl-2-trimethylsilylferrocenecarboxamide", "CC(C)N(C(C)C)C(=O)[C]12[CH]3[CH]4[CH]5[C]1([Si](C)(C)C)[Fe]23451678[CH]2[CH]1[CH]6[CH]7[CH]28"],
    ["2,2'-dimethylbiphenyl on Cr(CO)3", chromium("Cc1ccccc1", "C", "")],
    ["2-methoxy-6-methylbiphenyl on Cr(CO)3", chromium("c1ccccc1", "C", "OC")],
    ["2-fluoro-2'-methoxy-6-methylbiphenyl on Cr(CO)3", chromium("Cc1ccccc1", "OC", "F")],
    ["2,2''-dimethoxybiferrocene", biferrocene("OC", "OC")],
  ])("%s turns about it: no axis, however its ring's edge is drawn, and one compound turned over", { timeout: 30_000 }, async (_, smiles) => {
    const drawings = await byHand(smiles);
    expect(drawings.length).toBeGreaterThan(19);
    for (const m of drawings) expect(axesOf(m)).toEqual([]);
    const marked = drawings.filter(markedAtBond);
    expect(marked.length).toBeGreaterThan(5);
    for (const m of marked) for (const axis of ["vertical", "horizontal"] as const) expect(turnedSaid(m, axis)).toEqual(said(m));
  });

  it.each([
    ["2,2''-bis(diphenylphosphino)biferrocene", biferrocene(PPH2, PPH2), 12],
    ["2,2''-di-tert-butylbiferrocene", biferrocene("C(C)(C)C", "C(C)(C)C"), 12],
    ["2,2'-dimethyl-6-methoxybiphenyl on Cr(CO)3", chromium("Cc1ccccc1", "C", "OC"), 6],
    ["2-chloro-2'-methoxy-6-methylbiphenyl on Cr(CO)3", chromium("Cc1cccc(Cl)c1", "OC", ""), 0],
  ])("%s is held by its groups: an axis where a mark at its end is not of the edge that shows the ring's face, the same one turned over", { timeout: 30_000 }, async (_, smiles, count) => {
    const drawings = await byHand(smiles);
    const stated = drawings.filter((m) => axesOf(m).length);
    expect(stated.length).toBe(count);
    if (count) expect(new Set(stated.flatMap((m) => axesOf(m).map(([, sense]) => sense)))).toEqual(new Set([1, -1]));
    for (const m of drawings.filter(markedAtBond)) for (const axis of ["vertical", "horizontal"] as const) expect(turnedSaid(m, axis)).toEqual(said(m));
  });

  it("a group written by its label is what the drawing takes it for: the axis stated beside two PPh2 stands, turned over too", async () => {
    const m = await drawn(biferrocene("Cl", "Cl"));
    const labelled: Model = { ...m, atoms: m.atoms.map((a) => (a.el === "Cl" ? { ...a, el: "PPh2" } : a)) };
    const stated = ringsBound(labelled).flatMap((ring) => edgesByHand(labelled, ring)).filter((q) => axesOf(q).length);
    expect(stated).toHaveLength(12);
    for (const q of stated) for (const axis of ["vertical", "horizontal"] as const) expect(axesOf(over(q, axis))).toEqual(axesOf(q));
  });

  // (rings bound to no metal: a wedge at the bond is the chemist's word for the axis)
  it.each([
    ["BINOL", "Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12"],
    ["BINAP", "c1ccc(cc1)P(c1ccccc1)c1ccc2ccccc2c1-c1c(P(c2ccccc2)c2ccccc2)ccc2ccccc12"],
    ["6,6'-dinitrobiphenyl-2,2'-dicarboxylic acid", "OC(=O)c1cccc([N+](=O)[O-])c1-c1c(C(=O)O)cccc1[N+](=O)[O-]"],
  ])("%s: the axis a wedge or hashes at its bond state, two hands, each itself turned over", async (_, smiles) => {
    const m = await drawn(smiles);
    const ringed = (id: number) => m.bonds.filter((b) => b.a === id || b.b === id);
    // (the bond between the two rings: of all single bonds the one whose two ends have a ring's two bonds each, alike on either side)
    const joined = m.bonds.find((b) => b.order === 1 && [b.a, b.b].every((id) => ringed(id).length === 3 && m.atoms.find((a) => a.id === id)!.el === "C") && smilesMiddle(m, b))!;
    const at = m.bonds.find((b) => b !== joined && (b.a === joined.a || b.b === joined.a) && b.order === 1)!;
    const hands = (["up", "down"] as const).map((stereo) => {
      const q: Model = { ...m, bonds: m.bonds.map((b) => (b === at ? { ...b, stereo, narrow: joined.a } : b)) };
      const axes = axesOf(q);
      expect(axes).toHaveLength(1);
      for (const axis of ["vertical", "horizontal"] as const) expect(turnedSaid(q, axis)).toEqual(said(q));
      return axes[0][1];
    });
    expect(new Set(hands)).toEqual(new Set([1, -1]));
  });
});

/** Whether the bond `b` parts `m` into two halves of as many atoms: the one between the two rings of a biaryl of two like halves. */
function smilesMiddle(m: Model, b: Bond): boolean {
  const seen = new Set([b.a]);
  for (const id of seen) for (const x of m.bonds) if (x !== b && (x.a === id || x.b === id)) seen.add(x.a === id ? x.b : x.a);
  return !seen.has(b.b) && seen.size * 2 === m.atoms.length;
}
