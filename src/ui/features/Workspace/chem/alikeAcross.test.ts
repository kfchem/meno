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
import type { Arrow, ArrowAtomMap, Model } from "../store/types";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { identity } from "../../../../lib/chem/identity";
import { chair, haworth } from "../../../../lib/layout/testdata/projections";
import { ALIKE_NOT_TURNED, mappedSteps, saysWayRound, SHARE_TOO_LITTLE, stepsHolding } from "./alikeAcross";
import { reactionOf } from "./atomMap";
import { cleanUp, CleanUpRefused, NotAllAsAsked } from "./cleanUp";
import { cleanUpRowsAt } from "./cleanUpRows";
import { nextFree } from "./engineLayout";
import { identityOfDrawn } from "./identityOf";
import { drawnAt, heavyIds, heldMap, levelArrow, schemeOf } from "./testdata/reactionStep";
import { SLANTWISE, SLANTWISE_SMILES, slantwise, type Slantwise } from "./testdata/slantwiseRings";
import { inPerspective, middleOf, nearestWay } from "./wayRound";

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
/** The map `map` of the same atoms where `m` now has them: a drawing seen in a mirror, its map made of it. */
const mapMoved = (map: ArrowAtomMap, m: Model): ArrowAtomMap => {
  const [before, after] = [map.reactant, map.product].map((side) => side.drawnFrom!.map((id) => id!));
  return heldMap(m, before, after, new Map(map.maps[0].flatMap((i, j) => (i >= 0 ? [[after[j], before[i]] as const] : []))));
};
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
      expect(alike.said, what).toBeInstanceOf(NotAllAsAsked);
      expect(alike.said!.message, what).toBe(SHARE_TOO_LITTLE);
      expect([...(alike.said as NotAllAsAsked).atoms].sort((a, b) => a - b), what).toEqual(alike.model.atoms.map((a) => a.id).sort((a, b) => a - b));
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
    expect(alike.said).toBeInstanceOf(NotAllAsAsked);
    expect(alike.said!.message).toBe(ALIKE_NOT_TURNED);
    expect(alike.model).toEqual(own.model);
  });

  // (a chair or a Haworth ring with no depth, as one drawn bond by bond or read from a file or a figure has none: read by which of its atoms
  //  lie lower on the page, so another compound once turned - which Clean-up, keeping it as it lies, must not do)
  const GLUCOSYL = "[C@@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O";
  const CELLOBIOSYL = "[C@@H]2O[C@H](CO)[C@@H](O[C@@H]3O[C@H](CO)[C@@H](O)[C@H](O)[C@H]3O)[C@H](O)[C@H]2O";
  const MENTHOL = "CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O";
  const otherHand = (s: string) => s.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));
  const centresIn = (text: string) => (text.match(/@+/g) ?? []).length;
  it.each([
    ["phenyl glucoside", "c1ccccc1O", GLUCOSYL, 7, 5],
    ["benzyl glucoside", "c1ccccc1CO", GLUCOSYL, 8, 5],
    ["menthyl glucoside", MENTHOL, GLUCOSYL, 11, 8],
    ["phenyl cellobioside", "c1ccccc1O", CELLOBIOSYL, 7, 10],
  ] as const)("a chair with no depth keeps every centre, either hand of the compound: %s", async (_name, alcohol, sugar, shared, centres) => {
    let asked = 0;
    for (const mirrored of [false, true]) {
      // (the scheme's drawing gives no atom a depth: its sugars are chairs without one. The other hand is the same drawing seen in a mirror)
      const { model: drawn, arrows, ids } = schemeOf([alcohol, alcohol + sugar], [shared]);
      const model: Model = mirrored ? { atoms: drawn.atoms.map((a) => ({ ...a, x: -a.x })), bonds: drawn.bonds } : drawn;
      const steps = mirrored ? arrows.map((a) => ({ ...a, x: -a.x, angle: Math.PI, atomMap: mapMoved(a.atomMap!, model) })) : arrows;
      const smiles = mirrored ? otherHand(alcohol + sugar) : alcohol + sugar;
      const said = identity(fromSmiles(smiles)).text;
      expect(pieceOf(model, 101).atoms.some((a) => a.z != null)).toBe(false);
      expect(inPerspective(pieceOf(model, 101))).toBe(true);
      expect(centresIn(said)).toBe(centres);
      expect(identityOf(model, 101)).toBe(said);
      const own = await cleaned(model, steps, OWN);
      const alike = await cleaned(model, steps, ALIKE);
      expect(identityOf(alike.model, 101)).toBe(said);
      // (left as on its own; and said, where it would have been turned - not where it lies as the alcohol does already)
      const turn = wayOf(own.model, ids[1], ids[0], shared) !== "0";
      if (turn) asked++;
      expect(alike.said?.message ?? null).toBe(turn ? ALIKE_NOT_TURNED : null);
      expect(alike.model).toEqual(own.model);
      // (done again, the same)
      const again = await cleaned(alike.model, alike.arrows, ALIKE);
      expect(identityOf(again.model, 101)).toBe(said);
    }
    expect(asked).toBeGreaterThan(0);
  }, 60_000);

  it.each([
    ["a chair of cyclohexane with two groups", chair({ 0: { place: "equatorial", el: "O", hs: 0 }, 1: "equatorial" }), 6, 2],
    ["a Haworth ring", haworth([true, false, true, false, true]), 6, 5],
  ] as const)("so too %s drawn by hand, either hand of it", async (_name, d, o, centres) => {
    let asked = 0;
    for (const side of [1, -1]) {
      // (its first group's O given a phenyl, the ring that phenol before the arrow has)
      const on = d.atoms[d.bonds.find((b) => b.b === o)!.a];
      const out = Math.atan2(d.atoms[o].y - on.y, d.atoms[o].x - on.x);
      const ring = [0, 1, 2, 3, 4, 5].map((i) => ({ x: d.atoms[o].x + 3 * Math.cos(out) - 1.5 * Math.cos(out + (i * Math.PI) / 3), y: d.atoms[o].y + 3 * Math.sin(out) - 1.5 * Math.sin(out + (i * Math.PI) / 3) }));
      const atoms = [...ring.map((p) => ({ ...p, el: "C" })), ...d.atoms.map((a) => ({ x: a.x, y: a.y, el: a.el ?? "C" }))];
      // (its nearest atom two bonds after the arrow's head)
      const near = Math.min(...atoms.map((a) => side * a.x));
      const right: Model = {
        atoms: atoms.map((a, i) => ({ id: 101 + i, x: 10 * k + (side * a.x - near) * (k / 1.5), y: a.y * (k / 1.5), r: 0.9, el: a.el })),
        bonds: [...ring.map((_, i) => ({ a: i, b: (i + 1) % 6, order: i % 2 ? 1 : 2 })), { a: 0, b: 6 + o, order: 1 }, ...d.bonds.map((b) => ({ a: b.a + 6, b: b.b + 6, order: b.order }))].map((b, i) => ({ id: 201 + i, a: 101 + b.a, b: 101 + b.b, order: b.order as 1 | 2 | 3 })),
      };
      const phenol = fromSmiles("c1ccccc1O");
      const left = drawnAt(phenol, 1, 0, 0);
      const model: Model = { atoms: [...left.atoms, ...right.atoms], bonds: [...left.bonds, ...right.bonds] };
      const before = heavyIds(model, 1, phenol.atoms.length);
      const after = right.atoms.map((a) => a.id);
      const phenoxy = [101, 102, 103, 104, 105, 106, 107 + o].map((id, i) => [id, before[(i === 6 ? 6 : (i + 5) % 6)]] as const);
      const arrow = { ...levelArrow(9001, 4 * k, 8 * k, 0), atomMap: heldMap(model, before, after, new Map(phenoxy)) };
      expect(mappedSteps(model, [arrow], [])).toHaveLength(1);
      const was = identityOf(model, 101);
      expect(centresIn(was)).toBe(centres);
      const own = await cleaned(model, [arrow], OWN);
      const alike = await cleaned(model, [arrow], ALIKE);
      expect(own.said).toBeNull();
      expect(identityOf(alike.model, 101)).toBe(was);
      const turn = wayOf(own.model, phenoxy.map(([p]) => p), phenoxy.map(([, r]) => r), 7) !== "0";
      if (turn) asked++;
      expect(alike.said?.message ?? null).toBe(turn ? ALIKE_NOT_TURNED : null);
      expect(alike.model).toEqual(own.model);
    }
    expect(asked).toBeGreaterThan(0);
  }, 60_000);

  it("a Haworth ring the turn would leave read as no projection is held: turned over and a quarter turn, none of its centres would be read", async () => {
    // (beta-D-glucopyranose drawn by hand, no depth; tetrahydropyran before the arrow, mapped to its ring)
    const d = haworth([true, false, true, false, true]);
    const right: Model = {
      atoms: d.atoms.map((a, i) => ({ id: 101 + i, x: 10 * k + a.x * (k / 1.5), y: a.y * (k / 1.5), r: 0.9, el: a.el ?? "C" })),
      bonds: d.bonds.map((b, i) => ({ id: 201 + i, a: 101 + b.a, b: 101 + b.b, order: b.order as 1 | 2 | 3 })),
    };
    const left = drawnAt(fromSmiles("O1CCCCC1"), 1, 0, 0);
    const model: Model = { atoms: [...left.atoms, ...right.atoms], bonds: [...left.bonds, ...right.bonds] };
    const [before, after] = [heavyIds(model, 1, 6), right.atoms.map((a) => a.id)];
    const arrow = { ...levelArrow(9001, 4 * k, 7 * k, 0), atomMap: heldMap(model, before, after, new Map(before.map((id, i) => [after[i], id]))) };
    const was = identityOf(model, 101);
    expect(centresIn(was)).toBe(5);
    const own = await cleaned(model, [arrow], OWN);
    expect(wayOf(own.model, after, before, 6)).toBe("-90 over");
    const alike = await cleaned(model, [arrow], ALIKE);
    expect(alike.said!.message).toBe(ALIKE_NOT_TURNED);
    expect(alike.model).toEqual(own.model);
    expect(identityOf(alike.model, 101)).toBe(was);
  }, 60_000);

  it.each(Object.keys(SLANTWISE) as Slantwise[])("a ring with its near edge bold, read as no projection where it lies, is held where the turn would have it read as one, and turned where not: %s", async (name) => {
    // (none of its five centres is read; laid out it is a flat ring, that edge bold still, read as a Haworth ring at some turns)
    const right = slantwise(name, 101, 1, 12 * k);
    expect(inPerspective(right)).toBe(false);
    expect(centresIn(identityOf(right, 101))).toBe(0);
    for (const [before, held] of [
      [SLANTWISE_SMILES, true],
      ["CC(C)O", false],
    ] as const) {
      // (before the arrow the same glucoside drawn flat, mapped atom to atom - or isopropanol, mapped to the aglycone)
      const n = before.length > 6 ? 15 : 4;
      const left = drawnAt(fromSmiles(before), 1, 0, 0);
      const model: Model = { atoms: [...left.atoms, ...right.atoms], bonds: [...left.bonds, ...right.bonds] };
      const [ids, after] = [heavyIds(model, 1, n), right.atoms.map((a) => a.id)];
      const arrow = { ...levelArrow(9001, 5 * k, 8 * k, 0), atomMap: heldMap(model, ids, after, new Map(ids.map((id, i) => [after[i], id]))) };
      const own = await cleaned(model, [arrow], OWN);
      const alike = await cleaned(model, [arrow], ALIKE);
      expect(own.said).toBeNull();
      expect(wayOf(own.model, after, ids, n)).not.toBe("0");
      expect(centresIn(identityOf(alike.model, 101))).toBe(0);
      expect(identityOf(alike.model, 101)).toBe(identityOf(model, 101));
      if (held) {
        expect(alike.said).toBeInstanceOf(NotAllAsAsked);
        expect(alike.said!.message).toBe(ALIKE_NOT_TURNED);
        expect(alike.model).toEqual(own.model);
      } else {
        expect(alike.said).toBeNull();
        expect(wayOf(alike.model, after, ids, n)).toBe("0");
      }
    }
  }, 60_000);

  it("a cage laid out flat is turned as any flat ring system is: only what the drawing shows in perspective is not", async () => {
    // (benzobicyclo[3.2.1]octene, a cage by its rings, which the layout draws flat; o-xylene before the arrow)
    const { model, arrows, ids } = schemeOf(["c1ccc(c(c1)C)C", "c1ccc2c(c1)CC1CCC2C1"], [6]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(inPerspective(pieceOf(own.model, 101))).toBe(true);
    expect(pieceOf(own.model, 101).atoms.some((a) => a.z != null)).toBe(false);
    expect(wayOf(own.model, ids[1], ids[0], 6)).not.toBe("0");
    expect(alike.said).toBeNull();
    expect(wayOf(alike.model, ids[1], ids[0], 6)).toBe("0");
    expect(identityOf(alike.model, 101)).toBe(identityOf(model, 101));
  }, 60_000);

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
