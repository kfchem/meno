import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { perceive, type LayoutInput } from "./perceive";
import { tetrapyrroleIn } from "./tetrapyrrole";
import benchmark from "../../../scripts/layout/molecules.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";

/**
 * Tetrapyrroles as their usual drawings have them (docs/LAYOUT-2D.md, *Rings of rings*): the ring of sixteen a square, the four
 * pyrroles at its corners - each N on a diagonal of the square - a metal given as an ion of its own at the middle of the four N
 * with no bond added, and a long chain off the rings (chlorophyll's phytyl) a regular zigzag clear of them. The known answers are
 * worked out by hand from that construction: an N on a diagonal stands at 45, 135, 225 or 315 degrees from the middle; a regular
 * zigzag has every angle 120 degrees, its groups on the bisectors.
 */

const smilesOf = (name: string) => benchmark.molecules.find((m) => m.name === name)!.smiles!;

function laid(name: string) {
  const input: LayoutInput = fromSmiles(smilesOf(name));
  const mol = perceive(input);
  const { x, y } = layout2D(input);
  const all = new Set(mol.pieces.flat());
  const tp = tetrapyrroleIn(mol, all)!;
  const middle = { x: tp.ns.reduce((s, a) => s + x[a], 0) / 4, y: tp.ns.reduce((s, a) => s + y[a], 0) / 4 };
  return { input, mol, x, y, tp, middle };
}

const deg = (r: number) => (r * 180) / Math.PI;

describe("a tetrapyrrole drawn as a square, its pyrroles at the corners", () => {
  it.each(["Porphine", "Heme b", "Chlorophyll a"])("%s: each N on a diagonal of the square, all four as far from the middle", (name) => {
    const { x, y, tp, middle } = laid(name);
    expect(tp).not.toBeNull();
    const far = tp.ns.map((a) => Math.hypot(x[a] - middle.x, y[a] - middle.y));
    for (const d of far) expect(d).toBeCloseTo(far[0], 3);
    const ways = tp.ns.map((a) => ((deg(Math.atan2(y[a] - middle.y, x[a] - middle.x)) % 360) + 360) % 360).sort((p, q) => p - q);
    [45, 135, 225, 315].forEach((w, i) => expect(Math.abs(ways[i] - w)).toBeLessThan(0.5));
  }, measured(4_000));

  // (worked out from the construction: pentagons of bond 1 at the corners, each link one bond from the two carbons it joins)
  it("porphine: 131.6 degrees at each link; outside each carbon beside an N, 123.2 on the N's side and 128.8 on the other", () => {
    const { mol, x, y, tp } = laid("Porphine");
    const angle = (a: number, b: number, c: number) =>
      deg(Math.abs(Math.atan2((x[a] - x[b]) * (y[c] - y[b]) - (y[a] - y[b]) * (x[c] - x[b]), (x[a] - x[b]) * (x[c] - x[b]) + (y[a] - y[b]) * (y[c] - y[b]))));
    const inSquare = new Set(tp.ring);
    const links = tp.ring.filter((a) => !mol.ringsOf[a].some((r) => mol.rings[r].length === 5));
    expect(links).toHaveLength(4);
    for (const m of links) {
      const [a, b] = mol.neighbours[m].filter((v) => inSquare.has(v));
      expect(Math.abs(angle(a, m, b) - 131.57)).toBeLessThan(0.05);
      for (const c of [a, b]) {
        const n = mol.neighbours[c].find((v) => mol.el[v] === "N")!;
        const beta = mol.neighbours[c].find((v) => v !== m && v !== n)!;
        expect(Math.abs(angle(m, c, n) - 123.22)).toBeLessThan(0.05);
        expect(Math.abs(angle(m, c, beta) - 128.78)).toBeLessThan(0.05);
      }
    }
  }, measured(4_000));

  it.each(["Heme b", "Chlorophyll a"])("%s: the metal ion at the middle of the four N, and no bond added to it", (name) => {
    const { input, mol, x, y, middle } = laid(name);
    const metal = mol.pieces.find((p) => p.length === 1 && ["Fe", "Mg"].includes(mol.el[p[0]]))![0];
    expect(Math.hypot(x[metal] - middle.x, y[metal] - middle.y)).toBeLessThan(1e-6);
    expect(input.bonds.some((b) => b.a === metal || b.b === metal)).toBe(false);
    expect(mol.neighbours[metal]).toHaveLength(0);
  }, measured(4_000));

  it("heme b: its two propionic acids hang down", () => {
    const { mol, y, middle } = laid("Heme b");
    const acids = mol.el.flatMap((e, a) => (e === "C" && !mol.ringsOf[a].length && mol.neighbours[a].filter((v) => mol.el[v] === "O").length === 2 ? [a] : []));
    expect(acids).toHaveLength(2);
    for (const c of acids) expect(y[c]).toBeLessThan(middle.y - 2);
  }, measured(4_000));

  it("chlorophyll a: ring E at the bottom, by the lower right corner", () => {
    const { mol, x, y, tp, middle } = laid("Chlorophyll a");
    const inSquare = new Set(tp.ring);
    const ringE = mol.rings.find((r) => r.length === 5 && r.some((a) => inSquare.has(a)) && !r.some((a) => mol.el[a] === "N"))!;
    expect(ringE).toBeDefined();
    const own = ringE.filter((a) => !inSquare.has(a));
    for (const a of own) {
      expect(y[a]).toBeLessThan(Math.min(...tp.ns.map((n) => y[n])));
      expect(x[a]).toBeGreaterThan(middle.x);
    }
  }, measured(4_000));

  it("chlorophyll a: the phytyl a regular zigzag, every angle 120 degrees, no atom of it nearer the rings than 1.5 bonds", () => {
    const { mol, x, y } = laid("Chlorophyll a");
    // the phytyl: the twenty carbons beyond the ester O of the propionate
    const side = (from: number, to: number) => {
      const seen = new Set([from, to]);
      const out = [to];
      for (let i = 0; i < out.length; i++) {
        for (const v of mol.neighbours[out[i]]) {
          if (seen.has(v)) continue;
          seen.add(v);
          out.push(v);
        }
      }
      return out;
    };
    const ester = mol.el.flatMap((e, o) => (e === "O" && mol.neighbours[o].length === 2 ? mol.neighbours[o].map((c) => side(o, c)) : []));
    const phytyl = ester.find((s) => s.length === 20 && s.every((a) => mol.el[a] === "C"))!;
    expect(phytyl).toBeDefined();
    const ringAtoms = mol.el.flatMap((_, a) => (mol.ringsOf[a].length ? [a] : []));
    for (const a of phytyl) {
      const around = mol.neighbours[a].map((v) => Math.atan2(y[v] - y[a], x[v] - x[a])).sort((p, q) => p - q);
      if (around.length < 2) continue;
      // each angle between two bonds next to each other round the atom: 120, and 240 on the far side of an atom of two
      const gaps = around.map((t, i) => deg((i + 1 < around.length ? around[i + 1] : around[0] + 2 * Math.PI) - t));
      for (const g of gaps) expect(Math.min(Math.abs(g - 120), Math.abs(g - 240))).toBeLessThan(0.5);
      for (const r of ringAtoms) expect(Math.hypot(x[a] - x[r], y[a] - y[r])).toBeGreaterThanOrEqual(1.5);
    }
  }, measured(4_000));
});

describe("a ring of rings that is no tetrapyrrole", () => {
  it("alpha-cyclodextrin: still set round a circle, each glycosidic O as far from the middle", () => {
    const input = fromSmiles(smilesOf("alpha-Cyclodextrin"));
    const mol = perceive(input);
    const { x, y } = layout2D(input);
    expect(tetrapyrroleIn(mol, new Set(mol.pieces.flat()))).toBeNull();
    // (each in the ring of rings alone, between two glucoses)
    const links = mol.el.flatMap((e, a) => (e === "O" && mol.ringsOf[a].length && mol.ringsOf[a].every((r) => mol.rings[r].length > 6) ? [a] : []));
    expect(links).toHaveLength(6);
    const cx = links.reduce((s, a) => s + x[a], 0) / 6;
    const cy = links.reduce((s, a) => s + y[a], 0) / 6;
    const far = links.map((a) => Math.hypot(x[a] - cx, y[a] - cy));
    for (const d of far) expect(d).toBeCloseTo(far[0], 2);
  }, measured(4_000));
});
