import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { readStereo } from "../../../../lib/layout/drawn";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { drawingOf } from "./drawing";
import { sameStereo } from "./engineLayout";
import { drawingOf as drawnFromPlugin } from "./fromSmiles";
import { molblockOf } from "./testdata/givenPictures";
import { measured } from "../../../../testing/timeouts";

// A ring of nine or more drawn by hand with every double bond cis - a regular polygon, as a chemist draws one - where no closed zigzag of
// its size has corners for them all: Clean-up lays it out as a regular polygon, keeping each of them cis (docs/LAYOUT-2D.md, section 2,
// *Macrocycles*). It once left such a ring as drawn: "the structure could not be laid out keeping its stereochemistry".

const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });

/** A canvas holding `m`, the way a workspace tab is put together. */
function canvas(m: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 2000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

/**
 * A ring of `els` drawn round a regular polygon at the style's bond length, from straight up clockwise - turned off the lattice a
 * little, and each atom a little off its corner, as a hand draws one - every other bond double from its second.
 */
function ringDrawn(els: readonly string[]): { atoms: ReturnType<typeof atom>[]; bonds: Bond[]; at: (k: number) => { x: number; y: number } } {
  const n = els.length;
  const r = NOMINAL_BOND_LENGTH / (2 * Math.sin(Math.PI / n));
  const at = (k: number) => {
    const t = Math.PI / 2 + 0.13 - (2 * Math.PI * k) / n;
    const wobble = 1 + 0.03 * Math.sin(3 * k);
    return { x: r * wobble * Math.cos(t), y: r * wobble * Math.sin(t) };
  };
  const atoms = els.map((el, k) => atom(k + 1, at(k).x, at(k).y, el));
  const bonds: Bond[] = els.map((_, k) => ({ id: 100 + k, a: k + 1, b: ((k + 1) % n) + 1, order: k % 2 === 1 && k < n - 1 ? 2 : 1 }));
  return { atoms, bonds, at };
}

/** The angles round a ring as drawn, in degrees, and its bond lengths, by atom ids in order. */
function shapeOf(m: Model, ids: readonly number[]): { angles: number[]; bonds: number[] } {
  const n = ids.length;
  const at = (k: number) => m.atoms.find((a) => a.id === ids[(k + n) % n])!;
  return {
    angles: ids.map((_, k) => {
      const [p, a, q] = [at(k - 1), at(k), at(k + 1)];
      const t = Math.atan2(p.y - a.y, p.x - a.x) - Math.atan2(q.y - a.y, q.x - a.x);
      return (Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) * 180) / Math.PI;
    }),
    bonds: ids.map((_, k) => Math.hypot(at(k + 1).x - at(k).x, at(k + 1).y - at(k).y)),
  };
}

/** How many double bonds a drawing states cis, and trans, as the reader reads it. */
function cisTransOf(m: Model): { cis: number; trans: number } {
  const d = drawingOf(m);
  const read = [...readStereo(d.atoms, d.bonds).cisTrans.values()];
  return { cis: read.filter((c) => c.cis).length, trans: read.filter((c) => !c.cis).length };
}

/** Ethyl 1H-azonine-1-carboxylate drawn by hand: N and eight carbons round a nonagon, four double bonds, and CO2Et drawn out from the N. */
function azonineDrawn(): Model {
  const ring = ringDrawn(["N", "C", "C", "C", "C", "C", "C", "C", "C"]);
  const k = NOMINAL_BOND_LENGTH;
  const n = ring.at(0);
  const out = { x: n.x / Math.hypot(n.x, n.y), y: n.y / Math.hypot(n.x, n.y) };
  const step = (p: { x: number; y: number }, turn: number) => ({ x: p.x + k * (out.x * Math.cos(turn) - out.y * Math.sin(turn)), y: p.y + k * (out.x * Math.sin(turn) + out.y * Math.cos(turn)) });
  const c10 = step(n, 0);
  const o11 = step(c10, 1.05);
  const o12 = step(c10, -1.05);
  const c13 = step(o12, 0);
  const c14 = step(c13, -1.05);
  return {
    atoms: [...ring.atoms, atom(10, c10.x, c10.y), atom(11, o11.x, o11.y, "O"), atom(12, o12.x, o12.y, "O"), atom(13, c13.x, c13.y), atom(14, c14.x, c14.y)],
    bonds: [
      ...ring.bonds,
      { id: 200, a: 1, b: 10, order: 1 },
      { id: 201, a: 10, b: 11, order: 2 },
      { id: 202, a: 10, b: 12, order: 1 },
      { id: 203, a: 12, b: 13, order: 1 },
      { id: 204, a: 13, b: 14, order: 1 },
    ],
  };
}

describe("Clean-up of a ring of nine or more drawn with its double bonds all cis", () => {
  it("lays out ethyl 1H-azonine-1-carboxylate drawn by hand as a nonagon: a regular nonagon, its four double bonds still cis", async () => {
    const drawn = azonineDrawn();
    // (the drawing states its four ring double bonds cis)
    expect(cisTransOf(drawn)).toEqual({ cis: 4, trans: 0 });
    const { store, doc } = canvas(drawn);
    const settled = await cleanUp(store).then(
      () => "laid out",
      (e: Error) => e.message,
    );
    expect(settled).toBe("laid out");
    const after = store.getState().model;
    expect(doc.history().undoDepth).toBe(1);
    expect(sameStereo(drawn, after)).toBe(true);
    expect(cisTransOf(after)).toEqual({ cis: 4, trans: 0 });
    const { angles, bonds } = shapeOf(after, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const l of bonds) expect(l).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    for (const t of angles) expect(t).toBeCloseTo(140, 1);
  }, measured(251));

  it("lays it out with its CO2Et written as a label on the N, too", async () => {
    const whole = azonineDrawn();
    const drawn: Model = {
      atoms: [...whole.atoms.filter((a) => a.id <= 9), { ...whole.atoms.find((a) => a.id === 10)!, el: "CO2Et" }],
      bonds: whole.bonds.filter((b) => b.a <= 10 && b.b <= 10),
    };
    expect(cisTransOf(drawn)).toEqual({ cis: 4, trans: 0 });
    const { store } = canvas(drawn);
    const settled = await cleanUp(store).then(
      () => "laid out",
      (e: Error) => e.message,
    );
    expect(settled).toBe("laid out");
    const after = store.getState().model;
    expect(sameStereo(drawn, after)).toBe(true);
    const { angles } = shapeOf(after, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const t of angles) expect(t).toBeCloseTo(140, 1);
  });

  it("draws the azonine from its SMILES too: its plugin's drawing, a nonagon, laid out as a regular nonagon, not drawn as it came", async () => {
    // (the MOL block a plugin sends for the SMILES, at its own bond length of 1.5, drawn as the hand drew it: its four double bonds cis)
    const k = NOMINAL_BOND_LENGTH;
    const m = azonineDrawn();
    const block = molblockOf({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: (1.5 * a.x) / k, y: (1.5 * a.y) / k })) });
    const laid = await drawnFromPlugin(block);
    expect(laid.asCame).toBeUndefined();
    expect(cisTransOf(laid)).toEqual({ cis: 4, trans: 0 });
    const { angles, bonds } = shapeOf(laid, laid.atoms.slice(0, 9).map((a) => a.id));
    for (const l of bonds) expect(l).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    for (const t of angles) expect(t).toBeCloseTo(140, 1);
  });

  it("lays out all-cis [10]annulene drawn as a decagon: a regular decagon, its five double bonds still cis", async () => {
    const ring = ringDrawn(Array.from({ length: 10 }, () => "C"));
    // (every other bond double, all five: the last one closes the ring)
    const bonds = ring.bonds.map((b, k) => (k % 2 === 1 ? { ...b, order: 2 as const } : b));
    const drawn: Model = { atoms: ring.atoms, bonds };
    expect(cisTransOf(drawn)).toEqual({ cis: 5, trans: 0 });
    const { store } = canvas(drawn);
    const settled = await cleanUp(store).then(
      () => "laid out",
      (e: Error) => e.message,
    );
    expect(settled).toBe("laid out");
    const after = store.getState().model;
    expect(sameStereo(drawn, after)).toBe(true);
    const { angles, bonds: lengths } = shapeOf(after, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const l of lengths) expect(l).toBeCloseTo(NOMINAL_BOND_LENGTH, 3);
    for (const t of angles) expect(t).toBeCloseTo(144, 1);
  });
});
