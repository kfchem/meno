/**
 * *Clean up with options*, *Reaction*, *Alike across the arrow* (chem/alikeAcross; docs/EDITOR-2D.md, *Clean up with options*): known
 * answers on reaction steps drawn as the layout engine draws their SMILES, each step's atom map made by hand as *Atom map* keeps one
 * (testdata/reactionStep). Each structure is first cleaned up as on its own; how a structure after the arrow lies against the one before
 * it is read as the way round - a step of the lattice, turned over or not - that would set its mapped atoms nearest their partners'
 * places (chem/wayRound `nearestWay`): none, once drawn alike. Numbers measured on these drawings.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as k } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, Model } from "../store/types";
import { chair } from "../../../../lib/layout/testdata/projections";
import { ALIKE_NOT_TURNED, mappedSteps, saysWayRound, SHARE_TOO_LITTLE, stepsHolding } from "./alikeAcross";
import { reactionOf } from "./atomMap";
import { cleanUp, CleanUpRefused, NotDrawnAlike } from "./cleanUp";
import { cleanUpRowsAt } from "./cleanUpRows";
import { nextFree } from "./engineLayout";
import { identityOfDrawn } from "./identityOf";
import { heldMap, levelArrow, schemeOf } from "./testdata/reactionStep";
import { middleOf, nearestWay } from "./wayRound";

const OWN: CleanUpOptions = { ...CLEAN_UP_DEFAULTS, reaction: "own" };
const ALIKE: CleanUpOptions = { ...CLEAN_UP_DEFAULTS, reaction: "alike" };

// 1-methylnaphthalene brominated at its 4-position: the product comes out turned a half turn against it
const HALF_TURN = ["Cc1cccc2ccccc12", "Cc1ccc(c2ccccc12)Br"];
// anisole brominated at its 4-position: the product, a lone ring with groups on two opposite atoms, stands upright on that line on its
// own (docs/LAYOUT-2D.md), so it comes out turned over and turned 60 degrees against the starting material, which lies as any ring does
const BROMINATION = ["COc1ccccc1", "COc1ccc(cc1)Br"];
// a 2-methylcyclohexanol with two wedged centres, acetylated: the product comes out turned over and turned 120 degrees against it
const ACETYLATION = ["C[C@H]1CCCC[C@@H]1O", "C[C@H]1CCCC[C@@H]1OC(C)=O"];
// methyl benzoate to benzoic acid to benzoyl chloride (its first eight atoms the acid's): the acid comes out turned over and a half turn
// against the ester, the chloride as the acid
const TWO_STEPS = ["c1ccccc1C(=O)OC", "c1ccccc1C(=O)O", "c1ccccc1C(=O)Cl"];

/** A page holding `model` and `arrows`, its next name past its own. */
function canvas(model: Model, arrows: Arrow[]) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, arrows, nextId: Math.max(nextFree(model), ...arrows.map((a) => a.id + 1)) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/** The page after one Clean-up about `around` asked `options`, and what it said - none, where it said nothing. */
async function cleaned(model: Model, arrows: Arrow[], options: CleanUpOptions, around: number | null = null) {
  const { doc, store } = canvas(model, arrows);
  const said = await cleanUp(store, around, options).then(
    () => null,
    (e: unknown) => e as Error,
  );
  return { model: store.getState().model, arrows: store.getState().arrows, said, doc, store };
}

/** Each atom's place. */
const placesOf = (m: Model) => new Map(m.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));

/**
 * How the structure whose mapped atoms are the first `n` of `after` lies against the one of `before`, the first `n` of its own paired with
 * them: the way round, in degrees and turned over or not, that would set them nearest their partners - none, where it lies alike.
 */
function wayOf(m: Model, after: number[], before: number[], n: number): string {
  const at = placesOf(m);
  const w = nearestWay(at, at, after.slice(0, n).map((id, j) => [id, before[j]] as const), true);
  return `${Math.round((w.angle * 180) / Math.PI)}${w.over ? " over" : ""}`;
}

/** How far the mapped atoms stand from lying as their partners do, in bonds: the most any stands off the mean move from partner to it. */
function offAlike(m: Model, after: number[], before: number[], n: number): number {
  const at = placesOf(m);
  const moves = after.slice(0, n).map((id, j) => ({ x: at.get(id)!.x - at.get(before[j])!.x, y: at.get(id)!.y - at.get(before[j])!.y }));
  const mean = middleOf(moves);
  return Math.max(...moves.map((d) => Math.hypot(d.x - mean.x, d.y - mean.y))) / k;
}

/** A structure of `m` by the first id of its atoms: its atoms, its bonds. */
const pieceOf = (m: Model, from: number): Model => {
  const ids = new Set(m.atoms.filter((a) => a.id >= from && a.id < from + 100).map((a) => a.id));
  return { atoms: m.atoms.filter((a) => ids.has(a.id)), bonds: m.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)) };
};
const middleOfPiece = (m: Model, from: number) => middleOf(pieceOf(m, from).atoms);
const identityOf = (m: Model, from: number) => identityOfDrawn(pieceOf(m, from)).text;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

describe("Alike across the arrow: the product set the way round of the starting material", () => {
  it("a product that comes out turned a half turn is turned back to lie as the starting material lies, where it stands, the same compound", async () => {
    const { model, arrows, ids } = schemeOf(HALF_TURN, [11]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect([own.said, alike.said]).toEqual([null, null]);
    expect(wayOf(own.model, ids[1], ids[0], 11)).toBe("180");
    expect(r3(offAlike(own.model, ids[1], ids[0], 11))).toBe(3.963);
    expect(wayOf(alike.model, ids[1], ids[0], 11)).toBe("0");
    expect(r3(offAlike(alike.model, ids[1], ids[0], 11))).toBe(0);
    // (the starting material as on its own; the product where it stood, about its middle; the arrow where it was; the compound the same)
    expect(pieceOf(alike.model, 1)).toEqual(pieceOf(own.model, 1));
    const [m0, m1] = [middleOfPiece(own.model, 101), middleOfPiece(alike.model, 101)];
    expect(Math.hypot(m1.x - m0.x, m1.y - m0.y)).toBeLessThan(1e-9);
    expect(alike.arrows).toEqual(arrows);
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
  });

  it("a product that stands upright on its own, a lone ring on its two opposite groups, is laid as the starting material lies all the same, the same compound", async () => {
    const { model, arrows, ids } = schemeOf(BROMINATION, [8]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect([own.said, alike.said]).toEqual([null, null]);
    expect(wayOf(own.model, ids[1], ids[0], 8)).toBe("60 over");
    expect(r3(offAlike(own.model, ids[1], ids[0], 8))).toBe(3.25);
    expect(wayOf(alike.model, ids[1], ids[0], 8)).toBe("0");
    expect(r3(offAlike(alike.model, ids[1], ids[0], 8))).toBe(0);
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
  });

  it("a product that comes out mirrored is turned over, each wedge and hash exchanged so that it is the same compound, and turned to lie alike", async () => {
    const { model, arrows, ids } = schemeOf(ACETYLATION, [8]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect([own.said, alike.said]).toEqual([null, null]);
    expect(wayOf(own.model, ids[1], ids[0], 8)).toBe("120 over");
    expect(r3(offAlike(own.model, ids[1], ids[0], 8))).toBe(3.031);
    expect(wayOf(alike.model, ids[1], ids[0], 8)).toBe("0");
    expect(r3(offAlike(alike.model, ids[1], ids[0], 8))).toBe(0);
    // (the same compound, both centres stated: by its wedges and hashes, each exchanged)
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
    expect(identityOf(alike.model, 101)).toMatch(/@.*@/);
    const stereo = (m: Model) => pieceOf(m, 101).bonds.flatMap((b) => (b.stereo ? [`${b.id}:${b.stereo}`] : []));
    expect(stereo(own.model).length).toBe(2);
    expect(stereo(alike.model).map((s) => s.split(":")[0])).toEqual(stereo(own.model).map((s) => s.split(":")[0]));
    expect(stereo(alike.model).map((s) => s.split(":")[1])).toEqual(stereo(own.model).map((s) => (s.endsWith(":up") ? "down" : "up")));
    const [m0, m1] = [middleOfPiece(own.model, 101), middleOfPiece(alike.model, 101)];
    expect(Math.hypot(m1.x - m0.x, m1.y - m0.y)).toBeLessThan(1e-9);
  });

  it("done again changes nothing, and each structure stays at its own place: a product turned to lie alike, two of its centres' H drawn", async () => {
    // (6-aminopenicillanic acid's nitrogen acylated: benzylpenicillin, which comes out turned 30 degrees against it)
    const { model, arrows, ids } = schemeOf(["CC1(C)S[C@@H]2[C@H](N)C(=O)N2[C@H]1C(=O)O", "CC1(C)S[C@@H]2[C@H](NC(=O)Cc3ccccc3)C(=O)N2[C@H]1C(=O)O"], [7]);
    expect(wayOf((await cleaned(model, arrows, OWN)).model, ids[1], ids[0], 7)).toBe("-30");
    for (const options of [ALIKE, { ...ALIKE, wayRound: "asItLies" as const }]) {
      const { model: once, doc, store, said } = await cleaned(model, arrows, options);
      expect(said).toBeNull();
      expect(wayOf(once, ids[1], ids[0], 7)).toBe("0");
      expect(pieceOf(once, 101).atoms.filter((a) => a.el === "H").length).toBe(2);
      const middleOfHeavy = (m: Model, of: number[]) => middleOf(m.atoms.filter((a) => of.includes(a.id)));
      for (const of of ids) {
        const [m0, m1] = [middleOfHeavy(model, of), middleOfHeavy(once, of)];
        expect(Math.hypot(m1.x - m0.x, m1.y - m0.y) / k).toBeCloseTo(0, 9);
      }
      const steps = doc.history().undoDepth;
      for (let i = 0; i < 3; i++) await cleanUp(store, null, options);
      expect(store.getState().model).toBe(once);
      expect(doc.history().undoDepth).toBe(steps);
    }
  });

  it("a product that lies alike already is drawn as on its own", async () => {
    const { model, arrows, ids } = schemeOf(["CC(=O)c1ccccc1", "CC(O)c1ccccc1"], [9]);
    const own = await cleaned(model, arrows, OWN);
    expect(wayOf(own.model, ids[1], ids[0], 9)).toBe("0");
    expect((await cleaned(model, arrows, ALIKE)).model).toEqual(own.model);
  });

  it("is one step: one Undo takes the page back to before, Redo to after", async () => {
    const { model, arrows } = schemeOf(ACETYLATION, [8]);
    const alike = await cleaned(model, arrows, ALIKE);
    const after = alike.model;
    alike.doc.undo();
    expect(alike.store.getState().model).toEqual(model);
    alike.doc.redo();
    expect(alike.store.getState().model).toEqual(after);
  });
});

describe("Alike across the arrow: a scheme of several steps follows its first starting material", () => {
  it("each step follows the structure before its own arrow, set first: the chloride, which lay as the acid, turned over with it", async () => {
    const { model, arrows, ids } = schemeOf(TWO_STEPS, [9, 8]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect([own.said, alike.said]).toEqual([null, null]);
    expect([wayOf(own.model, ids[1], ids[0], 9), wayOf(own.model, ids[2], ids[1], 8)]).toEqual(["180 over", "0"]);
    expect(r3(offAlike(own.model, ids[2], ids[0], 8))).toBe(3.25);
    expect([wayOf(alike.model, ids[1], ids[0], 9), wayOf(alike.model, ids[2], ids[1], 8), wayOf(alike.model, ids[2], ids[0], 8)]).toEqual(["0", "0", "0"]);
    expect([r3(offAlike(alike.model, ids[1], ids[0], 9)), r3(offAlike(alike.model, ids[2], ids[0], 8))]).toEqual([0, 0]);
    // (the ester as on its own: never turned)
    expect(pieceOf(alike.model, 1)).toEqual(pieceOf(own.model, 1));
  });

  it("so too where the chloride stands near enough the acid to be read beside it on the first arrow: the step whose map pairs it sets it", async () => {
    const { model, arrows, ids } = schemeOf(TWO_STEPS, [9, 8], 4);
    // (read so: the first arrow's products both, the acid and the chloride)
    expect(reactionOf(model, arrows[0], []).products.length).toBe(2);
    const alike = await cleaned(model, arrows, ALIKE);
    expect([wayOf(alike.model, ids[1], ids[0], 9), wayOf(alike.model, ids[2], ids[1], 8)]).toEqual(["0", "0"]);
  });

  it("asked about the product - or the last product - follows the structure before the arrow all the same: the drawing asked about the starting material", async () => {
    const { model, arrows, ids } = schemeOf(TWO_STEPS, [9, 8]);
    const all = await cleaned(model, arrows, ALIKE);
    for (const around of [ids[0][0], ids[1][0], ids[2][3]]) expect((await cleaned(model, arrows, ALIKE, around)).model, `${around}`).toEqual(all.model);
    const one = schemeOf(BROMINATION, [8]);
    const fromProduct = await cleaned(one.model, one.arrows, ALIKE, one.ids[1][2]);
    expect(wayOf(fromProduct.model, one.ids[1], one.ids[0], 8)).toBe("0");
    expect(pieceOf(fromProduct.model, 1)).toEqual(pieceOf((await cleaned(one.model, one.arrows, OWN)).model, 1));
  });

  it("takes in the steps joined through a structure, and no other: a step apart from them stands", () => {
    const { model, arrows } = schemeOf(TWO_STEPS, [9, 8]);
    const steps = mappedSteps(model, arrows, []);
    expect(steps.map((s) => s.arrow)).toEqual([9001, 9002]);
    expect(stepsHolding(steps, [1]).map((s) => s.arrow)).toEqual([9001, 9002]);
    expect(stepsHolding(steps, [203]).map((s) => s.arrow)).toEqual([9001, 9002]);
    expect(stepsHolding(steps, [9999]).map((s) => s.arrow)).toEqual([]);
  });
});

describe("Alike across the arrow: what is not drawn alike", () => {
  it("two mapped atoms, or mapped atoms all in one line, say too little: each structure cleaned up on its own, that said about both", async () => {
    for (const [smiles, n, what] of [[BROMINATION, 2, "two atoms"], [["CC#CC", "CC#CCO"], 4, "four atoms in a line"]] as const) {
      const { model, arrows } = schemeOf(smiles, [n]);
      const own = await cleaned(model, arrows, OWN);
      const alike = await cleaned(model, arrows, ALIKE);
      expect(alike.said, what).toBeInstanceOf(NotDrawnAlike);
      expect(alike.said!.message, what).toBe(SHARE_TOO_LITTLE);
      expect([...(alike.said as NotDrawnAlike).atoms].sort((a, b) => a - b), what).toEqual(alike.model.atoms.map((a) => a.id).sort((a, b) => a - b));
      expect(alike.model, what).toEqual(own.model);
    }
  });

  it("mapped atoms say a way round only off one line: two never; a chain's three; four a hair off a line, no more than drawing's noise, not", () => {
    const at = (pts: readonly (readonly [number, number])[]) => pts.map(([x, y]) => ({ x: x * k, y: y * k }));
    expect(saysWayRound(at([[0, 0], [1, 0.5]]))).toBe(false);
    expect(saysWayRound(at([[0, 0], [0.866, 0.5], [1.732, 0]]))).toBe(true);
    // (the most such four lie off their line, in bonds: 0.01 - within the 0.05 that counts as one line)
    expect(saysWayRound(at([[0, 0], [1, 0.01], [2, -0.01], [3, 0]]))).toBe(false);
    expect(saysWayRound(at([[0, 0], [1, 0.2], [2, -0.2], [3, 0]]))).toBe(true);
  });

  it("a product holding a ring system drawn in perspective is never turned: said, cleaned up on its own", async () => {
    // (a chair, and the same chair turned a quarter turn by hand after an arrow, mapped atom to atom)
    const d = chair({ 0: "equatorial" });
    const at = (from: number, dx: number, turn: boolean): Model => ({
      atoms: d.atoms.map((a, i) => ({ id: from + i, x: dx + (turn ? -a.y : a.x) * k, y: (turn ? a.x : a.y) * k, r: 0.9, el: a.el ?? "C", ...(a.z != null ? { z: a.z * k } : {}), ...(a.centre ? { stereoCentre: true as const } : {}) })),
      bonds: d.bonds.map((b, i) => ({ id: from + 50 + i, a: from + b.a, b: from + b.b, order: b.order as 1 | 2 | 3 })),
    });
    const [left, right] = [at(1, 0, false), at(101, 12 * k, true)];
    const model: Model = { atoms: [...left.atoms, ...right.atoms], bonds: [...left.bonds, ...right.bonds] };
    const ids = (m: Model) => m.atoms.map((a) => a.id);
    const arrow = { ...levelArrow(9001, 4 * k, 8 * k, 0), atomMap: heldMap(model, ids(left), ids(right), new Map(ids(right).map((id, j) => [id, ids(left)[j]]))) };
    const own = await cleaned(model, [arrow], OWN);
    const alike = await cleaned(model, [arrow], ALIKE);
    expect(alike.said).toBeInstanceOf(NotDrawnAlike);
    expect(alike.said!.message).toBe(ALIKE_NOT_TURNED);
    expect(alike.model).toEqual(own.model);
  });

  it("what else was left as drawn is said first, then what was not drawn alike", () => {
    const left = new CleanUpRefused([{ formula: "C4H10", why: "it would put one atom on another, so nothing was moved" }], 3, SHARE_TOO_LITTLE);
    expect(left.message).toBe("Clean-up left 1 of 3 structures as drawn - C4H10: it would put one atom on another, so it was left as it is. These structures share too little to be drawn alike.");
    expect(new CleanUpRefused([{ formula: "C4H10", why: "it would put one atom on another, so nothing was moved" }], 3).message).toBe("Clean-up left 1 of 3 structures as drawn - C4H10: it would put one atom on another, so it was left as it is.");
  });
});

describe("Clean up with options lists Reaction only where a step is mapped", () => {
  it("for a structure of a step whose atom map is made: before the arrow or after it; for none where the arrow keeps no map, or a map no longer standing, or the structure lies in no step", () => {
    const { model, arrows, ids } = schemeOf(BROMINATION, [8]);
    const listed = (m: Model, a: Arrow[], around: number) => cleanUpRowsAt(m, around, {}, { arrows: a, pluses: [] }).some((r) => r.field === "reaction");
    expect([listed(model, arrows, ids[0][0]), listed(model, arrows, ids[1][0])]).toEqual([true, true]);
    // (the arrow keeping no map)
    const bare = arrows.map(({ atomMap: _m, ...a }) => a);
    expect([listed(model, bare, ids[0][0]), listed(model, bare, ids[1][0])]).toEqual([false, false]);
    // (the product edited since the map was made: an atom added)
    const edited: Model = { ...model, atoms: [...model.atoms, { id: 190, x: 40, y: 0, r: 0.9, el: "C" }], bonds: [...model.bonds, { id: 191, a: ids[1][0], b: 190, order: 1 }] };
    expect(listed(edited, arrows, ids[1][0])).toBe(false);
    // (a structure apart from the step)
    const apart: Model = { ...model, atoms: [...model.atoms, { id: 601, x: 0, y: 40, r: 0.9, el: "C" }, { id: 602, x: k, y: 40, r: 0.9, el: "O" }], bonds: [...model.bonds, { id: 603, a: 601, b: 602, order: 1 }] };
    expect([listed(apart, arrows, 601), listed(apart, arrows, ids[0][0])]).toEqual([false, true]);
    // (a part of a structure of the step: options are for whole structures)
    expect(cleanUpRowsAt(model, ids[1][0], { part: true }, { arrows, pluses: [] }).some((r) => r.field === "reaction")).toBe(false);
  });
});

describe("Alike across the arrow: the skeleton both structures share held where it lies in the starting material", () => {
  // phenylalanine, its amine protected: the product comes out with its amine up, where the starting material's is down
  const PROTECTION = ["N[C@@H](Cc1ccccc1)C(=O)O", "N([C@@H](Cc1ccccc1)C(=O)O)C(=O)OC(C)(C)C"];
  // a mesylate displaced by cyanide with inversion: nine carbons kept, the centre the other hand
  const INVERSION = ["CCCCCC[C@@H](C)OS(C)(=O)=O", "CCCCCC[C@H](C)C#N"];
  // a ketone reduced, then the alcohol made the chloride: one skeleton through two steps
  const ONE_SKELETON = ["CC(c1ccc(CC(C)C)cc1)=O", "CC(c1ccc(CC(C)C)cc1)O", "CC(c1ccc(CC(C)C)cc1)Cl"];
  // a ring ketone widened to a seven-ring lactone: the ring is another ring, and what is left beside it is less than half the product
  const WIDENED = ["CC(C)C1CCC(C)CC1=O", "CC(C)C1CCC(C)CC(O1)=O"];

  it("a group put on leaves every atom of the starting material at its place, the same compound", async () => {
    const { model, arrows, ids } = schemeOf(PROTECTION, [12]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(alike.said).toBeNull();
    expect(r3(offAlike(own.model, ids[1], ids[0], 12))).toBeGreaterThan(1);
    expect(r3(offAlike(alike.model, ids[1], ids[0], 12))).toBe(0);
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
  });

  it("a centre inverted keeps its carbons at their places, its wedge a hash: the product's own configuration", async () => {
    const { model, arrows, ids } = schemeOf(INVERSION, [8]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(alike.said).toBeNull();
    expect(r3(offAlike(alike.model, ids[1], ids[0], 8))).toBe(0);
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
    const wedge = (from: number) => pieceOf(alike.model, from).bonds.flatMap((b) => (b.stereo ? [b.stereo] : []));
    expect([wedge(1).length, wedge(101).length]).toEqual([1, 1]);
    expect(wedge(1)).not.toEqual(wedge(101));
  });

  it("each step of a scheme holds the skeleton as the structure before it lies, so the whole scheme lies as its first", async () => {
    const { model, arrows, ids } = schemeOf(ONE_SKELETON, [12, 12]);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(alike.said).toBeNull();
    expect(r3(offAlike(alike.model, ids[1], ids[0], 12))).toBe(0);
    expect(r3(offAlike(alike.model, ids[2], ids[1], 12))).toBe(0);
  });

  it("a ring made another size is laid out as the layout lays it, turned alone: too little beside it to hold", async () => {
    const { model, arrows, ids } = schemeOf(WIDENED, [9]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(alike.said).toBeNull();
    // (each distance between two atoms of it as on its own: the drawing one rigid thing)
    const spans = (m: Model) => ids[1].flatMap((p, i) => ids[1].slice(i + 1).map((q) => { const at = placesOf(m); return r3(Math.hypot(at.get(p)!.x - at.get(q)!.x, at.get(p)!.y - at.get(q)!.y)); }));
    expect(spans(alike.model)).toEqual(spans(own.model));
  });
});
