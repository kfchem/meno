import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expected, page, read } from "../configuration/corpusCheck";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";

// A linear peptide with prolines, typed as SMILES, moved about on the page and cleaned up: the same drawing whichever way it came - one
// level line (lib/layout/peptideChain.test.ts) - the same compound at every centre, and nothing moved by Clean-up pressed again.

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const PEPTIDES: [string, string][] = [
  [
    "angiotensin II",
    "N[C@@H](CC(=O)O)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](C(C)C)C(=O)N[C@@H](Cc1ccc(O)cc1)C(=O)N[C@@H]([C@@H](C)CC)C(=O)N[C@@H](Cc1c[nH]cn1)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)O",
  ],
  [
    "bradykinin",
    "N[C@@H](CCCNC(=N)N)C(=O)N1CCC[C@H]1C(=O)N1CCC[C@H]1C(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CO)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CCCNC(=N)N)C(=O)O",
  ],
];

/** Each atom's place from the first atom's, by id. */
function places(m: Model) {
  const o = m.atoms.reduce((p, q) => (q.id < p.id ? q : p));
  return new Map(m.atoms.map((a) => [a.id, { x: a.x - o.x, y: a.y - o.y }]));
}

/** The furthest any atom of the one lies from its place in the other. */
const apart = (p: Model, q: Model) => {
  const at = places(q);
  return Math.max(...[...places(p)].map(([id, a]) => Math.hypot(a.x - at.get(id)!.x, a.y - at.get(id)!.y)));
};

describe("a linear peptide with prolines, cleaned up", () => {
  it.each(PEPTIDES)("%s: as typed, from a drawing with its atoms knocked about too, and pressed again nothing moves", { timeout: 300_000 }, async (_, smiles) => {
    const typed = drawnFromSmiles(smiles, "flat", true);
    const bond = typed.bonds[0];
    const at = (id: number) => typed.atoms.find((a) => a.id === id)!;
    const L = Math.hypot(at(bond.a).x - at(bond.b).x, at(bond.a).y - at(bond.b).y);
    // (each atom moved by up to 0.3 of a bond either way, by a fixed sum of its place in the list)
    const knocked = { ...typed, atoms: typed.atoms.map((a, i) => ({ ...a, x: a.x + 0.3 * L * Math.sin(7 * i), y: a.y + 0.3 * L * Math.cos(11 * i) })) };
    for (const start of [typed, knocked]) {
      const p = page(start);
      await vi.runAllTimersAsync();
      await cleanUp(p.store, null);
      await vi.runAllTimersAsync();
      const first = p.st().model;
      await cleanUp(p.store, null);
      await vi.runAllTimersAsync();
      const again = p.st().model;
      p.stop();
      expect(read(first)).toBe(expected(smiles));
      expect(apart(first, typed)).toBeLessThan(1e-6 * L);
      expect(apart(again, first)).toBeLessThan(1e-6 * L);
    }
  });
});
