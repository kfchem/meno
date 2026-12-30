/**
 * *Way round* (docs/EDITOR-2D.md, *Clean up with options*; chem/wayRound): the standard drawing turned as a whole, never mirrored - *As it
 * lies* by the lattice's step nearest how it lay, *This bond level* or *upright* until the bond lies so - through the one door, for a whole
 * structure and for a part. Each turn is stated against the standard drawing as Clean-up makes it now, never against stored places, so
 * a change to the layout's rows does not change what is asked here. Known answers, written out.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bondGiven, CLEAN_UP_DEFAULTS, optionsRead, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { chair, haworth } from "../../../../lib/layout/testdata/projections";
import { askedOf, rowSet } from "../cleanUpChoices";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { BOND_NOT_CLEANED, cleanUp } from "./cleanUp";
import { CleanUpRefused } from "./cleanUpSaid";
import { partSelected } from "./partSelected";
import { cleanUpRowsAt } from "./cleanUpRows";
import { sameStereo } from "./sameStereo";
import { identityOfDrawn } from "./identityOf";
import { SLANTWISE, slantwise, type Slantwise } from "./testdata/slantwiseRings";
import { inPerspective, LATTICE_STEP, nearestLatticeTurn, NOT_TURNED, principalPart } from "./wayRound";

const k = NOMINAL_BOND_LENGTH;
const DEG = Math.PI / 180;
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });

/** `input` drawn as the engine draws it, at the style's bond length: each atom's id its index and 1, each H it draws an atom of its own. */
function drawn(input: LayoutInput): Model {
  const out = layout2D(input);
  const atoms = input.atoms.map((a, i) => atom(1 + i, out.x[i] * k, out.y[i] * k, a.el));
  const bonds: Bond[] = input.bonds.map((b, i) => ({ id: 1001 + i, a: 1 + b.a, b: 1 + b.b, order: b.order as 1 | 2 | 3 }));
  const hOf = new Map<number, number>();
  for (const h of out.hydrogens) {
    const id = 501 + h.on;
    atoms.push(atom(id, h.at.x * k, h.at.y * k, "H"));
    bonds.push({ id: 2001 + h.on, a: 1 + h.on, b: id, order: 1 });
    hOf.set(h.on, id);
  }
  for (const w of out.wedges) {
    const to = w.to === -1 ? hOf.get(w.from)! : 1 + w.to;
    const i = bonds.findIndex((b) => (b.a === 1 + w.from && b.b === to) || (b.a === to && b.b === 1 + w.from));
    bonds[i] = { ...bonds[i], stereo: w.stereo, narrow: 1 + w.from };
  }
  return { atoms, bonds };
}

/** The mean of a drawing's atoms. */
const middle = (m: Model) => ({ x: m.atoms.reduce((s, a) => s + a.x, 0) / m.atoms.length, y: m.atoms.reduce((s, a) => s + a.y, 0) / m.atoms.length });

/** `m` turned by hand by `deg` degrees (anticlockwise) about its middle: every atom, nothing else. */
function turnedBy(m: Model, deg: number): Model {
  const c = middle(m);
  const [cos, sin] = [Math.cos(deg * DEG), Math.sin(deg * DEG)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: c.x + (a.x - c.x) * cos - (a.y - c.y) * sin, y: c.y + (a.x - c.x) * sin + (a.y - c.y) * cos })) };
}

/** `m` without its H atoms. */
const butH = (m: Model): Model => ({ ...m, atoms: m.atoms.filter((a) => a.el !== "H") });

/** A canvas holding `m`, the way a workspace tab is put together. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 9000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/** `m` after one Clean-up of every structure, asked `options`. */
async function cleaned(m: Model, options: CleanUpOptions = CLEAN_UP_DEFAULTS): Promise<Model> {
  const { store } = canvas(m);
  await cleanUp(store, null, options);
  return store.getState().model;
}

/** Each atom's place about the drawing's middle, by id. */
function about(m: Model): Map<number, { x: number; y: number }> {
  const c = middle(m);
  return new Map(m.atoms.map((a) => [a.id, { x: a.x - c.x, y: a.y - c.y }]));
}

/** The largest distance, in bonds, between an atom of `got` and the same atom of `want` turned by `rad` - each about its own middle - and whether the two hold the same atoms. */
function offBy(got: Model, want: Model, rad: number): number {
  const [g, w] = [about(got), about(want)];
  expect([...g.keys()].sort()).toEqual([...w.keys()].sort());
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
  let most = 0;
  for (const [id, p] of w) {
    const q = g.get(id)!;
    most = Math.max(most, Math.hypot(q.x - (p.x * cos - p.y * sin), q.y - (p.x * sin + p.y * cos)) / k);
  }
  return most;
}

/** Twice the signed area round the atoms `ids`, in order: + anticlockwise, - clockwise. A mirror changes its sign; a turn never. */
function signedArea(m: Model, ids: readonly number[]): number {
  const at = (id: number) => m.atoms.find((a) => a.id === id)!;
  return ids.reduce((s, id, i) => {
    const [p, q] = [at(id), at(ids[(i + 1) % ids.length])];
    return s + p.x * q.y - q.x * p.y;
  }, 0);
}

/** A bond's angle (radians) from its first atom to its second. */
function bondAngle(m: Model, id: number): number {
  const b = m.bonds.find((x) => x.id === id)!;
  const [p, q] = [m.atoms.find((a) => a.id === b.a)!, m.atoms.find((a) => a.id === b.b)!];
  return Math.atan2(q.y - p.y, q.x - p.x);
}

/** How far a bond lies from level (`lies` "level") or upright, in radians: 0 where it lies so exactly, either way along it. */
function offLying(m: Model, id: number, lies: "level" | "upright"): number {
  const t = bondAngle(m, id) - (lies === "level" ? 0 : Math.PI / 2);
  return Math.abs(t - Math.PI * Math.round(t / Math.PI));
}

/** Every bond's length, by id. */
function lengths(m: Model): Map<number, number> {
  const at = (id: number) => m.atoms.find((a) => a.id === id)!;
  return new Map(m.bonds.map((b) => [b.id, Math.hypot(at(b.a).x - at(b.b).x, at(b.a).y - at(b.b).y)]));
}

/** A methylcyclohexane chair, put down in perspective as the Projections tool puts one: its ring atoms with a depth. */
function chairOnPage(): Model {
  const d = chair({ 0: "equatorial" });
  return {
    atoms: d.atoms.map((a, i) => ({ ...atom(i + 1, a.x * k, a.y * k, a.el ?? "C"), ...(a.z != null ? { z: a.z * k } : {}), ...(a.centre ? { stereoCentre: true as const } : {}) })),
    bonds: d.bonds.map((b, i) => ({ id: 100 + i, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
  };
}

// cholesterol; ring A's six atoms, in order round it, the SMILES's 19th to 23rd and 18th
const CHOLESTEROL = "CC(C)CCC[C@@H](C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C";
const RING_A = [18, 19, 20, 21, 23, 17];
// biphenyl, and 4-phenyltoluene: the bond between the two rings, and the methyl
const BIPHENYL = "c1ccc(cc1)-c1ccccc1";
const PHENYLTOLUENE = "Cc1ccc(cc1)-c1ccccc1";

/** The id of the bond between two atoms of a drawing made by `drawn`. */
const bondOf = (m: Model, a: number, b: number) => m.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.id;

describe("As it lies", () => {
  it("cholesterol turned 90: the standard drawing turned by exactly 90, never mirrored; turned 100: by 90; unturned: the standard drawing", async () => {
    const P = drawn(fromSmiles(CHOLESTEROL));
    const K = await cleaned(P);
    const asItLies: CleanUpOptions = { ...CLEAN_UP_DEFAULTS, wayRound: "asItLies" };
    for (const [deg, want] of [
      [90, 90],
      [-90, -90],
      [100, 90],
      [-100, -90],
      [170, 180],
      [0, 0],
      [14, 0],
      [16, 30],
    ] as const) {
      const got = await cleaned(turnedBy(P, deg), asItLies);
      expect([deg, offBy(got, K, want * DEG)], `turned ${deg}`).toEqual([deg, expect.closeTo(0, 6)]);
      // (never mirrored: ring A runs round the same way as in the standard drawing)
      expect(Math.sign(signedArea(got, RING_A)), `turned ${deg}`).toBe(Math.sign(signedArea(K, RING_A)));
      // (the same compound, every centre as it was)
      expect(sameStereo(P, got), `turned ${deg}`).toBe(true);
    }
  }, 120000);

  it("Standard draws the standard drawing however it lay: cholesterol turned +90 and -90", async () => {
    const P = drawn(fromSmiles(CHOLESTEROL));
    const K = await cleaned(P);
    for (const deg of [90, -90]) expect(offBy(await cleaned(turnedBy(P, deg)), K, 0), `turned ${deg}`).toBeCloseTo(0, 6);
  }, 60000);

  it("turns the whole about its middle and changes nothing else: every bond's length, every label's reading, no R or S shown", async () => {
    const P = turnedBy(drawn(fromSmiles(CHOLESTEROL)), 90);
    const K = await cleaned(P);
    const got = await cleaned(P, { ...CLEAN_UP_DEFAULTS, wayRound: "asItLies" });
    // (its middle, of the atoms other than H, where the standard drawing puts it)
    const [mk, mg] = [middle(butH(K)), middle(butH(got))];
    expect([mg.x - mk.x, mg.y - mk.y].map((d) => Math.abs(d) / k)).toEqual([expect.closeTo(0, 9), expect.closeTo(0, 9)]);
    // (never smaller, never larger: each bond as long as in the standard drawing)
    const [lk, lg] = [lengths(K), lengths(got)];
    for (const [id, l] of lk) expect(lg.get(id)! / k, `bond ${id}`).toBeCloseTo(l / k, 9);
    // (a label reads as after a turn by hand: as it read in the standard drawing; each bond drawn as there)
    expect(got.atoms.map((a) => [a.id, a.el, a.reads ?? null])).toEqual(K.atoms.map((a) => [a.id, a.el, a.reads ?? null]));
    expect(got.bonds).toEqual(K.bonds);
    // (R/S only where the chemist asked: none shown)
    expect(got.atoms.filter((a) => a.stereoShown != null)).toEqual([]);
  }, 60000);

  it("keeps nearest the principal part - the largest ring system, else the longest chain - not every atom", () => {
    // (a six-ring and a chain of eight on it, as drawn - the ring turned 90 from where the drawing after puts it, the chain where it is)
    const P = drawn(fromSmiles("CCCCCCCCc1ccccc1"));
    expect(principalPart(P).sort((p, q) => p - q)).toEqual([9, 10, 11, 12, 13, 14]);
    expect(principalPart(drawn(fromSmiles("CCC(C)CCCC"))).sort((p, q) => p - q)).toEqual([1, 2, 3, 5, 6, 7, 8]);
    const after = new Map(P.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
    const ring = new Set([9, 10, 11, 12, 13, 14]);
    const c = { x: [...ring].reduce((s, id) => s + after.get(id)!.x, 0) / 6, y: [...ring].reduce((s, id) => s + after.get(id)!.y, 0) / 6 };
    const before = new Map([...after].map(([id, p]) => [id, ring.has(id) ? { x: c.x - (p.y - c.y), y: c.y + (p.x - c.x) } : p]));
    expect(nearestLatticeTurn(before, after, principalPart(P)) / DEG).toBeCloseTo(90, 9);
    expect(nearestLatticeTurn(before, after, [...after.keys()]) / DEG).toBeCloseTo(0, 9);
  });

  it("through the door: octylbenzene with its ring a quarter turn round from the standard drawing and its chain as there, turned 90", async () => {
    const S = await cleaned(drawn(fromSmiles("CCCCCCCCc1ccccc1")));
    const ring = new Set([9, 10, 11, 12, 13, 14]);
    const c = middle({ ...S, atoms: S.atoms.filter((a) => ring.has(a.id)) });
    const P: Model = { ...S, atoms: S.atoms.map((a) => (ring.has(a.id) ? { ...a, x: c.x - (a.y - c.y), y: c.y + (a.x - c.x) } : a)) };
    const K = await cleaned(P);
    expect(offBy(await cleaned(P, { ...CLEAN_UP_DEFAULTS, wayRound: "asItLies" }), K, 90 * DEG)).toBeCloseTo(0, 6);
  }, 60000);

  it("takes the least sum of squared moves: not the least largest move, not the least sum of moves", () => {
    // (four atoms drawn so that the three measures part: the squares' least at 150, the largest move's at 180, the moves' sum's at 120)
    const pts = (xy: readonly (readonly [number, number])[]) => new Map(xy.map(([x, y], i) => [i + 1, { x, y }]));
    const after = pts([
      [0, 1.5],
      [1, 1],
      [2, 2],
      [1.5, -1],
    ]);
    const before = pts([
      [-1.5, 0],
      [-1, 1],
      [0, -2.5],
      [1, 1.5],
    ]);
    // (each turn's moves worked out as the turn does it, about each set's own middle)
    const moved = (deg: number) => {
      const mid = (m: Map<number, { x: number; y: number }>) => ({ x: [...m.values()].reduce((s, p) => s + p.x, 0) / 4, y: [...m.values()].reduce((s, p) => s + p.y, 0) / 4 });
      const [mb, ma] = [mid(before), mid(after)];
      const [cos, sin] = [Math.cos(deg * DEG), Math.sin(deg * DEG)];
      return [...after].map(([id, p]) => {
        const [x, y] = [p.x - ma.x, p.y - ma.y];
        const b = before.get(id)!;
        return Math.hypot(x * cos - y * sin - (b.x - mb.x), x * sin + y * cos - (b.y - mb.y));
      });
    };
    const steps = Array.from({ length: 12 }, (_, i) => (i - 5) * 30);
    const by = (f: (ds: number[]) => number) => steps.reduce((best, d) => (f(moved(d)) < f(moved(best)) ? d : best));
    expect(by((ds) => ds.reduce((s, d) => s + d * d, 0))).toBe(150);
    expect(by((ds) => Math.max(...ds))).toBe(180);
    expect(by((ds) => ds.reduce((s, d) => s + d, 0))).toBe(120);
    expect(nearestLatticeTurn(before, after, [1, 2, 3, 4]) / DEG).toBeCloseTo(150, 9);
  });

  it("on a tie takes the smaller turn; none where fewer than two atoms are in both", () => {
    // (three atoms as they lay turned from where the drawing after has them by half a step and more: two lattice turns as near)
    const after = new Map([
      [1, { x: 2, y: 0 }],
      [2, { x: -1, y: 1 }],
      [3, { x: -1, y: -1 }],
    ]);
    const turned = (deg: number) => new Map([...after].map(([id, p]) => [id, { x: p.x * Math.cos(deg * DEG) - p.y * Math.sin(deg * DEG), y: p.x * Math.sin(deg * DEG) + p.y * Math.cos(deg * DEG) }]));
    for (const [deg, want] of [
      [15, 0],
      [-15, 0],
      [45, 30],
      [-45, -30],
      [105, 90],
      [-105, -90],
      [165, 150],
    ] as const) {
      expect([deg, nearestLatticeTurn(turned(deg), after, [1, 2, 3]) / DEG]).toEqual([deg, expect.closeTo(want, 9)]);
    }
    expect(nearestLatticeTurn(after, after, [1])).toBe(0);
    expect(nearestLatticeTurn(after, after, [1, 7])).toBe(0);
    expect(LATTICE_STEP / DEG).toBeCloseTo(30, 12);
  });
});

describe("Clean-up done again the same way round", () => {
  // (benzylpenicillin, two of its centres' H drawn: they lie beside their atoms, off to one side of the whole)
  const PENICILLIN = "CC1(C)S[C@@H]2[C@H](NC(=O)Cc3ccccc3)C(=O)N2[C@H]1C(=O)O";
  const drawnOnTheO = (m: Model): Model => {
    // (ethanol with the H of its OH drawn as an atom: no centre's own, it stays an atom of the drawing)
    const o = m.atoms.find((a) => a.el === "O")!;
    return { ...m, atoms: [...m.atoms, atom(700, o.x + k, o.y, "H")], bonds: [...m.bonds, { id: 1700, a: o.id, b: 700, order: 1 }] };
  };
  const bond = (m: Model) => m.bonds.find((b) => b.order === 1 && !b.stereo)!.id;
  /** `m` with `by` added to each id, moved along by `dx`. */
  const beside = (m: Model, by: number, dx: number): Model => ({
    atoms: m.atoms.map((a) => ({ ...a, id: a.id + by, x: a.x + dx })),
    bonds: m.bonds.map((b) => ({ ...b, id: b.id + by, a: b.a + by, b: b.b + by, ...(b.narrow != null ? { narrow: b.narrow + by } : {}) })),
  });
  /** How far the middle of the atoms `ids` other than H lies in `b` from where it lies in `a`, of those in both, in bond lengths. */
  const middleMoved = (a: Model, b: Model, ids: ReadonlySet<number>) => {
    const both = new Set(a.atoms.map((p) => p.id).filter((id) => ids.has(id) && b.atoms.some((p) => p.id === id)));
    const [p, q] = [a, b].map((m) => middle(butH({ ...m, atoms: m.atoms.filter((x) => both.has(x.id)) })));
    return Math.hypot(p.x - q.x, p.y - q.y) / k;
  };
  const idsOf = (m: Model) => new Set(m.atoms.map((a) => a.id));
  /** The page `m` after one Clean-up of every structure; and three more, which must leave the very drawing and add no undo step. */
  async function onceForAll(m: Model, options: CleanUpOptions) {
    const { doc, store } = canvas(m);
    const press = () => cleanUp(store, null, options).then(() => null, (e: Error) => e.message);
    const said = await press();
    const [once, steps] = [store.getState().model, doc.history().undoDepth];
    expect(steps).toBe(1);
    for (let i = 0; i < 3; i++) expect(await press()).toBe(said);
    expect(store.getState().model).toBe(once);
    expect(doc.history().undoDepth).toBe(steps);
    return { once, said };
  }

  for (const [name, made, hs] of [
    ["benzylpenicillin", () => drawn(fromSmiles(PENICILLIN)), 2],
    ["ethanol with the H of its OH drawn", () => drawnOnTheO(drawn(fromSmiles("CCO"))), 1],
  ] as const)
    for (const [way, asked] of [
      ["As it lies", () => "asItLies" as const],
      ["This bond level", (m: Model) => ({ bond: bond(m), lies: "level" as const })],
      ["This bond upright", (m: Model) => ({ bond: bond(m), lies: "upright" as const })],
    ] as const)
      it(`${name}, ${way}: its middle stays where it was, and again nothing changes, however it was turned`, async () => {
        for (const deg of [17, 57, 133, 211]) {
          const P = turnedBy(made(), deg);
          const { once, said } = await onceForAll(P, { ...CLEAN_UP_DEFAULTS, wayRound: asked(P) });
          expect(said).toBeNull();
          expect(once.atoms.filter((a) => a.el === "H").length).toBe(hs);
          expect(middleMoved(P, once, idsOf(P)), `turned ${deg}`).toBeCloseTo(0, 9);
        }
      }, 60000);

  it("several structures at once, their groups written by name or not: each stays at its own place", async () => {
    const pieces = [
      turnedBy(drawn(fromSmiles(PENICILLIN)), 57),
      beside(turnedBy(drawn(fromSmiles(CHOLESTEROL)), 211), 2000, 25 * k),
      beside(turnedBy(drawn(fromSmiles("CCOC(=O)c1ccccc1")), -80), 4000, 45 * k),
    ];
    const P: Model = { atoms: pieces.flatMap((m) => m.atoms), bonds: pieces.flatMap((m) => m.bonds) };
    for (const labels of ["auto", "byName"] as const) {
      const { once, said } = await onceForAll(P, { ...CLEAN_UP_DEFAULTS, wayRound: "asItLies", labels });
      expect(said).toBeNull();
      if (labels === "byName") expect(once.atoms.filter((a) => a.id > 4000).length).toBeLessThan(pieces[2].atoms.length);
      for (const m of pieces) expect(middleMoved(m, once, idsOf(m)), labels).toBeCloseTo(0, 9);
    }
  }, 60000);

  it("beside a chair, which is never turned: the chair is left as drawn, that said each time, and the other stays at its place", async () => {
    const [A, C] = [turnedBy(drawn(fromSmiles(PENICILLIN)), 57), beside(chairOnPage(), 6000, 25 * k)];
    const { once, said } = await onceForAll({ atoms: [...A.atoms, ...C.atoms], bonds: [...A.bonds, ...C.bonds] }, { ...CLEAN_UP_DEFAULTS, wayRound: "asItLies" });
    expect(said).toContain("it holds a ring system drawn in perspective, which is never turned, so it was left as it is");
    expect(once.atoms.filter((a) => a.id > 6000)).toEqual(C.atoms);
    expect(middleMoved(A, once, idsOf(A))).toBeCloseTo(0, 9);
  }, 60000);
});

describe("This bond level, This bond upright", () => {
  it("biphenyl: the bond between the rings lies at 0 (90) degrees within 1e-6, the standard drawing turned by the smaller turn", async () => {
    for (const deg of [0, 37, -120]) {
      const P = turnedBy(drawn(fromSmiles(BIPHENYL)), deg);
      const bond = bondOf(P, 4, 7);
      const K = await cleaned(P);
      for (const lies of ["level", "upright"] as const) {
        const got = await cleaned(P, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies } });
        expect(offLying(got, bond, lies), `${deg} ${lies}`).toBeLessThan(1e-6);
        // (the standard drawing turned by the smaller of the two turns: the one within a quarter turn either way of the bond's angle there)
        const goal = lies === "level" ? 0 : 90;
        let t = goal - bondAngle(K, bond) / DEG;
        while (t > 90) t -= 180;
        while (t <= -90) t += 180;
        expect(offBy(got, K, t * DEG), `${deg} ${lies}`).toBeCloseTo(0, 6);
        expect(Math.sign(signedArea(got, [1, 2, 3, 4, 5, 6]))).toBe(Math.sign(signedArea(K, [1, 2, 3, 4, 5, 6])));
      }
    }
  }, 60000);

  it("a bond lying upright in the standard drawing (biphenyl's), asked level, and one lying level (2-butyne's), asked upright: a quarter turn anticlockwise", async () => {
    // (either way round would do: of the two, the anticlockwise is taken)
    for (const [smiles, lies, other] of [
      [BIPHENYL, "level", "upright"],
      ["CC#CC", "upright", "level"],
    ] as const) {
      const P = turnedBy(drawn(fromSmiles(smiles)), 20);
      const K = await cleaned(P);
      const bond = K.bonds.find((b) => offLying(K, b.id, other) < 1e-9)!.id;
      const got = await cleaned(P, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies } });
      expect(offBy(got, K, Math.PI / 2), `${smiles} bond ${bond} ${lies}`).toBeCloseTo(0, 6);
    }
  }, 60000);

  it("a bond off the lattice - indane's, of its five-membered ring - lies exactly level (upright): the lattice gives way to the bond", async () => {
    const P = turnedBy(drawn(fromSmiles("C1Cc2ccccc2C1")), 10);
    const bond = bondOf(P, 1, 2);
    const K = await cleaned(P);
    // (in the standard drawing it lies off every step of the lattice)
    const now = bondAngle(K, bond) / LATTICE_STEP;
    expect(Math.abs(now - Math.round(now)) * 30).toBeGreaterThan(1);
    for (const lies of ["level", "upright"] as const) {
      const got = await cleaned(P, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies } });
      expect(offLying(got, bond, lies), lies).toBeLessThan(1e-6);
      expect(offBy(got, K, bondAngle(got, bond) - bondAngle(K, bond)), lies).toBeCloseTo(0, 6);
    }
  }, 60000);

  it("4-phenyltoluene: of the two turns that lay the bond level, the one that leaves the methyl nearer where the standard drawing has it", async () => {
    for (const deg of [0, 60, 135, -75]) {
      const P = turnedBy(drawn(fromSmiles(PHENYLTOLUENE)), deg);
      const bond = bondOf(P, 5, 8);
      const K = await cleaned(P);
      const got = await cleaned(P, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies: "level" } });
      expect(offLying(got, bond, "level")).toBeLessThan(1e-6);
      const [g, w] = [about(got).get(1)!, about(K).get(1)!];
      // (the methyl's place against the standard drawing's, and against where the other turn - half a turn on - puts it)
      const near = Math.hypot(g.x - w.x, g.y - w.y);
      const other = Math.hypot(-g.x - w.x, -g.y - w.y);
      expect(near, `turned ${deg}`).toBeLessThan(other);
    }
  }, 60000);

  it("is the bond's and no other's: a structure beside it on the page drawn the standard way round", async () => {
    const a = drawn(fromSmiles(BIPHENYL));
    const b = drawn(fromSmiles("CCCCCC"));
    const shift = (m: Model, dx: number, first: number): Model => ({
      atoms: m.atoms.map((x) => ({ ...x, id: x.id + first, x: x.x + dx })),
      bonds: m.bonds.map((x) => ({ ...x, id: x.id + first, a: x.a + first, b: x.b + first, ...(x.narrow != null ? { narrow: x.narrow + first } : {}) })),
    });
    const page: Model = { atoms: [...turnedBy(a, 20).atoms, ...shift(turnedBy(b, 50), 20 * k, 3000).atoms], bonds: [...a.bonds, ...shift(b, 0, 3000).bonds] };
    const bond = bondOf(a, 4, 7);
    const K = await cleaned(page);
    const got = await cleaned(page, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies: "level" } });
    expect(offLying(got, bond, "level")).toBeLessThan(1e-6);
    const hexane = (m: Model) => ({ atoms: m.atoms.filter((x) => x.id > 3000), bonds: [] });
    expect(offBy(hexane(got), hexane(K), 0)).toBeCloseTo(0, 9);
  }, 60000);

  it("keeps the bond's two atoms drawn: no label written over them", async () => {
    // (a cyclohexyl TBS ether: Standard writes OTBS, hiding the Si-O bond; named, the bond stays drawn, and lies level)
    const P = drawn(fromSmiles("CC(C)(C)[Si](C)(C)OC1CCCCC1"));
    const siO = bondOf(P, 5, 8);
    const K = await cleaned(P);
    expect(K.atoms.map((a) => a.el).filter((e) => e.length > 2)).toEqual(["OTBS"]);
    expect(K.bonds.some((b) => b.id === siO)).toBe(false);
    const got = await cleaned(P, { ...CLEAN_UP_DEFAULTS, wayRound: { bond: siO, lies: "level" } });
    expect(got.bonds.some((b) => b.id === siO)).toBe(true);
    expect(offLying(got, siO, "level")).toBeLessThan(1e-6);
    expect(sameStereo(P, got)).toBe(true);
  }, 60000);
});

describe("on a part", () => {
  const chain = [1, 2, 3, 4, 5, 6, 7, 8];

  it("the rest and the part turned as one until the bond lies level, then the part cleaned up: the rest keeps its distances", async () => {
    for (const [bond, what] of [
      [1000 + 11, "a bond of the rings"],
      [1000 + 4, "a bond of the part"],
    ] as const) {
      const P = turnedBy(drawn(fromSmiles(CHOLESTEROL)), 25);
      const tangledP: Model = { ...P, atoms: P.atoms.map((a, i) => (chain.includes(a.id) && a.id !== 7 ? { ...a, x: a.x + 0.3 * k * Math.cos(2.1 * i), y: a.y + 0.3 * k * Math.sin(1.7 * i) } : a)) };
      const { doc, store } = canvas(tangledP);
      for (const lies of ["level", "upright"] as const) {
        await cleanUp(store, chain, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies } }, { part: { atoms: chain, bonds: [] } });
        const got = store.getState().model;
        expect(offLying(got, bond, lies), `${what} ${lies}`).toBeLessThan(1e-6);
        // (each atom outside the part as far from each other as it was: one rigid turn)
        const part = new Set(partSelected(tangledP, new Set(tangledP.atoms.map((a) => a.id)), chain, []) ?? chain);
        const rest = tangledP.atoms.filter((a) => !part.has(a.id) && !(a.el === "H" && tangledP.bonds.some((b) => (b.a === a.id && part.has(b.b)) || (b.b === a.id && part.has(b.a)))));
        const at = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
        for (let i = 0; i < rest.length; i += 3) {
          for (let j = i + 1; j < rest.length; j += 5) {
            const [p, q] = [rest[i].id, rest[j].id];
            const was = Math.hypot(at(tangledP, p).x - at(tangledP, q).x, at(tangledP, p).y - at(tangledP, q).y);
            const now = Math.hypot(at(got, p).x - at(got, q).x, at(got, p).y - at(got, q).y);
            expect(now / k, `${what} ${lies}: ${p}-${q}`).toBeCloseTo(was / k, 9);
          }
        }
        // (and the part where the rest holds it: every bond of the structure, the two that join the part to the rest among them, drawn
        //  at the style's length - the part not turned against the rest)
        for (const b of got.bonds.filter((x) => at(got, x.a).el !== "H" && at(got, x.b).el !== "H")) {
          const l = Math.hypot(at(got, b.a).x - at(got, b.b).x, at(got, b.a).y - at(got, b.b).y);
          expect(l / k, `${what} ${lies}: bond ${b.id}`).toBeCloseTo(1, 2);
        }
        expect(sameStereo(tangledP, got)).toBe(true);
        // (one undo for the run, back to the drawing before it)
        expect(doc.history().undoDepth).toBe(1);
        doc.undo();
        expect(store.getState().model).toEqual(tangledP);
      }
    }
  }, 120000);
});

describe("what is never turned", () => {
  it("a structure that holds a ring system in perspective: As it lies and a bond's choices refused, saying why, nothing moved", async () => {
    const C = chairOnPage();
    expect(inPerspective(C)).toBe(true);
    const bond = C.bonds[0].id;
    for (const wayRound of ["asItLies", { bond, lies: "level" }] as const) {
      const { doc, store } = canvas(C);
      const said = await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, wayRound }).then(
        () => null,
        (e: unknown) => e,
      );
      expect(said).toBeInstanceOf(CleanUpRefused);
      expect((said as Error).message).toContain(NOT_TURNED);
      expect(store.getState().model).toEqual(C);
      expect(doc.history().undoDepth).toBe(0);
    }
    // (and not offered)
    expect(cleanUpRowsAt(C, null, { bond }).find((r) => r.field === "wayRound")).toBeUndefined();
  });

  it("a chair with no depth, as one drawn bond by bond or read from a file or a figure has none: refused so too, every centre kept", async () => {
    // (phenyl beta-D-glucopyranoside, its chair's depth left out by `drawn`)
    const G = drawn(fromSmiles("c1ccccc1O[C@@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O"));
    expect(G.atoms.some((a) => a.z != null)).toBe(false);
    expect(inPerspective(G)).toBe(true);
    const was = identityOfDrawn(G).text;
    expect(was.match(/@+/g)).toHaveLength(5);
    const bond = G.bonds.find((b) => b.a === 7 || b.b === 7)!.id;
    for (const wayRound of ["asItLies", { bond, lies: "level" }, { bond, lies: "upright" }] as const) {
      const { doc, store } = canvas(G);
      await expect(cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, wayRound })).rejects.toThrow(NOT_TURNED);
      expect(store.getState().model).toEqual(G);
      expect(identityOfDrawn(store.getState().model).text).toBe(was);
      expect(doc.history().undoDepth).toBe(0);
    }
  }, 60_000);

  it.each(Object.keys(SLANTWISE) as Slantwise[])("a ring with its near edge bold, read as no projection where it lies: refused where the turn would have it read as one, turned where not: %s", async (name) => {
    // (none of its five centres is read; laid out it is a flat ring, that edge bold still, read as a Haworth ring with the edge level)
    const S = slantwise(name);
    const was = identityOfDrawn(S).text;
    expect(was).not.toMatch(/@/);
    const bond = S.bonds.find((b) => b.display === "bold")!.id;
    // (offered, as some turns of it change nothing)
    expect(cleanUpRowsAt(S, null, { bond }).find((r) => r.field === "wayRound")).toBeDefined();
    const level = canvas(S);
    await expect(cleanUp(level.store, null, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies: "level" } })).rejects.toThrow(NOT_TURNED);
    expect(level.store.getState().model).toEqual(S);
    expect(level.doc.history().undoDepth).toBe(0);
    const upright = canvas(S);
    await cleanUp(upright.store, null, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies: "upright" } });
    expect(offLying(upright.store.getState().model, bond, "upright")).toBeLessThan(1e-6);
    expect(identityOfDrawn(upright.store.getState().model).text).toBe(was);
  }, 60_000);

  it("a part of a structure with such a ring: refused where the structure turned as one, or turned again once the part is drawn, would have the ring read as a projection", async () => {
    // (the chair, its isopropyl swung 40 degrees about its O: the part. The bond from the O laid level, the first turn has the ring read;
    //  a methyl's laid level, the first does not, and the second, the part drawn afresh, does)
    const C = slantwise("a chair seen from high above");
    const o = C.atoms[3];
    const [cos, sin] = [Math.cos(40 * DEG), Math.sin(40 * DEG)];
    const P: Model = { ...C, atoms: C.atoms.map((a, i) => (i < 3 ? { ...a, x: o.x + (a.x - o.x) * cos - (a.y - o.y) * sin, y: o.y + (a.x - o.x) * sin + (a.y - o.y) * cos } : a)) };
    expect(inPerspective(P)).toBe(false);
    const part = [1, 2, 3];
    const was = identityOfDrawn(P).text;
    for (const [a, b, lies, held] of [
      [2, 4, "level", true],
      [2, 3, "level", true],
      [2, 3, "upright", false],
    ] as const) {
      const { doc, store } = canvas(P);
      const bond = bondOf(P, a, b);
      const said = await cleanUp(store, part, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies } }, { part: { atoms: part, bonds: [] } }).then(
        () => null,
        (e: unknown) => e as Error,
      );
      const got = store.getState().model;
      expect(identityOfDrawn(got).text, `${a}-${b} ${lies}`).toBe(was);
      if (held) {
        expect(said).toBeInstanceOf(CleanUpRefused);
        expect(said!.message).toContain(NOT_TURNED.replace(/^it /, ""));
        expect(got).toEqual(P);
        expect(doc.history().undoDepth).toBe(0);
      } else {
        expect(said).toBeNull();
        expect(offLying(got, bond, lies)).toBeLessThan(1e-6);
      }
    }
  }, 60_000);

  it("a part of a Haworth ring's structure, with no depth: refused though the ring, once turned a quarter turn, would be read as no projection", async () => {
    // (beta-D-glucopyranose drawn by hand: its CH2OH the part, the upright bond that joins it to the ring named to lie level)
    const d = haworth([true, false, true, false, true]);
    const H: Model = {
      atoms: d.atoms.map((a, i) => atom(i + 1, a.x * (k / 1.5), a.y * (k / 1.5), a.el ?? "C")),
      bonds: d.bonds.map((b, i) => ({ id: 100 + i, a: b.a + 1, b: b.b + 1, order: b.order as 1 | 2 | 3 })),
    };
    expect(identityOfDrawn(H).text.match(/@+/g)).toHaveLength(5);
    const { doc, store } = canvas(H);
    const asked = cleanUp(store, [11, 12], { ...CLEAN_UP_DEFAULTS, wayRound: { bond: bondOf(H, 6, 11), lies: "level" } }, { part: { atoms: [11, 12], bonds: [] } });
    await expect(asked).rejects.toThrow(NOT_TURNED.replace(/^it /, ""));
    expect(store.getState().model).toEqual(H);
    expect(doc.history().undoDepth).toBe(0);
  }, 60_000);

  it("a cage laid out flat, with wedges, is turned: nothing of it is drawn in perspective", async () => {
    // (strychnine, a cage by its rings, which the layout draws flat)
    const S = drawn(fromSmiles("O=C1C[C@@H]2OCC=C3CN4CC[C@]56[C@@H]4C[C@@H]3[C@@H]2[C@@H]5N1c1ccccc16"));
    const was = identityOfDrawn(S).text;
    const bond = S.bonds[0].id;
    for (const lies of ["level", "upright"] as const) {
      const { store } = canvas(S);
      await cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, wayRound: { bond, lies } });
      const got = store.getState().model;
      expect(offLying(got, bond, lies), lies).toBeLessThan(1e-6);
      expect(identityOfDrawn(got).text).toBe(was);
    }
  }, 60_000);

  it("a part of such a structure, a bond of it named: refused, saying why, nothing moved", async () => {
    // (the chair's methyl drawn on to a propyl, flat: the chain's two new atoms the part, the bond between them named)
    const C = chairOnPage();
    const me = C.atoms.find((a) => a.z == null && C.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1)!;
    const P: Model = {
      atoms: [...C.atoms, atom(8, me.x + k, me.y, "C"), atom(9, me.x + 1.5 * k, me.y + 0.87 * k, "C")],
      bonds: [...C.bonds, { id: 200, a: me.id, b: 8, order: 1 }, { id: 201, a: 8, b: 9, order: 1 }],
    };
    const { doc, store } = canvas(P);
    const said = await cleanUp(store, [8, 9], { ...CLEAN_UP_DEFAULTS, wayRound: { bond: 201, lies: "level" } }, { part: { atoms: [8, 9], bonds: [] } }).then(
      () => null,
      (e: unknown) => e,
    );
    expect(said).toBeInstanceOf(CleanUpRefused);
    expect((said as Error).message).toContain(NOT_TURNED.replace(/^it /, ""));
    expect(store.getState().model).toEqual(P);
    expect(doc.history().undoDepth).toBe(0);
    expect(cleanUpRowsAt(P, 8, { part: true, bond: 201 }).find((r) => r.field === "wayRound")).toBeUndefined();
  });

  it("a bond named that is of no structure cleaned up: refused, nothing moved", async () => {
    const P = drawn(fromSmiles(BIPHENYL));
    const { store } = canvas(P);
    await expect(cleanUp(store, null, { ...CLEAN_UP_DEFAULTS, wayRound: { bond: 77777, lies: "level" } })).rejects.toThrow(BOND_NOT_CLEANED);
    expect(store.getState().model).toEqual(P);
  });
});

describe("the row, as the screen lists it", () => {
  it("whole: Standard and As it lies, and the bond's two where the screen was opened on a bond; a part: the bond's two only", () => {
    const P = drawn(fromSmiles(BIPHENYL));
    const bond = bondOf(P, 4, 7);
    const way = (asked: { part?: boolean; bond?: number }) => cleanUpRowsAt(P, 1, asked).find((r) => r.field === "wayRound")?.choices.map((c) => c.name);
    expect(way({})).toEqual(["Standard", "As it lies"]);
    expect(way({ bond })).toEqual(["Standard", "As it lies", "This bond level", "This bond upright"]);
    expect(way({ part: true, bond })).toEqual(["Standard", "This bond level", "This bond upright"]);
    expect(way({ part: true })).toBeUndefined();
    // (a bond of no structure asked about says nothing of one)
    expect(way({ bond: 77777 })).toEqual(["Standard", "As it lies"]);
  });

  it("a bond's choice picked on the screen is the record a conversation gives, and draws the same", async () => {
    const P = turnedBy(drawn(fromSmiles(PHENYLTOLUENE)), 40);
    const bond = bondOf(P, 5, 8);
    const [row] = cleanUpRowsAt(P, null, { bond }).filter((r) => r.field === "wayRound");
    let picks = {};
    const set = rowSet(row, picks, (field, value) => (picks = { ...picks, [field]: value }), bond);
    set.options.find((o) => o.name === "This bond upright")!.pick();
    expect(picks).toEqual({ wayRound: bondGiven(bond, "upright") });
    expect(rowSet(row, picks, () => {}, bond).now).toBe("This bond upright");
    const json = optionsRead(JSON.parse(`{"wayRound": {"bond": "bond:${bond}", "lies": "upright"}}`));
    expect(json.ok && json.options).toEqual(askedOf(picks));
    const [byScreen, byJson] = [await cleaned(P, askedOf(picks)), await cleaned(P, json.ok ? json.options : CLEAN_UP_DEFAULTS)];
    expect(byScreen).toEqual(byJson);
    // (with no bond, the bond's choices not listed)
    expect(rowSet(row, {}, () => {}).options.map((o) => o.name)).toEqual(["Standard", "As it lies"]);
  }, 60000);
});
