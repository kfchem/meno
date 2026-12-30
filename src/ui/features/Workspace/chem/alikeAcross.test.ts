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
import { readingOf } from "../configuration/changes";
import { keptFrom, withKept } from "../configuration/kept";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Arrow, ArrowAtomMap, Caption, Model } from "../store/types";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { identity } from "../../../../lib/chem/identity";
import { chair, haworth } from "../../../../lib/layout/testdata/projections";
import { ALIKE_NOT_TURNED, saysWayRound, SHARE_TOO_LITTLE, stepsHolding } from "./alikeAcross";
import { mappedSteps } from "./mappedSteps";
import { reactionOf } from "./atomMap";
import { cleanUp } from "./cleanUp";
import { CleanUpRefused, NotAllAsAsked } from "./cleanUpSaid";
import { cleanUpRowsAt } from "./cleanUpRows";
import { nextFree } from "./pieces";
import { keepGiven } from "./givenKept";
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

/** How many of the mapped atoms lie as their partners do, the structure moved to where most do. */
function liesAsBefore(m: Model, after: number[], before: number[], n: number): number {
  const at = placesOf(m);
  const moves = after.slice(0, n).map((id, j) => ({ x: at.get(id)!.x - at.get(before[j])!.x, y: at.get(id)!.y - at.get(before[j])!.y }));
  return Math.max(...moves.map((d) => moves.filter((e) => Math.hypot(d.x - e.x, d.y - e.y) < 0.05 * k).length));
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

  it("so too where the steps stand near one another, four bonds between the acid and the chloride", async () => {
    const { model, arrows, ids } = schemeOf(TWO_STEPS, [9, 8], 4);
    // (the first arrow's product is the acid alone: the chloride stands beyond the next arrow)
    expect(reactionOf(model, arrows[0], [], arrows).products).toEqual([ids[1]]);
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

describe("Alike across the arrow: the skeleton both structures share held where it lies in the starting material", () => {
  // phenylalanine's methyl ester, its amine protected, the group drawn out for the atom map: the product comes out with ten of the thirteen
  // atoms they share elsewhere than they lie in the starting material
  const PROTECTION = ["N[C@@H](Cc1ccccc1)C(=O)OC", "N([C@@H](Cc1ccccc1)C(=O)OC)C(=O)OC(C)(C)C"];
  // a mesylate displaced by cyanide with inversion: eight carbons kept, the centre the other hand
  const INVERSION = ["CCCCC[C@@H](CC)OS(C)(=O)=O", "CCCCC[C@H](CC)C#N"];
  // a ketone reduced, then the alcohol made the chloride: one skeleton through two steps
  const ONE_SKELETON = ["CC(c1ccc(CC(C)C)cc1)=O", "CC(c1ccc(CC(C)C)cc1)O", "CC(c1ccc(CC(C)C)cc1)Cl"];
  // a ring ketone widened to a seven-ring lactone: the ring is another ring, and what is left beside it is less than half the product
  const WIDENED = ["CC(C)C1CCC(C)CC1=O", "CC(C)C1CCC(C)CC(O1)=O"];

  it("a group put on leaves every atom of the starting material at its place, the same compound", async () => {
    const { model, arrows, ids } = schemeOf(PROTECTION, [13]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(alike.said).toBeNull();
    expect(liesAsBefore(own.model, ids[1], ids[0], 13)).toBe(3);
    expect(r3(offAlike(alike.model, ids[1], ids[0], 13))).toBe(0);
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
  });

  it("a centre inverted keeps its carbons at their places, its wedge a hash: the product's own configuration", async () => {
    const { model, arrows, ids } = schemeOf(INVERSION, [8]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(alike.said).toBeNull();
    // (each laid out level by itself: its chain falls on the other's, but for the end of the short arm and what hangs from the centre)
    expect(liesAsBefore(own.model, ids[1], ids[0], 8)).toBe(6);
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

  it("a large group put on beside a chain leaves the ring and the chain at their places", async () => {
    const { model, arrows, ids } = schemeOf(["CCCCc1ccccc1", "CCCCc1ccccc1C(C)(C)C"], [10]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(liesAsBefore(own.model, ids[1], ids[0], 10)).toBe(3);
    expect(r3(offAlike(alike.model, ids[1], ids[0], 10))).toBe(0);
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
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

describe("Alike across the arrow: the skeleton held whatever else the two structures are drawn with", () => {
  // the skeletons these reactions keep, written first: an epoxide opened to its trans diol; a mesylate displaced with inversion
  const EPOXIDE = ["C[C@]12CC[C@@H](C(C)=C)C[C@H]1O2", "C[C@]12CC[C@@H](C(C)=C)C[C@@H]1O.O2"];
  const INVERSION = ["CCCCC[C@@H](CC)OS(C)(=O)=O", "CCCCC[C@H](CC)C#N"];

  /** `m` with the H of each centre whose one wedge is on another bond drawn, in the widest gap about the centre, and the wedge moved onto it: the same compound. */
  const hydrogensDrawn = (m: Model): Model => {
    const fromOf = (id: number) => id - ((id - 1) % 100); // (its structure's first id)
    const atoms = [...m.atoms];
    const bonds = [...m.bonds];
    for (const a of m.atoms) {
      const own = m.bonds.filter((b) => b.a === a.id || b.b === a.id);
      const wedged = own.filter((b) => b.stereo && b.narrow === a.id);
      if (own.length !== 3 || own.some((b) => b.order !== 1) || wedged.length !== 1) continue;
      const ways = own.map((b) => m.atoms.find((q) => q.id === (b.a === a.id ? b.b : b.a))!).map((q) => Math.atan2(q.y - a.y, q.x - a.x)).sort((p, q) => p - q);
      if (wedged.some((b) => m.atoms.find((q) => q.id === (b.a === a.id ? b.b : b.a))!.el === "H")) continue;
      const gaps = ways.map((w, j) => ({ from: w, wide: (j < 2 ? ways[j + 1] : ways[0] + 2 * Math.PI) - w }));
      const { from, wide } = gaps.reduce((p, q) => (q.wide > p.wide ? q : p));
      const h = nextFree({ atoms: atoms.filter((q) => q.id < fromOf(a.id) + 100), bonds: bonds.filter((b) => b.id < fromOf(a.id) + 100) });
      atoms.push({ id: h, x: a.x + 0.8 * k * Math.cos(from + wide / 2), y: a.y + 0.8 * k * Math.sin(from + wide / 2), r: 0.9, el: "H" });
      const { stereo: _s, narrow: _n, ...plain } = wedged[0];
      bonds[bonds.findIndex((b) => b.id === wedged[0].id)] = plain;
      // (drawn first of its centre's bonds, or last)
      bonds.splice(a.id % 2 ? bonds.length : 0, 0, { id: h + 1, a: a.id, b: h, order: 1, stereo: wedged[0].stereo === "up" ? "down" : "up", narrow: a.id });
    }
    return { atoms, bonds };
  };

  /** An arrow two bonds from each structure, so that none drawn a little wider reaches it. */
  const clear = (a: Arrow): Arrow => ({ ...a, length: a.length - 2 * k });
  /** A scheme's first step with its centres' H's drawn, each centre's configuration kept as the page keeps it, and its map made of that drawing. */
  const withHydrogens = (smiles: readonly string[], n: number) => {
    const { model: plain, arrows, ids } = schemeOf(smiles, [n]);
    const drawn = hydrogensDrawn(plain);
    const model = withKept(drawn, new Set(drawn.atoms.map((a) => a.id)), keptFrom(drawn, readingOf(drawn)));
    return { plain, model, ids, arrows: [{ ...clear(arrows[0]), atomMap: heldMap(model, ids[0], ids[1], new Map(ids[1].slice(0, n).map((id, j) => [id, ids[0][j]]))) }] };
  };

  it.each([
    // (all but the epoxide's own O, which stands elsewhere as an alcohol's; closed again, another ring system is made, and nothing held)
    ["an epoxide opened", EPOXIDE, 11, 10],
    ["the ring closed again", [...EPOXIDE].reverse(), 11, 9],
    ["a centre inverted", INVERSION, 8, 8],
    ["and back", [...INVERSION].reverse(), 8, 8],
  ] as [string, string[], number, number][])("its centres' H's drawn, which Clean-up takes away, are its centres' own again: %s, every configuration as it was", async (_name, smiles, n, held) => {
    const { plain, model, arrows, ids } = withHydrogens(smiles, n);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(liesAsBefore(own.model, ids[1], ids[0], n)).toBeLessThan(held);
    expect(liesAsBefore(alike.model, ids[1], ids[0], n)).toBe(held);
    // (read off the drawings alone, not from what the page keeps of them)
    const drawn = (m: Model) => identityOf({ atoms: m.atoms.map(({ config: _c, ...a }) => a), bonds: m.bonds.map(({ config: _c, ...b }) => b) }, 101);
    expect(drawn(model)).toBe(drawn(plain));
    expect(drawn(alike.model)).toBe(drawn(own.model));
  });

  /** `scheme`'s product with its atoms after the first `n` numbered the other way round: the same drawing, its map the same. */
  const numberedBack = ({ model, arrows, ids }: ReturnType<typeof schemeOf>, n: number) => {
    const last = ids[1].slice(n);
    const named = new Map(last.map((id, i) => [id, last[last.length - 1 - i]]));
    const of = (id: number) => named.get(id) ?? id;
    const other: Model = {
      atoms: model.atoms.map((a) => ({ ...a, id: of(a.id) })).sort((p, q) => p.id - q.id),
      bonds: model.bonds.map((b) => ({ ...b, a: of(b.a), b: of(b.b), ...(b.narrow != null ? { narrow: of(b.narrow) } : {}) })),
    };
    const after = ids[1].map(of);
    const pairs = [...ids[1].keys()].filter((i) => ids[0][i] != null && i <= n).map((i) => [after[i], ids[0][i]] as const);
    return { model: other, arrows: [{ ...arrows[0], atomMap: heldMap(other, ids[0], after, new Map(pairs)) }], ids: [ids[0], after] };
  };

  it("whichever way its atoms are numbered: a part that would not read as it does before another is set down is tried again after it", async () => {
    const written = schemeOf(EPOXIDE, [11]);
    const drawings = [];
    for (const { model, arrows, ids } of [written, numberedBack(written, 10)]) {
      const alike = await cleaned(model, [clear(arrows[0])], ALIKE);
      expect(liesAsBefore(alike.model, ids[1], ids[0], 11)).toBe(10);
      const at = placesOf(alike.model);
      drawings.push(ids[1].map((id) => [r3(at.get(id)!.x), r3(at.get(id)!.y)]));
    }
    expect(drawings[1]).toEqual(drawings[0]);
  });

  it("not where it would come onto the arrow, a plus or words that the product drawn without it stands clear of", async () => {
    type Beside = { arrow?: Arrow; pluses?: { id: number; x: number; y: number }[]; captions?: Caption[] };
    const heldBeside = async ({ model, arrows, ids }: ReturnType<typeof schemeOf>, n: number, { arrow = clear(arrows[0]), pluses = [], captions = [] }: Beside, options = ALIKE) => {
      const { doc, store } = canvas(model, [arrow]);
      doc.reset({ ...doc.getState(), pluses, captions });
      await cleanUp(store, null, options);
      return { model: store.getState().model, lie: liesAsBefore(store.getState().model, ids[1], ids[0], n) };
    };
    // (an arrow whose head ends a bond short of the product as it was points between its two alcohols: it stays held)
    const epoxide = schemeOf(EPOXIDE, [11]);
    const opened = await heldBeside(epoxide, 11, {});
    expect(opened.lie).toBe(10);
    expect((await heldBeside(epoxide, 11, { arrow: epoxide.arrows[0] })).lie).toBe(10);
    // (one level with the new alcohol, its head half a bond short of its O: on the letters OH with the skeleton held, clear of the methyl that stands there without)
    const o = opened.model.atoms.find((a) => a.id === epoxide.ids[1][11])!;
    const [from, to] = [epoxide.arrows[0].x - epoxide.arrows[0].length / 2, o.x - 0.5 * k];
    const level = { ...epoxide.arrows[0], x: (from + to) / 2, y: o.y, length: to - from };
    expect((await heldBeside(epoxide, 11, { arrow: level })).lie).toBe(9);

    // (heptan-3-yl mesylate made the nitrile: a plus, and words, where its N stands with the skeleton held, and no atom without)
    const scheme = schemeOf(["CCCC[C@@H](CC)OS(C)(=O)=O", "CCCC[C@H](CC)C#N"], [7]);
    const held = await heldBeside(scheme, 7, {});
    expect(held.lie).toBe(7);
    const { x, y } = held.model.atoms.find((a) => a.id === scheme.ids[1][8])!;
    for (const beside of [{ pluses: [{ id: 9400, x, y }] }, { captions: [{ id: 9400, x, y, text: "a" }] }]) {
      const { model, lie } = await heldBeside(scheme, 7, beside);
      expect(lie).toBeLessThan(7);
      expect(Math.min(...pieceOf(model, 101).atoms.map((a) => Math.hypot(a.x - x, a.y - y))) / k).toBeGreaterThan(0.5);
    }
    // (words that belong to a structure go with it)
    expect((await heldBeside(scheme, 7, { captions: [{ id: 9400, x, y, text: "a", of: { atom: 101 } }] })).lie).toBe(7);
  }, 60_000);
});

describe("Alike across the arrow: where the skeleton is not held, the product is as it is laid out and turned", () => {
  /** The distances between each two of a structure's atoms: one rigid thing, however turned. */
  const spans = (m: Model, all: number[]) => {
    const at = placesOf(m);
    const ids = all.filter((id) => at.has(id)); // (a group written as a label is one atom)
    return ids.flatMap((p, i) => ids.slice(i + 1).map((q) => r3(Math.hypot(at.get(p)!.x - at.get(q)!.x, at.get(p)!.y - at.get(q)!.y))));
  };
  // what decides in each, the shared atoms written first: measured with that rule left out, when more of them lie as before the arrow
  it.each([
    // (held, the malonate's middle carbon would keep its three bonds as they were and have the new one put between two of them, no cross)
    ["angles between bonds would be less regular", "CCOC(=O)C(CC)C(=O)OCC", "CCOC(=O)C(CC)(C(=O)OCC)Cc9ccccc9", 13],
    // (held, the benzoyl would stand turned aside, 15 degrees off its place, to keep clear of the chains)
    ["a bond in a chain would be turned aside to keep clear", "CCCC(CCC)C(C(CC)CC)", "CCCC(CCC)C(C(CC)CC)C(=O)c9ccccc9", 13],
    // (held, the alcohol's O would stand as the ester's does beside the bicycle)
    ["an angle in a chain would be squeezed", "CC(C)CCc1ccc(cc1)COC(=O)C2CC3CCC2C3", "CC(C)CCc1ccc(cc1)CO", 13],
    // (held, the methyl on the ring fusion would stand as it did beside the alcohol, 30 degrees off its place)
    ["a ring fusion's methyl would stay pushed aside", "CC12CCCCC1CCC3C24CCCC3.O4", "CC12CCCCC1CCC3C2CCCC3", 15],
    // (held, one atom would be put into a chain at half a bond from each end)
    ["a bond would be stretched or squeezed", "CCCCCCCC", "CCCC8.C9CCC.S89", 8],
    // (held, the tert-butyl would stand a quarter further off than a bond is long, to keep clear of the three ethyls)
    ["a bond would be drawn longer to keep clear", "CCC(CC)(CC)C(C)", "CCC(CC)(CC)C(C)C(C)(C)C", 9],
    // (held, the double bond would read as it did)
    ["a double bond would read the other way", "c1ccccc1/C=C/c2ccc(OC)cc2", "c1ccccc1/C=C\\c2ccc(OC)cc2", 16],
    // (a benzene with none of its atoms mapped, its five propyls held)
    ["a changed part has more than four bonds to what would be held", "CCC1.CCC2.CCC3.CCC4.CCC5.c61c2c3c4c5c6", "CCC1.CCC2.CCC3.CCC4.CCC5.c61c2c3c4c5c6C(C)(C)C", 15],
    // (an anilide with a trityl put on: the anilide held is less than half of the product)
    // (a mesitylene's like with a chain on each side of the methyl the silyl is put on: held, a chain's bond would lie across one of its groups)
    ["two bonds would cross", "CCCCCCc1cccc(CCCCCC)c1C", "CCCCCCc1cccc(CCCCCC)c1C[Si](C(C)C)(C(C)C)C(C)C", 19],
    // (a benzene between the two made a pyrazole, whose bonds out are 144 degrees apart, not 120: its places do not meet those held)
    ["a part put between two pieces held would not meet both", "COc7ccc8(cc7).C9CCC.c58cccc9c5", "COc7ccc8(cc7).C9CCC.c58cnn9c5", 12],
    // (a phenol closed to a dihydrobenzofuran: held, its benzene would lie as before and the new ring be fitted to it)
    ["a ring there before has a new one fused on it", "CC(C)CCC(C)c1ccccc1O", "CC(C)CCC(C)c1cccc2c1OCC2", 15],
    // (an alkyne made its cis alkene: carried on its new bonds, four of the nine atoms would lie as before)
    ["less than half would, once carried on its new bonds", "CCCCC#CCCC", "CCCC/C=C\\CCC", 9],
    ["less than half of the product would lie as before", "CC(=O)Nc1ccccc1", "CC(=O)Nc1ccccc18.C8(c%10ccccc%10)(c%11ccccc%11)c%12ccccc%12", 10],
  ])("%s", async (_why, before, after, n) => {
    const { model, arrows, ids } = schemeOf([before, after], [n]);
    const own = await cleaned(model, arrows, OWN);
    const alike = await cleaned(model, arrows, ALIKE);
    expect(alike.said).toBeNull();
    expect(spans(alike.model, ids[1])).toEqual(spans(own.model, ids[1]));
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
  }, 60_000);

  /** The angle at `b` between its bonds to `a` and to `c`, in whole degrees. */
  const angle = (m: Model, a: number, b: number, c: number) => {
    const at = placesOf(m);
    const way = (q: number) => Math.atan2(at.get(q)!.y - at.get(b)!.y, at.get(q)!.x - at.get(b)!.x);
    const by = Math.abs(((way(a) - way(c)) * 180) / Math.PI) % 360;
    return Math.round(Math.min(by, 360 - by));
  };

  it("an atom straight before the arrow alone is bent after it: a nitrile's carbon, made an amine's", async () => {
    const { model, arrows, ids } = schemeOf(["COc1ccc(cc1)C#N", "COc1ccc(cc1)CN"], [10]);
    const alike = await cleaned(model, arrows, ALIKE);
    // (the ring's carbon the group is on, the group's carbon, its nitrogen)
    expect([0, 1].map((i) => angle(alike.model, ids[i][5], ids[i][8], ids[i][9]))).toEqual([180, 120]);
    expect(liesAsBefore(alike.model, ids[1], ids[0], 10)).toBe(9);
  });

  // an aryl glucoside cut to its phenol, and an alkyl one made an acetate: the chair's bond out stands off the lattice
  const CUT = ["CC(=O)CCc1ccc(cc1)O[C@@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O", "CC(=O)CCc1ccc(cc1)O"];
  const SWAPPED = ["CCC(CC(C)C)CO[C@@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O", "CCC(CC(C)C)COC(C)=O"];

  it("a group beside a chair stands straight out of its ring once the chair is gone, not as it stood beside it", async () => {
    const { model, arrows, ids } = schemeOf(CUT, [12]);
    const alike = await cleaned(model, arrows, ALIKE);
    const at = placesOf(alike.model);
    // (the phenol's O and the carbon across the ring in one line with the carbon it is on)
    const [c, o] = [at.get(ids[1][8])!, at.get(ids[1][11])!];
    const across = at.get(ids[1][5])!;
    const bend = Math.abs(((Math.atan2(o.y - c.y, o.x - c.x) - Math.atan2(c.y - across.y, c.x - across.x)) * 180) / Math.PI) % 360;
    expect(Math.min(bend, 360 - bend)).toBeLessThan(0.1);
    expect(spans(alike.model, ids[1])).toEqual(spans((await cleaned(model, arrows, OWN)).model, ids[1]));
  }, 60_000);

  it("atoms of a ring system drawn in perspective hold nothing after the arrow: with a depth or with none, on the page or as the same Clean-up draws them", async () => {
    // (the scheme's own drawing: a chair with no depth, as one drawn bond by bond)
    const drawn = schemeOf(SWAPPED, [9]);
    // (the same with its sugar flat, wedges on it, that Clean-up makes a chair)
    const flat = await cleaned(drawn.model, drawn.arrows, { ...OWN, chairs: "flat" });
    const remade = [{ ...drawn.arrows[0], atomMap: heldMap(flat.model, drawn.ids[0], drawn.ids[1], new Map(drawn.ids[1].slice(0, 9).map((id, j) => [id, drawn.ids[0][j]]))) }];
    // (and as Clean-up left that: a chair with its depth)
    const chairs = await cleaned(flat.model, remade, OWN);
    const again = [{ ...drawn.arrows[0], atomMap: heldMap(chairs.model, drawn.ids[0], drawn.ids[1], new Map(drawn.ids[1].slice(0, 9).map((id, j) => [id, drawn.ids[0][j]]))) }];
    const deep = (m: Model) => pieceOf(m, 1).atoms.some((a) => a.z != null);
    expect([deep(drawn.model), deep(flat.model), deep(chairs.model)]).toEqual([false, false, true]);
    for (const [n, model, arrows] of [[1, drawn.model, drawn.arrows], [2, flat.model, remade], [3, chairs.model, again]] as const) {
      const own = await cleaned(model, [...arrows], OWN);
      const alike = await cleaned(model, [...arrows], ALIKE);
      expect(identityOf(alike.model, 1)).toBe(identityOf(drawn.model, 1));
      expect([n, ...spans(alike.model, drawn.ids[1])]).toEqual([n, ...spans(own.model, drawn.ids[1])]);
    }
  }, 60_000);
});

describe("Alike across the arrow: the skeleton held in a drawing made as the other choices ask", () => {
  // a 6-phenyl-trans-decalone and its two ethylidenes, their far methyls named on either side of the new double bond
  const RING = "CCC[C@@H]2[C@@H]1CC[C@H](C2)c3ccccc3)";
  const KETONE = `C1(${RING}=O`;
  const MADE = [`C1(/${RING}=C/C`, `C1(\\${RING}=C/C`];
  // phenylalanine's methyl ester, its amine protected, the group drawn out for the atom map: the product comes out with ten of the thirteen
  // atoms they share elsewhere than they lie in the starting material
  const PROTECTION = ["N[C@@H](Cc1ccccc1)C(=O)OC", "N([C@@H](Cc1ccccc1)C(=O)OC)C(=O)OC(C)(C)C"];
  /** The first step's arrow of a scheme whose drawing was changed by hand to `model`, its map made again of it. */
  const mapped = (model: Model, { arrows, ids }: ReturnType<typeof schemeOf>, n: number) => [{ ...arrows[0], atomMap: heldMap(model, ids[0], ids[1], new Map(ids[1].slice(0, n).map((id, j) => [id, ids[0][j]]))) }];

  it("a double bond made on a ring held keeps the side it was given, either way", async () => {
    const read = new Set<string>();
    for (const product of MADE) {
      const { model, arrows, ids } = schemeOf([KETONE, product], [16]);
      const own = await cleaned(model, arrows, OWN);
      const alike = await cleaned(model, arrows, ALIKE);
      expect(alike.said).toBeNull();
      expect(r3(offAlike(own.model, ids[1], ids[0], 16))).toBeGreaterThan(1);
      expect(r3(offAlike(alike.model, ids[1], ids[0], 16))).toBe(0);
      expect(identityOf(alike.model, 101)).toBe(identityOf(model, 101));
      read.add(identityOf(alike.model, 101));
    }
    // (the two are two compounds, and drawn as two)
    expect(read.size).toBe(2);
  });

  it("and where the new group, put in as it lay, would come to the other side of the double bond", async () => {
    // (an indanone and the two esters made of it)
    const INDANE = "CCc2ccc(OC)cc12)";
    const read = new Set<string>();
    for (const product of [`C1(/${INDANE}=C/C(=O)OCC`, `C1(\\${INDANE}=C/C(=O)OCC`]) {
      const { model, arrows, ids } = schemeOf([`C1(${INDANE}=O`, product], [11]);
      const alike = await cleaned(model, arrows, ALIKE);
      expect(alike.said).toBeNull();
      expect(r3(offAlike(alike.model, ids[1], ids[0], 11))).toBe(0);
      expect(identityOf(alike.model, 101)).toBe(identityOf(model, 101));
      read.add(identityOf(alike.model, 101));
    }
    expect(read.size).toBe(2);
  });

  it("and where the side it was given has the less room: toward the chain beside it, either way", async () => {
    // (a 2-isobutylcyclopentanone and the two benzylidenes made of it)
    const read = new Set<string>();
    for (const side of ["/", "\\"]) {
      const { model, arrows, ids } = schemeOf(["CC(C)CC1CCCC1=O", `CC(C)CC1CCC/C1=C${side}c9ccccc9`], [9]);
      const own = await cleaned(model, arrows, OWN);
      const alike = await cleaned(model, arrows, ALIKE);
      expect(liesAsBefore(own.model, ids[1], ids[0], 9)).toBeLessThan(9);
      expect(liesAsBefore(alike.model, ids[1], ids[0], 9)).toBe(9);
      expect(identityOf(alike.model, 101)).toBe(identityOf(model, 101));
      read.add(identityOf(alike.model, 101));
    }
    expect(read.size).toBe(2);
  });

  it("Hydrogens None: the skeleton held, no H drawn, every centre as it was", async () => {
    const { model, arrows, ids } = schemeOf([KETONE, MADE[0]], [16]);
    const drawnHs = (m: Model) => pieceOf(m, 101).atoms.filter((a) => a.el === "H").length;
    const auto = await cleaned(model, arrows, ALIKE);
    const none = await cleaned(model, arrows, { ...ALIKE, hydrogens: "none" });
    expect([drawnHs(auto.model), drawnHs(none.model)]).toEqual([2, 0]);
    expect(r3(offAlike(none.model, ids[1], ids[0], 16))).toBe(0);
    expect(identityOf(none.model, 101)).toBe(identityOf(model, 101));
  });

  it("Chairs Flat: a sugar's ring held as its starting material's lies, flat; as chairs, drawn as a whole and never held", async () => {
    // (methyl glucoside, acetylated at O-6)
    const SUGAR = "C([C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@@H]1O)";
    const { model, arrows, ids } = schemeOf([`${SUGAR}O`, `${SUGAR}OC(C)=O`], [13]);
    const off = async (options: CleanUpOptions) => r3(offAlike((await cleaned(model, arrows, options)).model, ids[1], ids[0], 13));
    expect(await off({ ...OWN, chairs: "flat" })).toBeGreaterThan(1);
    expect(await off({ ...ALIKE, chairs: "flat" })).toBe(0);
    expect(await off(ALIKE)).toBe(await off(OWN));
  });

  it("an H an electron-pushing arrow points at stays, the same atom, at the centre held", async () => {
    const scheme = schemeOf(PROTECTION, [13]);
    const c = scheme.model.atoms.find((a) => a.id === 102)!;
    const model: Model = {
      atoms: [...scheme.model.atoms, { id: 190, x: c.x + 0.3 * k, y: c.y - 0.9 * k, r: 0.9, el: "H" }],
      bonds: [...scheme.model.bonds, { id: 191, a: 102, b: 190, order: 1 }],
    };
    const { doc, store } = canvas(model, mapped(model, scheme, 13));
    const relations = [{ id: 9500, kind: "electrons" as const, ends: [{ atom: 101 }, { atom: 190 }] }];
    doc.reset({ ...doc.getState(), relations });
    await cleanUp(store, null, ALIKE);
    const after = store.getState().model;
    expect(after.bonds.filter((b) => b.a === 190 || b.b === 190).map((b) => [b.a, b.b].sort((p, q) => p - q))).toEqual([[102, 190]]);
    expect(store.getState().relations).toEqual(relations);
    expect(r3(offAlike(after, scheme.ids[1], scheme.ids[0], 13))).toBe(0);
  });

  it("a drawing kept as it came keeps the configuration it was given, either hand, its skeleton held", async () => {
    const scheme = schemeOf(PROTECTION, [13]);
    // (its wedge taken off: only what it was given says its centre)
    const model: Model = { ...scheme.model, bonds: scheme.model.bonds.map(({ stereo, narrow, ...b }) => (b.a < 100 && stereo ? { ...b, stereo, narrow } : b)) };
    const read = new Set<string>();
    for (const sense of [1, -1] as const) {
      keepGiven(pieceOf(model, 101), { axes: [], cumulated: [], own: [{ atom: 1, neighbours: [0, 2, 9], sense }] });
      const own = await cleaned(model, mapped(model, scheme, 13), OWN);
      const alike = await cleaned(model, mapped(model, scheme, 13), ALIKE);
      expect(r3(offAlike(own.model, scheme.ids[1], scheme.ids[0], 13))).toBeGreaterThan(1);
      expect(r3(offAlike(alike.model, scheme.ids[1], scheme.ids[0], 13))).toBe(0);
      expect(pieceOf(alike.model, 101).bonds.filter((b) => b.stereo).length).toBe(1);
      expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
      read.add(identityOf(alike.model, 101));
    }
    expect(read.size).toBe(2);
  });

  it("an R group is held as any atom", async () => {
    // (2-benzyl-3-R-propanoic acid to its ethyl ester, the R drawn in the place of the iodine)
    const scheme = schemeOf(["C(=O)([C@H](CI)Cc1ccccc1)O", "C(=O)([C@H](CI)Cc1ccccc1)OCC"], [13]);
    const model: Model = { ...scheme.model, atoms: scheme.model.atoms.map((a) => (a.el === "I" ? { ...a, el: "R" } : a)) };
    const own = await cleaned(model, mapped(model, scheme, 13), OWN);
    const alike = await cleaned(model, mapped(model, scheme, 13), ALIKE);
    expect(r3(offAlike(own.model, scheme.ids[1], scheme.ids[0], 13))).toBeGreaterThan(1);
    expect(r3(offAlike(alike.model, scheme.ids[1], scheme.ids[0], 13))).toBe(0);
    expect(identityOf(alike.model, 101)).toBe(identityOf(own.model, 101));
  });

  it("is one step, and asked again nothing moves", async () => {
    const { model, arrows } = schemeOf([KETONE, MADE[0]], [16]);
    const { model: once, doc, store } = await cleaned(model, arrows, ALIKE);
    const steps = doc.history().undoDepth;
    for (let i = 0; i < 2; i++) await cleanUp(store, null, ALIKE);
    expect(store.getState().model).toBe(once);
    expect(doc.history().undoDepth).toBe(steps);
    doc.undo();
    expect(store.getState().model).toEqual(model);
    doc.redo();
    expect(store.getState().model).toEqual(once);
  });
});
