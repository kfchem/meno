/**
 * One door (chem/cleanUp `drawnAfresh`): a structure placed - from a SMILES, from 3D, by a conversation, a ring by its size - is laid out
 * as the Clean-up key lays it out, every group drawn out; the key, pressed on it, writes its labels and moves nothing else. Known answers,
 * the plugin stood in for as chem/fromSmiles.stereo.test.ts stands in for it (testdata/flatSeed). The whole bench is the gate's
 * (chem/cleanUp.door.ts, `npm run layout-one-door`).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { elementOf } from "../../../../lib/chem/elements";
import { styleOf } from "../../../../lib/chem/style";
import { chair } from "../../../../lib/layout/testdata/projections";
import { layout2D } from "../../../../lib/layout/engine";
import { perceive } from "../../../../lib/layout/perceive";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { drawingRecord } from "../../../../lib/layout/testdata/measure";
import { newmanDrawing } from "../projections/newman";
import { planStructure } from "../conversation/change";
import { createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { layRing } from "../utils/quickAddSmiles";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp, laidOut } from "./cleanUp";
import { nextFree } from "./engineLayout";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import { identityInputOf, identityOfDrawn } from "./identityOf";
import { forFlatReaders } from "./drawing";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { cipLabels } from "../../../../lib/chem/cip";
import { editorModelOf, processFileContent } from "../utils/io";
import { formulaOf } from "./make3d";
import { seedIn3d } from "./testdata/flatSeed";
import { apart, same } from "./testdata/oneDrawing";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("./testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles!;
// (the bridged and compact polycycles that lie as their parent skeletons - chem/perception/skeletonParents - and a derivative of each)
const rowMore: Record<string, string> = {
  "Ingenol 3-angelate": "C[C@@H]1C[C@@H]2[C@@H](C2(C)C)[C@@H]3C=C([C@H]([C@]4([C@@]1(C3=O)C=C([C@@H]4OC(=O)/C(C)=C\\C)C)O)O)CO",
  Decarbamoylsaxitoxin: "C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)NC(=N3)N)CO)N",
  Dihydroartemisinin: "C[C@@H]1CC[C@H]2[C@H](C(O)O[C@H]3[C@@]24[C@H]1CC[C@](O3)(OO4)C)C",
  "Gibberellin A1": "C[C@@]12[C@H](CC[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
};
const ROW = ["Ingenol", "Saxitoxin", "Artemisinin", "Gibberellic acid", ...Object.keys(rowMore)];
const style = styleOf(createWorkspaceDocument().getState().style);
// (a conversation's frame with room for any structure of the bench: what is looked at is its drawing, not where it finds room)
const ROOMY = { frame: { x0: -500, y0: -500, x1: 500, y1: 500 } } as Parameters<typeof planStructure>[1];

function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

/** `m` after the Clean-up key. */
async function keyed(m: Model): Promise<Model> {
  const store = canvas(m);
  await cleanUp(store, null);
  return store.getState().model;
}

const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const labels = (m: Model) => m.atoms.filter((a) => a.el !== "*" && !elementOf(a.el)).map((a) => a.el).sort();
const wedged = (m: Model) => m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length;
const deep = (m: Model) => m.atoms.filter((a) => a.z != null).map((a) => a.id).sort((p, q) => p - q);
const identity = (m: Model) => identityOfDrawn(m).text;

/** `m` turned about its middle by `angle`, every atom: depth and wedges as they were. */
function turned(m: Model, angle: number): Model {
  const [cx, cy] = [m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length];
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: cx + c * (a.x - cx) - s * (a.y - cy), y: cy + s * (a.x - cx) + c * (a.y - cy) })) };
}

describe("a structure placed is drawn as the Clean-up key draws it", () => {
  it("paclitaxel: placed, every group drawn out (64 atoms, no label); the key writes OAc twice, OBz and NHBz and moves nothing else", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    expect(P.atoms.length).toBe(64);
    expect(labels(P)).toEqual([]);
    const K = await keyed(P);
    expect(K.atoms.length).toBe(42);
    expect(labels(K)).toEqual(["NHBz", "OAc", "OAc", "OBz"]);
    expect(same(apart(P, K)), JSON.stringify(apart(P, K))).toBe(true);
  }, 120000);

  it("aconitine typed without its stereocentres: placed as the key draws it, and no centre stated that the text leaves open", async () => {
    const P = await placed(smilesOf("Aconitine").replace(/@+/g, ""));
    const K = await keyed(P);
    expect(same(apart(P, K)), JSON.stringify(apart(P, K))).toBe(true);
    expect([wedged(P), wedged(K)]).toEqual([0, 0]);
  }, 120000);

  it("aconitine with its stereocentres: placed and after the key, every centre as its SMILES states it", async () => {
    const smiles = smilesOf("Aconitine");
    const P = await placed(smiles);
    const K = await keyed(P);
    expect(identity(P)).toBe(identity(drawnFromSmiles(smiles)));
    // (its acetate written as OAc by the key: drawn out again, read as the rest is)
    const out = K.atoms.filter((a) => a.el === "OAc").reduce((d, a) => expandAbbreviation(d, a.id), { ...emptyWorkspaceDocument(), model: K, nextId: nextFree(K) });
    expect(labels(K)).toEqual(["OAc"]);
    expect(identity(out.model)).toBe(identity(P));
  }, measured(12_000));

  it("lactose and digoxin: their sugars as chairs placed, after the key, put by a conversation and drawn from 3D; placed twice, the same", async () => {
    for (const name of ["Lactose", "Digoxin"]) {
      const smiles = smilesOf(name);
      const P = await placed(smiles);
      expect(deep(P).length, name).toBeGreaterThanOrEqual(name === "Lactose" ? 12 : 18);
      expect(deep(await keyed(P)), name).toEqual(deep(P));
      const put = await planStructure(emptyWorkspaceDocument(), ROOMY, smiles);
      expect(put.ok ? "put" : put.why, name).toBe("put");
      expect(put.ok && same(apart(P, put.plan)), `${name}: ${put.ok && JSON.stringify(apart(P, put.plan))}`).toBe(true);
      const { molecule, chem } = await seedIn3d(smiles);
      const from3d = (await formulaOf(chem as never, molecule as never, 0, style)).model;
      expect(same(apart(P, from3d)), `${name}: ${JSON.stringify(apart(P, from3d))}`).toBe(true);
      const again = apart(P, await placed(smiles));
      expect(same(again), `${name}: ${JSON.stringify(again)}`).toBe(true);
    }
  }, 240000);

  it("ginkgolide B, two bonds of a ring behind its lactone: the same gaps placed, after the key, put by a conversation and drawn from 3D", async () => {
    const smiles = smilesOf("Ginkgolide B");
    const P = await placed(smiles);
    const gaps = (m: Model) => m.bonds.flatMap((b) => (b.behind ?? []).map((id) => [b, m.bonds.find((o) => o.id === id)!].map((o) => [o.a, o.b].sort((p, q) => p - q).join("-")).join(" behind "))).sort();
    expect(gaps(P)).toHaveLength(2);
    // (each path's gaps are in `apart`, by their bonds' ends)
    const K = await keyed(P);
    expect(gaps(K)).toEqual(gaps(P));
    expect(same(apart(P, K)), JSON.stringify(apart(P, K))).toBe(true);
    const put = await planStructure(emptyWorkspaceDocument(), ROOMY, smiles);
    expect(put.ok && same(apart(P, put.plan)), put.ok ? JSON.stringify(apart(P, put.plan)) : put.why).toBe(true);
    const { molecule, chem } = await seedIn3d(smiles);
    const from3d = (await formulaOf(chem as never, molecule as never, 0, style)).model;
    expect(same(apart(P, from3d)), JSON.stringify(apart(P, from3d))).toBe(true);
    // (an old drawing, no gaps in it: the key lays them and moves nothing)
    const old: Model = { ...P, bonds: P.bonds.map(({ behind: _b, behindLaid: _l, ...b }) => b) };
    expect(gaps(await keyed(old))).toEqual(gaps(P));
  }, 120000);

  it("a one-atom bridge inside its ring (solanoeclepin A, benzonorbornen-7-one): placed, after the key, put by a conversation and drawn from 3D, one drawing, the bridge inside", async () => {
    // (their ring round the bridge and the bridge, by the order the SMILES gives the atoms: the bridge 0.3 of a bond off its
    // bridgeheads' line, toward the ring's middle - lib/layout/bridgeInside)
    const cases = [
      { smiles: "C[C@@]12CCC3=C([C@@]14[C@H](C[C@@]2(C4=O)[C@@H]5C[C@H]5C(=O)O)O)C(=O)C(=C6[C@@]7([C@H]3O)CC(=O)[C@@H](C6(C)C)O7)OC", ring: [9, 8, 7, 6, 1], heads: [9, 6], bridge: 10 },
      { smiles: "O=C1C2CCC1c1ccccc12", ring: [2, 3, 4, 5, 6, 11], heads: [2, 5], bridge: 1 },
    ];
    for (const { smiles, ring, heads, bridge } of cases) {
      const P = await placed(smiles);
      const heavy = P.atoms.filter((a) => a.el !== "H");
      const [p, q, x] = [heavy[heads[0]], heavy[heads[1]], heavy[bridge]];
      const bond = ring.reduce((s, a, k) => s + Math.hypot(heavy[a].x - heavy[ring[(k + 1) % ring.length]].x, heavy[a].y - heavy[ring[(k + 1) % ring.length]].y), 0) / ring.length;
      const off = Math.abs((q.x - p.x) * (x.y - p.y) - (q.y - p.y) * (x.x - p.x)) / Math.hypot(q.x - p.x, q.y - p.y) / bond;
      expect(off, smiles).toBeCloseTo(0.3, 2);
      let within = false;
      for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
        const [u, v] = [heavy[ring[k]], heavy[ring[j]]];
        if (u.y > x.y !== v.y > x.y && x.x < ((v.x - u.x) * (x.y - u.y)) / (v.y - u.y) + u.x) within = !within;
      }
      expect(within, smiles).toBe(true);
      for (const [path, m] of [
        ["key", await keyed(P)],
        ["conversation", await planStructure(emptyWorkspaceDocument(), ROOMY, smiles).then((put) => (put.ok ? put.plan : null))],
        ["3D", await seedIn3d(smiles).then(async ({ molecule, chem }) => (await formulaOf(chem as never, molecule as never, 0, style)).model)],
        ["placed again", await placed(smiles)],
      ] as const) {
        expect(m, `${smiles}: ${path}`).not.toBeNull();
        const d = apart(P, m!);
        expect(same(d), `${smiles}: ${path}: ${JSON.stringify(d)}`).toBe(true);
      }
    }
  }, 240000);

  it("cholesterol turned a quarter either way, then the key: as it was placed", async () => {
    const P = await placed(smilesOf("Cholesterol"));
    for (const angle of [Math.PI / 2, -Math.PI / 2]) {
      const d = apart(P, await keyed(turned(P, angle)));
      expect(same(d), `${angle}: ${JSON.stringify(d)}`).toBe(true);
    }
  }, 120000);

  // (measured: 25 s on a busy Mac, ouabain's and digoxin's most of it)
  it("steroids, a glycoside's among them: placed, the key gives the drawing placed; turned end for end, the key gives it back", async () => {
    const more: Record<string, string> = {
      Progesterone: "CC(=O)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CCC4=CC(=O)CC[C@]34C)C",
      Digitoxigenin: "C[C@]12CC[C@@H](C[C@H]1CC[C@@H]3[C@@H]2CC[C@]4([C@@]3(CC[C@@H]4C5=CC(=O)OC5)O)C)O",
      Diosgenin: "C[C@@H]1CC[C@@]2([C@H]([C@H]3[C@@H](O2)C[C@@H]4[C@@]3(CC[C@H]5[C@H]4CC=C6[C@@]5(CC[C@@H](C6)O)C)C)C)OC1",
    };
    for (const name of ["Ouabain", "Withaferin A", "Cortisol", "Cholic acid", "Ecdysterone", "Digoxin", "Spironolactone", ...Object.keys(more)]) {
      const P = await placed(more[name] ?? smilesOf(name));
      const after = apart(P, await keyed(P));
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const back = apart(P, await keyed(turned(P, Math.PI)));
      expect(same(back), `${name} turned: ${JSON.stringify(back)}`).toBe(true);
    }
  }, 600000);

  it("rows of fused rings and two ring systems on one bond: placed, the key gives the drawing placed; turned end for end, the key gives it back", async () => {
    const row = ["Abietic acid", "Forskolin", "Phorbol", "Nicotine", "Testosterone", "Aflatoxin B1", "Colchicine", "Camptothecin", "Mycophenolic acid", "Berberine", "Kainic acid"];
    for (const name of row) {
      const P = await placed(smilesOf(name));
      const after = apart(P, await keyed(P));
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const back = apart(P, await keyed(turned(P, Math.PI)));
      expect(same(back), `${name} turned: ${JSON.stringify(back)}`).toBe(true);
    }
  }, 600000);

  // (measured: 4 s on a quiet Mac)
  it("macrocyclic lactones, laid by their lactone or as their rings set them: placed, the key gives the drawing placed; turned end for end, the key gives it back", async () => {
    const macrolides = ["Erythromycin", "Epothilone B", "Sirolimus", "Tacrolimus", "Ivermectin", "Amphotericin B", "Nystatin", "Brefeldin A", "Bryostatin 1", "Zearalenone"];
    for (const name of macrolides) {
      const P = await placed(smilesOf(name));
      const after = apart(P, await keyed(P));
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const back = apart(P, await keyed(turned(P, Math.PI)));
      expect(same(back), `${name} turned: ${JSON.stringify(back)}`).toBe(true);
    }
  }, measured(14_000));

  it("nucleosides, a nucleotide and a dinucleotide among them: placed, the key gives the drawing placed; turned end for end, the key gives it back", async () => {
    const more: Record<string, string> = {
      Guanosine: "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N=C(NC2=O)N",
      Uridine: "C1=CN(C(=O)NC1=O)[C@H]2[C@@H]([C@@H]([C@H](O2)CO)O)O",
      Thymidine: "CC1=CN(C(=O)NC1=O)[C@H]2C[C@@H]([C@H](O2)CO)O",
      "Cyclic AMP": "C1[C@@H]2[C@H]([C@H]([C@@H](O2)N3C=NC4=C(N=CN=C43)N)O)OP(=O)(O1)O",
    };
    for (const name of ["Adenosine", "Adenosine triphosphate", "Deoxycytidine", "NAD+", "D-Ribose", ...Object.keys(more)]) {
      const P = await placed(more[name] ?? smilesOf(name));
      const after = apart(P, await keyed(P));
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const back = apart(P, await keyed(turned(P, Math.PI)));
      expect(same(back), `${name} turned: ${JSON.stringify(back)}`).toBe(true);
    }
  }, 600000);

  it("bridged and compact polycycles lying as their parent skeletons, a derivative of each among them: placed, the key gives the drawing placed; turned end for end, the key gives it back", async () => {
    for (const name of ROW) {
      const P = await placed(rowMore[name] ?? smilesOf(name));
      const after = apart(P, await keyed(P));
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const back = apart(P, await keyed(turned(P, Math.PI)));
      expect(same(back), `${name} turned: ${JSON.stringify(back)}`).toBe(true);
    }
  }, 300000);

  it("bridged and compact polycycles lying as their parent skeletons, a derivative of each among them: cleaned up, written as a MOL file and read back, the structure typed, every centre as it was", async () => {
    for (const name of ROW) {
      const smiles = rowMore[name] ?? smilesOf(name);
      const P = await keyed(await placed(smiles));
      const back = editorModelOf((await processFileContent("drawing.mol", writeMolfile(forFlatReaders(P)))).model);
      expect(identityOfDrawn(back).unread, name).toEqual([]);
      expect(identity(back), name).toBe(identity(drawnFromSmiles(smiles)));
    }
  }, 300000);

  it("bridged and compact polycycles lying as their parent skeletons, a derivative of each among them: no bond runs through a label as the page draws them", () => {
    for (const name of ROW) {
      const g = fromSmiles(rowMore[name] ?? smilesOf(name));
      const drawn = drawingRecord(g, layout2D(g));
      expect("error" in drawn ? drawn.error : drawn.crossed, name).toEqual([]);
    }
  }, 300000);

  it("a centre whose bonds all lie in rings - where the rings meet in each of the row and in ginkgolide B - is marked on a bond of one ring, never on a bond two rings share", () => {
    for (const name of [...ROW, "Ginkgolide B"]) {
      const g = fromSmiles(rowMore[name] ?? smilesOf(name));
      const { rings, neighbours } = perceive(g);
      const ringsOn = (p: number, q: number) => rings.filter((r) => r.some((v, k) => [v, r[(k + 1) % r.length]].sort().join() === [p, q].sort().join())).length;
      const shared = layout2D(g).wedges.filter((w) => w.to >= 0 && ringsOn(w.from, w.to) > 1 && neighbours[w.from].every((n) => ringsOn(w.from, n) > 0) && neighbours[w.from].some((n) => ringsOn(w.from, n) === 1));
      expect(shared, name).toEqual([]);
    }
  }, 300000);

  it("artemisinin's C-3, its methyl on hashes and its peroxide drawn behind, reads 3R: the configuration typed", async () => {
    const P = await keyed(await placed(smilesOf("Artemisinin")));
    const { input } = identityInputOf(P);
    // (C-3: the carbon bonded to two ring O's - the peroxide's and the ring's - and to a methyl)
    const nb = (i: number) => input.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
    const ringO = (j: number) => input.atoms[j].el === "O" && nb(j).length === 2;
    const methyl = (j: number) => input.atoms[j].el === "C" && nb(j).length === 1;
    const c3 = input.atoms.findIndex((a, i) => a.el === "C" && nb(i).filter(ringO).length === 2 && nb(i).some(methyl));
    expect(cipLabels(input, { centres: [c3] }).centres.get(c3)).toEqual({ label: "R" });
  }, 300000);

  it("a ring by its size is the ring placed from its SMILES, three to eight", async () => {
    for (let n = 3; n <= 8; n++) {
      const ring = await layRing(n, createWorkspaceDocument().getState().style);
      const d = apart(await placed(`C1${"C".repeat(n - 1)}1`), ring);
      expect(same(d), `${n}: ${JSON.stringify(d)}`).toBe(true);
    }
  }, 120000);

  it("lone six-rings standing on their axis: placed, the key gives the drawing placed; turned end for end, the key gives it back", async () => {
    const more: Record<string, string> = {
      "(R)-Limonene": "CC1=CC[C@@H](CC1)C(C)=C",
      "(R)-Carvone": "CC1=CC[C@H](CC1=O)C(C)=C",
      "p-Toluic acid": "Cc1ccc(cc1)C(=O)O",
    };
    for (const name of ["Menthol", "Shikimic acid", ...Object.keys(more)]) {
      const P = await placed(more[name] ?? smilesOf(name));
      const after = apart(P, await keyed(P));
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const back = apart(P, await keyed(turned(P, Math.PI)));
      expect(same(back), `${name} turned: ${JSON.stringify(back)}`).toBe(true);
    }
  }, 240000);

  it("amino acids and peptides, their backbones level: placed, the key gives the drawing placed; pressed again, nothing moves", async () => {
    const more: Record<string, string> = {
      "L-Phenylalanine": "C1=CC=C(C=C1)C[C@@H](C(=O)O)N",
      "L-Histidine": "C1=C(NC=N1)C[C@@H](C(=O)O)N",
      "L-Glutamic acid": "C(CC(=O)O)[C@@H](C(=O)O)N",
      "L-Lysine": "C(CCN)C[C@@H](C(=O)O)N",
      "L-Valine": "CC(C)[C@@H](C(=O)O)N",
      "L-Threonine": "C[C@H]([C@@H](C(=O)O)N)O",
      "Ala-Phe-Gly": "C[C@H](N)C(=O)N[C@@H](Cc1ccccc1)C(=O)NCC(=O)O",
      "Leu-enkephalin": "N[C@@H](Cc1ccc(O)cc1)C(=O)NCC(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CC(C)C)C(=O)O",
    };
    for (const name of ["L-Alanine", "L-Cysteine", "L-Tryptophan", "L-Proline", "Aspartame", "Glutathione", ...Object.keys(more)]) {
      const P = await placed(more[name] ?? smilesOf(name));
      const K = await keyed(P);
      const after = apart(P, K);
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const again = apart(K, await keyed(K));
      expect(same(again), `${name} again: ${JSON.stringify(again)}`).toBe(true);
    }
  }, 300000);

  // (measured: 2 s on a quiet Mac)
  it("fatty acids and lipids, their chains level or folded as ruled: placed, the key gives the drawing placed; turned end for end, the key gives it back", async () => {
    const more: Record<string, string> = { "Stearic acid": "CCCCCCCCCCCCCCCCCC(=O)O" };
    for (const name of ["Oleic acid", "Arachidonic acid", "Leukotriene B4", "Prostaglandin E2", "Triolein", "POPC", ...Object.keys(more)]) {
      const P = await placed(more[name] ?? smilesOf(name));
      const after = apart(P, await keyed(P));
      expect(same(after), `${name}: ${JSON.stringify(after)}`).toBe(true);
      const back = apart(P, await keyed(turned(P, Math.PI)));
      expect(same(back), `${name} turned: ${JSON.stringify(back)}`).toBe(true);
    }
  }, 240000);
});

describe("what the key keeps of a chemist's own drawing", () => {
  // (a label's side set, and a group just drawn out: chem/cleanUp.test.ts, "a label on an upright bond, read by Clean-up" and "writes a
  //  protecting group by name, in the same step, and leaves one just drawn out drawn")
  /** A drawing in perspective as the document holds it: its atoms with their depth, each centre a stereocentre by the drawing's own say. */
  const modelOf = (d: ReturnType<typeof chair>): Model => ({
    atoms: d.atoms.map((a, i) => ({ id: i + 1, el: a.el ?? "C", x: a.x, y: a.y, r: 0.9, ...(a.z != null ? { z: a.z } : {}), ...(a.centre ? { stereoCentre: true as const } : {}) })),
    bonds: d.bonds.map((b, k) => ({ id: 100 + k, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
  });

  it("a chair: its atoms with depth where they were, the same compound", async () => {
    const drawn = modelOf(chair({ 0: "equatorial", 1: "axial" }));
    const K = await keyed(drawn);
    for (const a of drawn.atoms.filter((x) => x.z != null)) {
      const k = K.atoms.find((x) => x.id === a.id)!;
      expect([k.x, k.y, k.z]).toEqual([a.x, a.y, a.z]);
    }
    expect(identity(K)).toBe(identity(drawn));
  }, 120000);

  it("a Newman pair: left as it is drawn, every atom where it was, and said so", async () => {
    const drawn = newmanDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
    const store = canvas(drawn);
    await expect(cleanUp(store, null)).rejects.toThrow(/Newman projection/);
    expect(store.getState().model.atoms.map((a) => [a.id, a.x, a.y, a.z])).toEqual(drawn.atoms.map((a) => [a.id, a.x, a.y, a.z]));
  }, 120000);

  it("a structure placed, then placed again from itself: the same drawing", async () => {
    const P = await placed(smilesOf("Paclitaxel"));
    expect(same(apart(P, await laidOut(P, style)))).toBe(true);
  }, 120000);
});
