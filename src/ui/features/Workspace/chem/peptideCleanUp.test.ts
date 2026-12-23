import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { expected, page, read } from "../configuration/corpusCheck";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { Model } from "../store/types";
import { cleanUp, laidOut } from "./cleanUp";

// A linear peptide with prolines, or with a palmitoyl lysine whose chain runs level beside it, typed as SMILES, moved about on the page
// and cleaned up: the same drawing whichever way it came - one level line (lib/layout/peptideChain.test.ts, longSideChain.test.ts) - the
// same compound at every centre, and nothing moved by Clean-up pressed again.

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Each by its name and SMILES, and how far its atoms are knocked about, in bond lengths: as far as leaves every centre's marks readable. */
const PEPTIDES: [string, string, number][] = [
  [
    "angiotensin II",
    "N[C@@H](CC(=O)O)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](C(C)C)C(=O)N[C@@H](Cc1ccc(O)cc1)C(=O)N[C@@H]([C@@H](C)CC)C(=O)N[C@@H](Cc1c[nH]cn1)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)O",
    0.3,
  ],
  [
    "bradykinin",
    "N[C@@H](CCCNC(=N)N)C(=O)N1CCC[C@H]1C(=O)N1CCC[C@H]1C(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CO)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CCCNC(=N)N)C(=O)O",
    0.3,
  ],
  [
    "a palmitoyl lysine between alanines and a phenylalanine",
    "N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](CCCCNC(=O)CCCCCCCCCCCCCCC)C(=O)N[C@@H](C)C(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](C)C(=O)O",
    0.2,
  ],
  [
    "a gamma-glutamyl palmitoyl lysine between arginines, no ring in it",
    "N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](CCCCNC(=O)CC[C@H](NC(=O)CCCCCCCCCCCCCCC)C(=O)O)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](CCCNC(=N)N)C(=O)O",
    0.2,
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

/** A peptide's main chain from its first residue's N, by id: each residue's N, alpha carbon and carbonyl carbon. */
function mainChain(m: Model, n: number): number[] {
  const el = (id: number) => m.atoms.find((a) => a.id === id)!.el;
  const next = (id: number, order: number) => m.bonds.filter((b) => b.order === order && (b.a === id || b.b === id)).map((b) => (b.a === id ? b.b : b.a));
  const acyl = (id: number) => el(id) === "C" && next(id, 2).some((v) => el(v) === "O");
  const chain = [n];
  for (;;) {
    const at = chain[chain.length - 1];
    const alpha = next(at, 1).find((v) => !chain.includes(v) && el(v) === "C" && !acyl(v) && next(v, 1).some(acyl));
    if (alpha == null) return chain;
    const carbonyl = next(alpha, 1).find(acyl)!;
    chain.push(alpha, carbonyl);
    const on = next(carbonyl, 1).find((v) => el(v) === "N" && next(v, 1).length === 2);
    if (on == null) return chain;
    chain.push(on);
  }
}

describe("a linear peptide, cleaned up", () => {
  it.each(PEPTIDES)("%s: as typed, from a drawing with its atoms knocked about too, and pressed again nothing moves", { timeout: 300_000 }, async (_, smiles, by) => {
    const typed = drawnFromSmiles(smiles, "flat", true);
    const bond = typed.bonds[0];
    const at = (id: number) => typed.atoms.find((a) => a.id === id)!;
    const L = Math.hypot(at(bond.a).x - at(bond.b).x, at(bond.a).y - at(bond.b).y);
    // (each atom moved either way, by a fixed sum of its place in the list)
    const knocked = { ...typed, atoms: typed.atoms.map((a, i) => ({ ...a, x: a.x + by * L * Math.sin(7 * i), y: a.y + by * L * Math.cos(11 * i) })) };
    expect(read(knocked)).toBe(expected(smiles));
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

  // (its acyl group and its first residue's N written as one label by Clean-up, AcHN; as placed, that label's group drawn out where it stands)
  it.each([
    ["Ac-Ala-Phe-Ala-Ala-Ala-NH2", "CC(=O)N[C@@H](C)C(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N", "NHAc"],
    [
      "Ac-Ala4-Lys(palmitoyl)-Ala4-NH2",
      "CC(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](CCCCNC(=O)CCCCCCCCCCCCCCC)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N",
      "NHAc",
    ],
    ["Boc-Ala-Ala-Ala-OMe", "CC(C)(C)OC(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)OC", "NHBoc"],
  ])("%s: level from its first residue's N on, as placed and cleaned up, nothing on the next residue's H", { timeout: 300_000 }, async (_, smiles, label) => {
    const typed = drawnFromSmiles(smiles, "flat", true);
    const bond = typed.bonds[0];
    const L = Math.hypot(...(["x", "y"] as const).map((k) => typed.atoms.find((a) => a.id === bond.a)![k] - typed.atoms.find((a) => a.id === bond.b)![k]));
    const placing = laidOut(typed);
    await vi.runAllTimersAsync();
    const placed = await placing;
    const knocked = { ...typed, atoms: typed.atoms.map((a, i) => ({ ...a, x: a.x + 0.15 * L * Math.sin(7 * i), y: a.y + 0.15 * L * Math.cos(11 * i) })) };
    const cleaned: Model[] = [];
    for (const start of [typed, knocked, placed]) {
      const p = page(start);
      await vi.runAllTimersAsync();
      await cleanUp(p.store, null);
      await vi.runAllTimersAsync();
      cleaned.push(p.st().model);
      p.stop();
    }
    for (const m of [placed, ...cleaned]) expect(read(m)).toBe(expected(smiles));
    for (const m of cleaned) expect(m.atoms.filter((a) => a.el === label)).toHaveLength(1);
    // (Clean-up moves no atom of what was placed, and is the same from the others: each atom both have, from the label's N)
    const n = cleaned[0].atoms.find((a) => a.el === label)!.id;
    const from = (m: Model) => ((o) => new Map(m.atoms.map((a) => [a.id, { x: a.x - o.x, y: a.y - o.y }])))(m.atoms.find((a) => a.id === n)!);
    const at = from(placed);
    for (const m of cleaned) for (const [id, q] of from(m)) if (at.has(id)) expect(Math.hypot(q.x - at.get(id)!.x, q.y - at.get(id)!.y)).toBeLessThan(1e-6 * L);
    // (along the main chain from the label's N: its atoms by the SMILES, read back from its C end's carbon)
    const chain = mainChain(typed, n);
    expect(chain.length).toBeGreaterThan(8);
    chain.slice(1).forEach((b, i) => expect(Math.abs((Math.atan2(at.get(b)!.y - at.get(chain[i])!.y, at.get(b)!.x - at.get(chain[i])!.x) * 180) / Math.PI)).toBeCloseTo(30, 6));
    expect(at.get(chain[1])!.x).toBeGreaterThan(0);
    // (no atom of the group drawn out nearer than a bond's length to one it is not bonded to: not on a letter, nor on the next N's H)
    const group = placed.atoms.filter((a) => !cleaned[0].atoms.some((q) => q.id === a.id));
    const rest = placed.atoms.filter((a) => a.id !== n && !group.includes(a));
    for (const g of group) for (const a of rest) expect(Math.hypot(g.x - a.x, g.y - a.y)).toBeGreaterThan(0.99 * L);
  });
});
