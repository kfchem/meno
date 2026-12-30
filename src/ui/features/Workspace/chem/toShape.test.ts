/**
 * *Shape* (docs/EDITOR-2D.md, *Clean up with options*; chem/toShape): the drawing Clean-up makes, folded toward square, wide or tall,
 * through the one door - on the page as the person asks for it, among other structures, in a reaction scheme, with what is tied to its
 * atoms. What a fold is and which are made is lib/layout/foldToward's, asked in its own tests. Known answers, each stated against the
 * drawing Clean-up makes now.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { bondGiven, CLEAN_UP_DEFAULTS, optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import type { Relation } from "../../../../lib/chem/relation";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { CleanUpRefused, NotAllAsAsked } from "./cleanUpSaid";
import { cleanUpRowsAt } from "./cleanUpRows";
import { sameStereo } from "./sameStereo";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { apart, same } from "./testdata/oneDrawing";
import { drawnAt, schemeOf } from "./testdata/reactionStep";
import { ALIKE_NOT_SHAPED } from "./toShape";
import { NOT_TURNED } from "./wayRound";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => ({
    request: async (op: string, args: { smiles?: string }) => {
      if (op !== "from_smiles") throw new Error(`not asked here: ${op}`);
      const { flatMolfile } = await import("./testdata/flatSeed");
      return { molblock: flatMolfile(args.smiles!) };
    },
  }),
}));

const OLEIC = "CCCCCCCC/C=C\\CCCCCCCC(=O)O";
const CHOLESTEROL = "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C";
const GLUCOSE = "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O";
const HALF = "N[C@@H](C(C)C)C(=O)N[C@@H](CCCN)C(=O)N[C@@H](CC(C)C)C(=O)N[C@H](Cc2ccccc2)C(=O)N2CCC[C@H]2C(=O)";
const GRAMICIDIN_S = `N1${HALF.slice(1)}${HALF}`.replace(/C\(=O\)$/, "C1=O");
const DOES_NOT_FOLD = /^This structure does not fold to that shape\.?$/;

const asked = (options: Partial<CleanUpOptions>): CleanUpOptions => ({ ...CLEAN_UP_DEFAULTS, ...options });
const placed = (smiles: string, from = 1, x = 0, y = 0) => drawnAt(fromSmiles(smiles), from, x, y);

/** A canvas holding `page`, as a workspace tab is put together. */
function canvas(page: Partial<WorkspaceDocument>) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), ...page, nextId: 20000, nextRelationId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}
/** `m` after one Clean-up of every structure, asked `options`. */
async function cleaned(m: Model, options: CleanUpOptions = CLEAN_UP_DEFAULTS): Promise<Model> {
  const { store } = canvas({ model: m });
  await cleanUp(store, null, options);
  return store.getState().model;
}
const only = (m: Model, from: number, to: number): Model => ({ atoms: m.atoms.filter((a) => a.id >= from && a.id < to), bonds: m.bonds.filter((b) => b.a >= from && b.a < to) });
/** The middle of a drawing's atoms, its drawn H's left out: a Clean-up draws those anew. */
const middle = ({ atoms }: Model) => {
  const of = atoms.filter((a) => a.el !== "H");
  return { x: of.reduce((s, a) => s + a.x, 0) / of.length, y: of.reduce((s, a) => s + a.y, 0) / of.length };
};
const ratio = (m: Model) => (Math.max(...m.atoms.map((a) => a.x)) - Math.min(...m.atoms.map((a) => a.x))) / (Math.max(...m.atoms.map((a) => a.y)) - Math.min(...m.atoms.map((a) => a.y)));
const at = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
const lengths = (m: Model) => new Map(m.bonds.map((b) => [b.id, Math.hypot(at(m, b.a).x - at(m, b.b).x, at(m, b.a).y - at(m, b.b).y) / L]));
/** The angle a bond lies at, in degrees from level, 0 to 180. */
const lying = (m: Model, id: number) => {
  const b = m.bonds.find((x) => x.id === id)!;
  return ((Math.atan2(at(m, b.b).y - at(m, b.a).y, at(m, b.b).x - at(m, b.a).x) * 180) / Math.PI + 360) % 180;
};
/** The refusal of a Clean-up asked `options`, and the page after it. */
async function refused(m: Model, options: CleanUpOptions) {
  const { store } = canvas({ model: m });
  const before = store.getState().model;
  const why = await cleanUp(store, null, options).then(
    () => null,
    (e: unknown) => e as CleanUpRefused,
  );
  return { why, untouched: store.getState().model === before };
}

describe("Clean up with options, Shape", () => {
  it("As it comes is the key's drawing, to the bit", async () => {
    for (const smiles of [OLEIC, CHOLESTEROL]) {
      const m = placed(smiles);
      expect(await cleaned(m, asked({ shape: "asItComes" }))).toEqual(await cleaned(m));
    }
  }, 60000);

  it("draws oleic acid Square and cholesterol Tall: the shape, every bond's length and every configuration as the key's, about the same middle; one step, undone and redone; and again, nothing moves", async () => {
    for (const [smiles, shape, least, most] of [
      [OLEIC, "square", 2 / 3, 1.5],
      [CHOLESTEROL, "tall", 0.35, 0.7],
    ] as const) {
      const m = placed(smiles);
      const plain = await cleaned(m);
      const { doc, store } = canvas({ model: m });
      await cleanUp(store, null, asked({ shape }));
      const after = store.getState().model;
      expect(ratio(after), smiles).toBeGreaterThan(least);
      expect(ratio(after), smiles).toBeLessThan(most);
      expect(sameStereo(m, after)).toBe(true);
      const was = lengths(plain);
      for (const [id, l] of lengths(after)) expect(l, `bond ${id}`).toBeCloseTo(was.get(id)!, 9);
      expect(middle(after).x).toBeCloseTo(middle(plain).x, 6);
      expect(middle(after).y).toBeCloseTo(middle(plain).y, 6);
      doc.undo();
      expect(store.getState().model).toEqual(m);
      doc.redo();
      expect(store.getState().model).toEqual(after);
      expect(same(apart(after, await cleaned(after, asked({ shape }))))).toBe(true);
      // (and the next plain Clean-up gives the usual drawing: nothing of the shape is kept)
      expect(same(apart(plain, await cleaned(after)))).toBe(true);
    }
  }, 120000);

  it("leaves benzene asked Wide as it lies, and says so in one sentence; of several structures the others are folded all the same", async () => {
    const wide = asked({ shape: "wide" });
    const { why, untouched } = await refused(placed("c1ccccc1"), wide);
    expect(why).toBeInstanceOf(CleanUpRefused);
    expect(why!.message).toMatch(DOES_NOT_FOLD);
    expect(untouched).toBe(true);
    const [ring, chain] = [placed("c1ccccc1", 1, 0, 0), placed(OLEIC, 101, 40, 0)];
    const { store } = canvas({ model: { atoms: [...ring.atoms, ...chain.atoms], bonds: [...ring.bonds, ...chain.bonds] } });
    await expect(cleanUp(store, null, wide)).rejects.toThrow(/does not fold to that shape/);
    const after = store.getState().model;
    expect(only(after, 1, 100)).toEqual(ring);
    expect(ratio(only(after, 101, 200))).toBeLessThan(3);
    // (an atom alone beside them has no shape: nothing said of it)
    const lone = canvas({ model: { atoms: [...chain.atoms, { id: 900, x: 0, y: 0, r: 0.9, el: "Na", charge: 1 }], bonds: chain.bonds } });
    await cleanUp(lone.store, null, wide);
    expect(at(lone.store.getState().model, 900)).toMatchObject({ x: 0, y: 0 });
  }, 120000);

  it("says that gramicidin S, a third wider than high, does not fold to a square, nor wide after it, and draws it as it comes", async () => {
    const m = placed(GRAMICIDIN_S);
    const plain = await cleaned(m);
    expect(ratio(plain)).toBeGreaterThan(1.25);
    expect(ratio(plain)).toBeLessThan(1.4);
    // (as it was read, drawn as it comes; and again on that drawing, which stays: said each time, about its atoms)
    for (const from of [m, plain]) {
      const { store, doc } = canvas({ model: from });
      for (const shape of ["wide", "square"] as const) {
        const why = await cleanUp(store, null, asked({ shape })).then(() => null, (e: unknown) => e);
        expect(why, shape).toBeInstanceOf(NotAllAsAsked);
        expect((why as NotAllAsAsked).message, shape).toBe("This structure does not fold to that shape.");
        expect(new Set((why as NotAllAsAsked).atoms).size, shape).toBe(m.atoms.length);
        expect(same(apart(plain, store.getState().model)), shape).toBe(true);
      }
      doc.undo();
    }
    // (turned a quarter it is higher than wide: made, and nothing said; benzene is about square, and tetracene wide)
    expect(ratio(await cleaned(m, asked({ shape: "tall" })))).toBeLessThan(0.8);
    await cleaned(placed("c1ccccc1"), asked({ shape: "square" }));
    await cleaned(placed("c1ccc2cc3cc4ccccc4cc3cc2c1"), asked({ shape: "wide" }));
  }, 120000);

  it("keeps the way round picked besides: a bond level or upright lies so; As it lies keeps the rings a quarter round; neither is turned out of it to fit", async () => {
    const m = placed(OLEIC);
    const double = m.bonds.find((b) => b.order === 2)!.id;
    for (const [lies, angle] of [["level", 0], ["upright", 90]] as const) {
      const read = optionsRead({ wayRound: bondGiven(double, lies), shape: "square" });
      const after = await cleaned(m, read.ok ? read.options : undefined);
      const off = Math.abs(lying(after, double) - angle);
      expect(Math.min(off, 180 - off), lies).toBeLessThan(1e-6);
      expect(ratio(after), lies).toBeLessThan(2);
      expect(sameStereo(m, after)).toBe(true);
    }
    // (cholesterol as the key draws it, turned a quarter by hand: asked Tall as it lies, it has the shape, and stays so)
    const plain = await cleaned(placed(CHOLESTEROL));
    const c = middle(plain);
    const turned = { ...plain, atoms: plain.atoms.map((a) => ({ ...a, x: c.x - (a.y - c.y), y: c.y + (a.x - c.x) })) };
    const lies = asked({ wayRound: "asItLies", shape: "tall" });
    expect(same(apart(turned, await cleaned(turned, lies)))).toBe(true);
    // (asked Wide as it lies: folded, if at all, never turned back - its rings' bonds lie as they lay)
    const wide = await cleaned(turned, asked({ wayRound: "asItLies", shape: "wide" })).catch(() => turned);
    const ring = turned.bonds.filter((b) => b.order === 2)[0].id;
    expect(lying(wide, ring)).toBeCloseTo(lying(turned, ring), 6);
  }, 120000);

  it("folds what hangs from a ring in perspective and leaves the ring as it stands; with a way round picked besides, says why nothing moves", async () => {
    const style = styleOf(createWorkspaceDocument().getState().style);
    const m = withoutStereoOpen(await structureFromSmiles("CCCCCCCCCCCCCCCCO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O", style)) as Model;
    const plain = await cleaned(m);
    const deep = plain.atoms.filter((a) => a.z != null).map((a) => a.id);
    expect(deep.length).toBeGreaterThan(4);
    const after = await cleaned(m, asked({ shape: "square" }));
    expect(Math.abs(Math.log(ratio(after)))).toBeLessThan(Math.abs(Math.log(ratio(plain))) - 0.2);
    for (const id of deep) {
      expect(at(after, id).x - at(after, deep[0]).x).toBeCloseTo(at(plain, id).x - at(plain, deep[0]).x, 6);
      expect(at(after, id).y - at(after, deep[0]).y).toBeCloseTo(at(plain, id).y - at(plain, deep[0]).y, 6);
    }
    const { why, untouched } = await refused(m, asked({ shape: "square", wayRound: "asItLies" }));
    expect(why!.message).toContain(NOT_TURNED);
    expect(untouched).toBe(true);
  }, 120000);
});

describe("a structure folded with what is tied to it", () => {
  it("takes its atom numbers, an electron-pushing arrow on it and its own words with it, each on the atoms it was on, and gives all back with one undo", async () => {
    // (oleic acid, each atom's own number shown, its compound's words under it; a hydroxide beside it, an arrow from its O onto the acid's carbon and one from the C=O onto its O)
    const acid = placed(OLEIC);
    const [carbonyl, oxygen] = [acid.atoms[17], acid.atoms[18]];
    const hydroxide = { id: 501, x: carbonyl.x, y: carbonyl.y + 5 * L, r: 0.9, el: "O", charge: -1 };
    const pi = acid.bonds.find((b) => b.order === 2 && [b.a, b.b].includes(oxygen.id))!;
    const relations: Relation[] = [
      { id: 1, kind: "electrons", ends: [{ atom: 501 }, { atom: carbonyl.id }] },
      { id: 2, kind: "electrons", ends: [{ bond: pi.id }, { atom: oxygen.id }] },
    ];
    const low = Math.min(...acid.atoms.map((a) => a.y));
    const { doc, store } = canvas({
      model: { atoms: [...acid.atoms.map((a) => ({ ...a, numberShown: "order" as const })), hydroxide], bonds: acid.bonds },
      relations,
      captions: [{ id: 700, x: middle(acid).x, y: low - 2 * L, text: "Oleic acid", of: { atom: acid.atoms[0].id } }],
    });
    const before = doc.getState();
    await cleanUp(store, acid.atoms[0].id, asked({ shape: "square" }));
    const after = doc.getState();
    expect(ratio(only(after.model, 1, 100))).toBeLessThan(1.5);
    // (each number still shown, on its atom; both arrows on the atoms and bonds they were on; the words the acid's, below it)
    expect(after.model.atoms.filter((a) => a.id < 100).map((a) => [a.id, a.numberShown, a.numberText])).toEqual(acid.atoms.map((a) => [a.id, "order", { base: String(a.id) }]));
    expect(after.relations!.map((r) => [r.id, r.kind, r.ends])).toEqual(relations.map((r) => [r.id, r.kind, r.ends]));
    expect(after.captions).toHaveLength(1);
    expect(after.captions![0]).toMatchObject({ id: 700, text: "Oleic acid", of: { atom: acid.atoms[0].id } });
    expect(after.captions![0].y).toBeLessThan(Math.min(...only(after.model, 1, 100).atoms.map((a) => a.y)));
    // (the hydroxide, a structure of its own, where it was)
    expect(at(after.model, 501)).toEqual(at(before.model, 501));
    doc.undo();
    expect(doc.getState().model.atoms.map((a) => [a.id, a.x, a.y, a.numberShown])).toEqual(before.model.atoms.map((a) => [a.id, a.x, a.y, a.numberShown]));
    expect(doc.getState().model.bonds).toEqual(before.model.bonds);
    expect(doc.getState().relations).toEqual(before.relations);
    expect(doc.getState().captions).toEqual(before.captions);
  }, 60000);

  it("is folded in its place in a reaction scheme, about its own middle: the arrow, its words and the structure across it as they were", async () => {
    const { model, arrows } = schemeOf([OLEIC, "CCCCCCCCCCCCCCCCCC(=O)O"], [20], 12);
    const [before, after] = [only(model, 1, 101), only(model, 101, 201)];
    const words = { id: 700, x: arrows[0].x, y: arrows[0].y + 2 * L, text: "H2, Pd/C", arrow: arrows[0].id };
    const { store, doc } = canvas({ model, arrows, captions: [words] });
    const plain = await cleaned(before);
    await cleanUp(store, before.atoms[0].id, asked({ shape: "square" }));
    const now = store.getState().model;
    expect(ratio(only(now, 1, 101))).toBeLessThan(1.5);
    expect(middle(only(now, 1, 101)).x).toBeCloseTo(middle(plain).x, 6);
    expect(middle(only(now, 1, 101)).y).toBeCloseTo(middle(plain).y, 6);
    expect(only(now, 101, 201)).toEqual(after);
    expect(doc.getState().arrows).toEqual(arrows);
    expect(doc.getState().captions).toEqual([words]);
    // (and with Alike across the arrow picked besides, the product is folded too and set as the acid before it lies)
    const both = canvas({ model, arrows });
    await cleanUp(both.store, before.atoms[0].id, asked({ shape: "square", reaction: "alike" }));
    const [p, q] = [only(both.store.getState().model, 1, 101), only(both.store.getState().model, 101, 201)];
    for (const d of [p, q]) expect(Math.abs(Math.log(ratio(d)))).toBeLessThan(0.45);
  }, 120000);
});

describe("Shape with another option picked besides", () => {
  it("sets a salt's ions beside each other as they stood, the largest where it was: calcium palmitate Square, and back by the key; one undo each; another structure on the page stays", async () => {
    const PALMITATE = `${"C".repeat(15)}C(=O)[O-]`;
    // (two palmitates and their calcium in a row, as a layout sets them down; and an uncharged one below)
    const drawn = placed(PALMITATE, 1);
    const laid = await cleaned({ ...drawn, atoms: drawn.atoms.map((a) => (a.id === 18 ? { ...a, charge: -1 } : a)) });
    const wide = Math.max(...laid.atoms.map((a) => a.x)) - Math.min(...laid.atoms.map((a) => a.x));
    const row = (gap: number) => {
      const second = laid.atoms.map((a) => ({ ...a, id: a.id + 100, x: a.x + wide + gap }));
      const bonds = laid.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 }));
      const right = Math.max(...second.map((a) => a.x));
      return { atoms: [...laid.atoms, ...second, { id: 300, el: "Ca", charge: 2, x: right + gap, y: middle(laid).y }], bonds: [...laid.bonds, ...bonds] } as Model;
    };
    const salt = row(1.5 * L);
    const beside = placed("CCCCCCCCCCCC", 500, 0, -30 * L);
    const { store, doc } = canvas({ model: { atoms: [...salt.atoms, ...beside.atoms], bonds: [...salt.bonds, ...beside.bonds] } });
    const before = store.getState().model;
    const span = (m: Model, from: number, to: number, on: "x" | "y") => {
      const of = only(m, from, to).atoms.map((a) => a[on]);
      return [Math.min(...of), Math.max(...of)];
    };
    const gaps = (m: Model) => [span(m, 101, 200, "x")[0] - span(m, 1, 100, "x")[1], span(m, 300, 301, "x")[0] - span(m, 101, 200, "x")[1]].map((g) => g / L);
    await cleanUp(store, null, asked({ shape: "square" }));
    const square = store.getState().model;
    for (const from of [1, 101]) expect(ratio(only(square, from, from + 99))).toBeLessThan(2);
    expect(gaps(before)).toEqual([expect.closeTo(1.5, 6), expect.closeTo(1.5, 6)]);
    expect(gaps(square)).toEqual([expect.closeTo(1.5, 6), expect.closeTo(1.5, 6)]);
    // (the calcium level with the row it stands beside)
    const [low, high] = span(square, 101, 200, "y");
    expect(at(square, 300).y).toBeGreaterThan(low);
    expect(at(square, 300).y).toBeLessThan(high);
    expect(middle(only(square, 1, 100)).x).toBeCloseTo(middle(only(before, 1, 100)).x, 6);
    expect(middle(only(square, 500, 600))).toEqual({ x: expect.closeTo(0, 6), y: expect.closeTo(-30 * L, 6) });
    // (again: nothing moves; and the key's Clean-up, which unfolds them, lays none across another)
    await cleanUp(store, null, asked({ shape: "square" }));
    expect(store.getState().model.atoms.every((a) => Math.hypot(a.x - at(square, a.id).x, a.y - at(square, a.id).y) < 1e-6 * L)).toBe(true);
    await cleanUp(store, null);
    expect(gaps(store.getState().model)).toEqual([expect.closeTo(1.5, 6), expect.closeTo(1.5, 6)]);
    doc.undo();
    expect(store.getState().model.atoms.every((a) => Math.hypot(a.x - at(square, a.id).x, a.y - at(square, a.id).y) < 1e-6 * L)).toBe(true);
    doc.undo();
    expect(store.getState().model).toEqual(before);
  });

  it("with Alike across the arrow: a structure that lies as the one before the arrow and has lost the shape by it is said so; one that keeps it, nothing", async () => {
    const run = async (smiles: string[], shared: number, options: Partial<CleanUpOptions>) => {
      const { model, arrows } = schemeOf(smiles, [shared], 20);
      const { store } = canvas({ model, arrows });
      const said = await cleanUp(store, null, asked(options)).then(() => null, (e: Error) => e);
      return { said, product: only(store.getState().model, 101, 201) };
    };
    // (lauric acid Wide, one line; its dodecylamide, folded to be wide, is that line drawn on once it lies as the acid does)
    const amide = ["CCCCCCCCCCCC(=O)O", "CCCCCCCCCCCC(=O)NCCCCCCCCCCCC"];
    const [own, alike] = [await run(amide, 13, { shape: "wide" }), await run(amide, 13, { shape: "wide", reaction: "alike" })];
    expect(own.said).toBeNull();
    expect(ratio(own.product)).toBeLessThan(2.6);
    expect(ratio(alike.product)).toBeGreaterThan(3.5);
    expect(alike.said).toBeInstanceOf(NotAllAsAsked);
    expect(alike.said!.message).toBe(ALIKE_NOT_SHAPED);
    expect((await run([OLEIC, "CCCCCCCCCCCCCCCCCC(=O)O"], 20, { shape: "wide", reaction: "alike" })).said).toBeNull();
  }, 120000);

  it("with Perspective Flat: the flat drawing is folded, or turned in its plane, one bond still in front of the other; one with no flat drawing is refused for that", async () => {
    const BORNYL_STEARATE = "CC1(C)[C@@H]2CC[C@@]1(C)[C@H](C2)OC(=O)CCCCCCCCCCCCCCCCC";
    const from = placed(BORNYL_STEARATE);
    const flat = await cleaned(from, asked({ perspective: "flat" }));
    expect(ratio(flat)).toBeGreaterThan(5);
    const depths = (m: Model) => m.atoms.flatMap((a) => (a.z == null ? [] : [`${a.id} ${a.z.toFixed(6)}`])).sort();
    expect(depths(flat).length).toBeGreaterThan(0);
    // (and lying as it lay besides: a flat drawing, turned as any is)
    for (const wayRound of ["standard", "asItLies"] as const) {
      const square = await cleaned(from, asked({ perspective: "flat", shape: "square", wayRound }));
      expect(Math.abs(Math.log(ratio(square)))).toBeLessThan(0.35);
      expect(depths(square)).toEqual(depths(flat));
      expect(square.atoms.some((a) => a.stereoCentre)).toBe(false);
      expect(sameStereo(flat, square)).toBe(true);
    }
    const camphor = placed("CC1(C)C2CCC1(C)C(=O)C2");
    expect(ratio(await cleaned(camphor, asked({ perspective: "flat" })))).toBeGreaterThan(1.3);
    expect(ratio(await cleaned(camphor, asked({ perspective: "flat", shape: "tall" })))).toBeLessThan(0.77);
    // (adamantane, which folds to nothing tall either)
    for (const [cage, shape] of [["C1C2CC3CC1CC(C2)C3", "tall"], ["C1C2CC3CC1CC(C2)(C3)CCCCCCCCCCCCCC(=O)O", "square"]] as const) {
      await expect(cleaned(placed(cage), asked({ perspective: "flat", shape }))).rejects.toThrow("This structure cannot be drawn flat: bonds of its rings would cross");
    }
  }, 120000);
});

describe("where Shape is offered", () => {
  const offered = (m: Model, options?: Parameters<typeof cleanUpRowsAt>[2]) => cleanUpRowsAt(m, null, options).some((r) => r.field === "shape");
  it("for whole structures one of which can be turned or folded: not for an atom alone, one bond, or a sugar standing in perspective with nothing to fold", async () => {
    expect(offered(placed("c1ccccc1"))).toBe(true);
    expect(offered(placed("CCO"))).toBe(true);
    expect(offered(placed("O"))).toBe(false);
    expect(offered(placed("CO"))).toBe(false);
    // (glucose as a chair: its CH2OH folds at its bond to the ring; 1,6-anhydroglucose, a cage, has nothing to fold)
    expect(offered(await cleaned(placed(GLUCOSE)))).toBe(true);
    const cage = await cleaned(placed("C1C2C(C(C(C(O1)O2)O)O)O"));
    if (cage.atoms.some((a) => a.z != null)) expect(offered(cage)).toBe(false);
  }, 60000);
});
