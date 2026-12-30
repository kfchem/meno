/**
 * Clean up with options, *Perspective* (docs/LAYOUT-2D.md, *Drawn flat because asked*): under Flat a ring system seen in space is laid
 * flat, no atom of it drawn as part of a solid, and its marks alone - every depth taken out - read every centre as it was given; one
 * whose flat drawing would not read is left as it is, saying why; Auto draws it in space again. One Undo. Known answers.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import { styleOf } from "../../../../lib/chem/style";
import { layout2D } from "../../../../lib/layout/engine";
import { segmentsCross } from "../../../../lib/layout/geometry";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { createWorkspaceDocument, emptyWorkspaceDocument, relayout } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, Model } from "../store/types";
import { relayoutTurnedOver } from "./alikeAcross";
import { cleanUp } from "./cleanUp";
import { CleanUpRefused, NotAllAsAsked } from "./cleanUpSaid";
import { layoutJob } from "./engineLayout";
import { stereoOf } from "./stereoOf";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { NOT_DRAWN_FLAT, ringsAskedFlat, withRingsAsAsked } from "./perspectiveAsked";
import { schemeOf } from "./testdata/reactionStep";
import { atomsInDepth } from "./wayRound";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;

/** A canvas holding `m`, as a workspace tab is put together. */
function canvas(m: Model, arrows: Arrow[] = []) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, arrows, nextId: Math.max(nextFree(m), ...arrows.map((a) => a.id + 1)) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

const FLAT = { ...CLEAN_UP_DEFAULTS, perspective: "flat" } as const;
/** The atoms drawn as part of a solid whose centres its depth shows. */
const inSolid = (m: Model) => m.atoms.filter((a) => a.stereoCentre).length;
const inDepth = (m: Model) => m.atoms.filter((a) => a.z != null).length;
/** A drawing with every depth taken out: what its marks alone say. */
const marksAlone = (m: Model): Model => ({ ...m, atoms: m.atoms.map(({ z: _z, stereoCentre: _s, ...a }) => a) });

const CAMPHOR = "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2";

describe("Perspective Flat: a ring system seen in space laid flat, its centres marked", () => {
  const known: [string, string, number][] = [
    ["cocaine", "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)c3ccccc3)C(=O)OC", 4],
    ["camphor", CAMPHOR, 2],
    ["quinine", "COc1cc2c(ccnc2cc1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O", 4],
    ["scopolamine", "CN1[C@@H]2CC(C[C@H]1[C@H]3[C@@H]2O3)OC(=O)[C@H](CO)c4ccccc4", 5],
    ["alpha-pinene", "CC1=CC[C@H]2C[C@@H]1C2(C)C", 2],
  ];
  for (const [name, smiles, centres] of known)
    it(`${name}: in space as the key draws it, flat as asked, ${centres} centres read from its marks alone, the same compound; one Undo; the key draws it in space again`, async () => {
      const before = await placed(smiles);
      expect(stereoOf(before).centres.size).toBeGreaterThanOrEqual(centres);
      expect(inDepth(before)).toBeGreaterThan(0);
      const { doc, store } = canvas(before);
      await cleanUp(store, null, FLAT);
      const flat = doc.getState().model;
      expect(inSolid(flat)).toBe(0);
      expect(compared(stereoOf(before), stereoOf(marksAlone(flat)))).toEqual([]);
      doc.undo();
      expect(doc.getState().model).toEqual(before);
      doc.redo();
      await cleanUp(store, null);
      expect(inDepth(doc.getState().model)).toBe(inDepth(before));
    }, 120000);

  it("a cage drawn in perspective by hand, wider than Meno draws one: laid flat too, the same compound", async () => {
    const drawn = await placed(CAMPHOR);
    const wide = { ...drawn, atoms: drawn.atoms.map((a) => ({ ...a, x: a.x * 1.3, ...(a.z != null ? { z: a.z * 0.8 } : {}) })) };
    const { doc, store } = canvas(wide);
    await cleanUp(store, null, FLAT);
    const flat = doc.getState().model;
    expect(inSolid(flat)).toBe(0);
    expect(compared(stereoOf(wide), stereoOf(marksAlone(flat)))).toEqual([]);
  }, 120000);
});

describe("Perspective Flat, a cage drawn by hand with its near bonds bold", () => {
  const known: [string, string][] = [
    ["quinine", "COc1cc2c(ccnc2cc1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O"],
    ["bicyclo[2.2.2]oct-5-ene-2-carboxylic acid", "OC(=O)[C@@H]1C[C@@H]2CC[C@H]1C=C2"],
  ];
  for (const [name, smiles] of known)
    it(`${name}: those bonds plain, every centre as it was read`, async () => {
      const seen = await placed(smiles);
      const z = new Map(seen.atoms.map((a) => [a.id, a.z]));
      const near = seen.bonds.filter((b) => z.get(b.a) != null && z.get(b.b) != null).sort((b, c) => z.get(c.a)! + z.get(c.b)! - z.get(b.a)! - z.get(b.b)!)[0];
      const hand: Model = { atoms: seen.atoms.map(({ z: _z, stereoCentre: _s, ...a }) => a), bonds: seen.bonds.map((b) => (b === near ? { ...b, display: "bold" as const } : b)) };
      const read = stereoOf(hand);
      expect(read.centres.size).toBeGreaterThanOrEqual(3);
      const { doc, store } = canvas(hand);
      await cleanUp(store, null, FLAT);
      const flat = doc.getState().model;
      expect(flat.bonds.filter((b) => b.display === "bold")).toEqual([]);
      expect(compared(read, stereoOf(marksAlone(flat)))).toEqual([]);
    }, 120000);

  it("a bold line on a flat ring that states a centre keeps what it says: camphor's two, marked by the layout's own wedges", async () => {
    const { doc, store } = canvas(await placed(CAMPHOR));
    await cleanUp(store, null, FLAT);
    const wedged = marksAlone(doc.getState().model);
    const lines: Model = { ...wedged, bonds: wedged.bonds.map(({ narrow, ...b }) => (b.stereo === "up" ? { ...b, stereo: "none" as const, display: "bold" as const } : { ...b, ...(narrow != null ? { narrow } : {}) })) };
    expect(lines.bonds.some((b) => b.display === "bold")).toBe(true);
    expect(compared(stereoOf(wedged), stereoOf(lines))).toEqual([]);
    const by = canvas(lines);
    await cleanUp(by.store, null, FLAT);
    const flat = by.doc.getState().model;
    expect(flat.bonds.filter((b) => b.display === "bold")).toEqual([]);
    expect(compared(stereoOf(lines), stereoOf(marksAlone(flat)))).toEqual([]);
  }, 120000);
});

describe("a flat drawing with a bridge across it is not one in perspective", () => {
  const known: [string, string][] = [
    ["morphine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O"],
    ["cocaine", "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)c3ccccc3)C(=O)OC"],
    ["camphor", CAMPHOR],
    ["huperzine A", "C/C=C/1\\[C@@H]2CC3=C([C@]1(CC(=C2)C)N)C=CC(=O)N3"],
  ];
  /** Two bonds that cross, each by its atoms, the one in front first. */
  const inFront = (m: Model): string[] => {
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    const z = (b: Model["bonds"][number]) => (at.get(b.a)!.z ?? 0) + (at.get(b.b)!.z ?? 0);
    const name = (b: Model["bonds"][number]) => `${Math.min(b.a, b.b)}-${Math.max(b.a, b.b)}`;
    return m.bonds.flatMap((b, i) => m.bonds.slice(i + 1).flatMap((c) => (![b.a, b.b].some((a) => a === c.a || a === c.b) && segmentsCross(at.get(b.a)!, at.get(b.b)!, at.get(c.a)!, at.get(c.b)!) ? [z(b) > z(c) ? `${name(b)} over ${name(c)}` : `${name(c)} over ${name(b)}`] : []))).sort();
  };
  for (const [name, smiles] of known)
    it(`${name}: turned as it lies, and turned over, the same compound; the bridge in front is behind from the other side`, async () => {
      const { doc, store } = canvas(await placed(smiles));
      await cleanUp(store, null, FLAT);
      const flat = doc.getState().model;
      expect(inDepth(flat)).toBeGreaterThan(0);
      expect(atomsInDepth(flat).size).toBe(0);
      // (laid a quarter turn round on the page: a bridge never makes the turn back a refusal)
      const turned: Model = { ...flat, atoms: flat.atoms.map((a) => ({ ...a, x: -a.y, y: a.x })) };
      const by = canvas(turned);
      await cleanUp(by.store, null, { ...FLAT, wayRound: "asItLies" });
      const lies = by.doc.getState().model;
      expect(compared(stereoOf(flat), stereoOf(lies))).toEqual([]);
      expect(compared(stereoOf(flat), stereoOf(marksAlone(lies)))).toEqual([]);
      expect(inFront(lies)).toEqual(inFront(flat));
      const over = relayout({ ...emptyWorkspaceDocument(), model: flat, nextId: nextFree(flat) }, relayoutTurnedOver(flat, { atoms: flat.atoms, bonds: [] })).model;
      expect(compared(stereoOf(flat), stereoOf(over))).toEqual([]);
      expect(inFront(over)).toEqual(inFront(flat).map((x) => x.split(" over ").reverse().join(" over ")).sort());
    }, 120000);

  it("a cage seen in space still is, and so is a chair", async () => {
    for (const smiles of [CAMPHOR, "C1C2CC3CC1CC(C2)C3", "C12C3C4C1C5C2C3C45", "OC[C@H]1O[C@@H](Oc2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O"]) expect(atomsInDepth(await placed(smiles)).size).toBeGreaterThan(5);
  }, 120000);
});

describe("Perspective Flat, with Reaction Alike across the arrow", () => {
  // an acid esterified with tropine: the product's cage is in the part the reaction changes, laid out anew beside the skeleton held
  const TROPINE = "O[C@H]3C[C@H]4CC[C@@H](C3)N4C";
  const steps: [string, string, number, number][] = [
    ["naproxen", "COc1ccc2cc(ccc2c1)[C@H](C)C(=O)", 17, 4],
    ["phenylalanine", "N[C@@H](Cc1ccccc1)C(=O)", 12, 4],
  ];
  for (const [name, acyl, mapped, centres] of steps)
    it(`${name}'s ester with tropine: no atom of its cage left in space, its ${centres} centres read from its marks alone`, async () => {
      const scheme = schemeOf([`${acyl}O`, acyl + TROPINE], [mapped]);
      // (the cage in space, its depth and the centres that shows with it, as Clean-up leaves it on a page)
      const input = fromSmiles(acyl + TROPINE);
      const laid = layout2D(input);
      const atoms = scheme.model.atoms.map((a) => {
        const i = a.id - 101;
        if (!(i >= 0 && i < input.atoms.length) || laid.depth[i] == null) return a;
        return { ...a, z: laid.depth[i]! * NOMINAL_BOND_LENGTH, ...(laid.solid[i] && input.atoms[i].tetra ? { stereoCentre: true } : {}) };
      });
      const model: Model = { ...scheme.model, atoms };
      const product = (m: Model): Model => {
        const ids = new Set([101]);
        for (const id of ids) for (const b of m.bonds) if (b.a === id || b.b === id) ids.add(b.a).add(b.b);
        return { atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a)) };
      };
      expect(stereoOf(product(model)).centres.size).toBe(centres);
      const { doc, store } = canvas(model, scheme.arrows);
      await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, reaction: "alike" }).catch((e: unknown) => expect(e).toBeInstanceOf(NotAllAsAsked));
      expect(inSolid(product(doc.getState().model))).toBeGreaterThan(0);
      await cleanUp(store, null, { ...FLAT, reaction: "alike" }).catch((e: unknown) => expect(e).toBeInstanceOf(NotAllAsAsked));
      const flat = product(doc.getState().model);
      expect(inSolid(flat)).toBe(0);
      expect(stereoOf(marksAlone(flat)).centres.size).toBe(centres);
      expect(compared(stereoOf(product(model)), stereoOf(marksAlone(flat)))).toEqual([]);
    }, 120000);
});

describe("Perspective Flat, where no flat drawing reads: nothing moves, and why", () => {
  const refused: [string, string, string][] = [
    ["adamantane", "C1C2CC3CC1CC(C2)C3", NOT_DRAWN_FLAT.crossed],
    // (its one centre outside the cage, marked in any drawing: refused all the same, by what is drawn)
    ["1-(1-adamantyl)ethanol, one hand", "C[C@H](O)C12CC3CC(CC(C3)C1)C2", NOT_DRAWN_FLAT.crossed],
    // (its amine a stereocentre's: no Ad written in the cage's place, whatever that would hide)
    ["rimantadine, one hand", "C[C@H](N)C12CC3CC(CC(C3)C1)C2", NOT_DRAWN_FLAT.crossed],
    ["memantine", "CC12CC3CC(C)(C1)CC(N)(C3)C2", NOT_DRAWN_FLAT.crossed],
    ["cubane", "C12C3C4C1C5C2C3C45", NOT_DRAWN_FLAT.crossed],
  ];
  for (const [name, smiles, why] of refused)
    it(`${name}: "${why}."`, async () => {
      const before = await placed(smiles);
      const { doc, store } = canvas(before);
      await expect(cleanUp(store, null, FLAT)).rejects.toThrow(new CleanUpRefused([{ formula: "", why, said: true }], 1).message);
      expect(doc.getState().model).toEqual(before);
    }, 120000);

  it("says each reason in a sentence of its own", () => {
    expect(NOT_DRAWN_FLAT).toEqual({
      crossed: "This structure cannot be drawn flat: bonds of its rings would cross",
      covered: "This structure cannot be drawn flat: parts of it would lie on each other",
      unshown: "This structure cannot be drawn flat: a stereocentre or a double bond of it would not read as it is",
    });
    expect(new CleanUpRefused([{ formula: "C10H16", why: NOT_DRAWN_FLAT.crossed, said: true }], 1).message).toBe("This structure cannot be drawn flat: bonds of its rings would cross.");
  });

  it("beside one that can be: that one is laid flat, the other left as it is and named by its formula", async () => {
    const [c, a] = [await placed(CAMPHOR), await placed("C1C2CC3CC1CC(C2)C3")];
    const by = nextFree(c);
    const both: Model = {
      atoms: [...c.atoms, ...a.atoms.map((x) => ({ ...x, id: x.id + by, x: x.x + 30 }))],
      bonds: [...c.bonds, ...a.bonds.map((b) => ({ ...b, id: b.id + by, a: b.a + by, b: b.b + by, ...(b.narrow != null ? { narrow: b.narrow + by } : {}) }))],
    };
    const { doc, store } = canvas(both);
    await expect(cleanUp(store, null, FLAT)).rejects.toThrow(`Clean-up left 1 of 2 structures as drawn - C10H16: ${NOT_DRAWN_FLAT.crossed}.`);
    const after = doc.getState().model;
    expect(after.atoms.filter((x) => x.id < by && x.stereoCentre)).toEqual([]);
    const other = new Set(both.atoms.filter((x) => x.id > by).map((x) => x.id));
    expect(after.atoms.filter((x) => other.has(x.id))).toEqual(both.atoms.filter((x) => other.has(x.id)));
  }, 120000);
});

describe("what Perspective asks of the layout", () => {
  it("Auto: nothing; Flat: every ring system of two rings and more, no ring on its own - of 1-cyclohexyladamantane, the cage's ten atoms", async () => {
    const m = await placed("C1CCCCC1C12CC3CC(CC(C3)C1)C2");
    const job = layoutJob(m);
    expect(withRingsAsAsked(job, "auto")).toBe(job);
    expect(ringsAskedFlat(job).size).toBe(0);
    const flat = withRingsAsAsked(job, "flat");
    expect(flat.input.ringsFlat).toBe(true);
    expect(ringsAskedFlat(flat).size).toBe(10);
  }, 60000);
});
