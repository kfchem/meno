import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expected, page, read } from "../configuration/corpusCheck";
import { cleanUp } from "./cleanUp";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { Model } from "../store/types";
import heldOut from "../../../../../scripts/layout/heldout.json";
import { measured } from "../../../../testing/timeouts";

// A bridged ring system drawn ring by ring in its forms (lib/layout/cageForms), turned and turned over on the page and cleaned up: the
// same compound at every centre, the same drawing as Clean-up makes of the drawing put down, and nothing moved by Clean-up pressed again.

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const ACONITINE = (heldOut as { molecules: { name: string; smiles: string }[] }).molecules.find((m) => m.name === "Aconitine")!.smiles;
// (aconitine with an N-methyl for its N-ethyl)
const MESACONITINE =
  "CN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H](C31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6OC(=O)C7=CC=CC=C7)([C@H]([C@@H]5O)OC)O)OC(=O)C)OC)OC)O)COC";

const BIELSCHOWSKYSIN = "CC1=C[C@]23[C@H]4[C@H]5[C@]2([C@@H](C[C@@H]6[C@@H]([C@]1(O3)O)O[C@@H](C6=C)O)OC(=O)C)C(=O)O[C@H]5C[C@]4(C)O";

/** Each atom's place and depth about the middle of the atoms, and each bond, by id: the drawing wherever it stands. */
function shape(m: Model) {
  const mid = m.atoms.reduce((p, a) => ({ x: p.x + a.x / m.atoms.length, y: p.y + a.y / m.atoms.length }), { x: 0, y: 0 });
  const r = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
  return {
    atoms: [...m.atoms].sort((p, q) => p.id - q.id).map((a) => [a.id, a.el, r(a.x - mid.x), r(a.y - mid.y), a.z == null ? null : r(a.z)]),
    bonds: [...m.bonds].sort((p, q) => p.id - q.id).map((b) => [b.id, b.a, b.b, b.order, b.stereo ?? null, b.narrow ?? null]),
  };
}

const once = <T,>(ids: T[]) => new Set(ids).size === ids.length;

async function cleaned(model: Model, turn: number, over: boolean) {
  const p = page(model);
  const st = p.st;
  const atoms = st().model.atoms;
  const mid = atoms.reduce((q, a) => ({ x: q.x + a.x / atoms.length, y: q.y + a.y / atoms.length }), { x: 0, y: 0 });
  const t = (turn * Math.PI) / 180;
  st().moveAtoms(
    atoms.map((a) => ({ id: a.id, x: mid.x + (a.x - mid.x) * Math.cos(t) - (a.y - mid.y) * Math.sin(t), y: mid.y + (a.x - mid.x) * Math.sin(t) + (a.y - mid.y) * Math.cos(t) })),
    "turn",
  );
  if (over) {
    st().selectAll();
    st().turnSelectionOver("vertical");
    st().clearSel();
  }
  await vi.runAllTimersAsync();
  await cleanUp(p.store, null);
  await vi.runAllTimersAsync();
  const first = st().model;
  await cleanUp(p.store, null);
  await vi.runAllTimersAsync();
  p.stop();
  return { first, again: st().model };
}

describe("a cage drawn in its forms, turned and turned over, then cleaned up", () => {
  it.each([
    ["aconitine", ACONITINE],
    ["mesaconitine", MESACONITINE],
  ])("%s: the same compound, the same drawing, and Clean-up again moves nothing", { timeout: measured(15_000) }, async (_, smiles) => {
    const c = expected(smiles);
    const put = drawnFromSmiles(smiles);
    const { first: asPut } = await cleaned(put, 0, false);
    // (Clean-up of the drawing the layout made writes its esters as labels and moves no atom it keeps: each where the layout put it, the
    //  cage's atoms at their depths - the H it draws at a centre is its own)
    const kept = asPut.atoms.filter((a) => put.atoms.some((b) => b.id === a.id));
    expect(kept.length).toBeGreaterThan(30);
    const placed = (id: number) => put.atoms.find((b) => b.id === id)!;
    const offset = { x: kept[0].x - placed(kept[0].id).x, y: kept[0].y - placed(kept[0].id).y };
    for (const a of kept) {
      const was = placed(a.id);
      expect(Math.hypot(a.x - was.x - offset.x, a.y - was.y - offset.y), `atom ${a.id}`).toBeLessThan(1e-6);
      expect(a.z == null ? null : Math.round(a.z * 1e6), `atom ${a.id}'s depth`).toBe(was.z == null ? null : Math.round(was.z * 1e6));
    }
    for (const turn of [37, 120, 250])
      for (const over of [false, true]) {
        const { first, again } = await cleaned(put, turn, over);
        const said = `turned ${turn} degrees${over ? " and turned over" : ""}`;
        expect(read(first), said).toBe(c);
        expect(once(first.atoms.map((a) => a.id)) && once(first.bonds.map((b) => b.id)), `${said}: each id once`).toBe(true);
        expect(shape(first), `${said}: drawn as Clean-up draws it put down`).toEqual(shape(asPut));
        expect(shape(again), `${said}: Clean-up again`).toEqual(shape(first));
      }
  });
});

// (its acetate written AcO by Clean-up: a label near the lactone's O, which the drawing from the SMILES does not have)
describe("a system with a ring of eight, laid flat by Clean-up as from its SMILES", () => {
  it.each([
    ["bielschowskysin", BIELSCHOWSKYSIN],
    ["its mirror image", BIELSCHOWSKYSIN.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"))],
  ])("%s: no atom with a depth, the same compound, the same drawing however it was turned, and Clean-up again moves nothing", { timeout: 240_000 }, async (_, smiles) => {
    const c = expected(smiles);
    const put = drawnFromSmiles(smiles);
    const { first: asPut } = await cleaned(put, 0, false);
    for (const m of [put, asPut]) {
      expect(m.atoms.filter((a) => a.z != null)).toEqual([]);
      expect(m.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length).toBeGreaterThanOrEqual(11);
      expect(read(m)).toBe(c);
    }
    expect(asPut.atoms.some((a) => a.el === "OAc" || a.el === "AcO")).toBe(true);
    for (const [turn, over] of [[37, false], [250, true]] as const) {
      const { first, again } = await cleaned(put, turn, over);
      expect(read(first)).toBe(c);
      expect(shape(first)).toEqual(shape(asPut));
      expect(shape(again)).toEqual(shape(first));
    }
  });

  // (from its SMILES two OH of the flat drawing stand too near each other; cleaned up, two atoms of it do: its solid has neither)
  it("brachialactone, a ring of eight in it, stays a solid on both paths: its flat drawing has a fault that its solid has not", { timeout: 60_000 }, async () => {
    const put = drawnFromSmiles("[H][C@]12C[C@@]3(C)CC[C@H](C(C)C)[C@]3([H])C/C=C3/C(=O)O[C@]([H])(C[C@]31[H])[C@]2(O)CO");
    const { first } = await cleaned(put, 0, false);
    for (const m of [put, first]) expect(m.atoms.filter((a) => a.z != null).length).toBeGreaterThan(0);
  });
});
