import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { perceive, type LayoutInput } from "./perceive";
import { nsMiddle, tetrapyrroleIn } from "./tetrapyrrole";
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

/**
 * A ring of fifteen, two of its pyrroles joined directly. Worked out by hand from regular pentagons of bond 1: an alpha carbon stands 0.809 off its
 * pyrrole's axis and 0.588 out along it from the N. With every N 1.37 from the middle and pointing to it, an alpha carbon is 2.118 from the middle, 22.45
 * degrees off its N's way. The two joined directly are half a bond either side of the line through the middle, 13.66 degrees off it: so their N stand 36.11
 * off it, and the other two a third of what is left of the half turn, 47.96. At a link two alpha carbons are 51.02 degrees apart, 1.824 of a bond, which
 * makes 131.7 degrees at the link, 2.322 from the middle.
 */
describe("a corrole and a corrin, two of whose pyrroles are joined directly", () => {
  const CORROLE = "C1=CC2=C*C3=CC=C(N3)C4=CC=C(N4)C*=C5C=CC(=N5)C#=C1N2";
  /** A corrole, `side` on each of the two links beside the short side, `across` on the one across from it. */
  const corrole = (side = "", across = "") => CORROLE.split("*").join(side).replace("#", across);
  const CORRIN = "C1CC2=NC1C3CCC(=N3)C=C4CCC(=N4)C=C5CCC(=C2)N5";

  function stood(smiles: string) {
    const input: LayoutInput = fromSmiles(smiles);
    const mol = perceive(input);
    const { x, y } = layout2D(input);
    const tp = tetrapyrroleIn(mol, new Set(mol.pieces[0]))!;
    const middle = nsMiddle(tp.ns, (a) => ({ x: x[a], y: y[a] }));
    const at = (a: number) => ({ x: x[a] - middle.x, y: y[a] - middle.y });
    const way = (a: number) => (deg(Math.atan2(at(a).y, at(a).x)) + 360) % 360;
    const far = (a: number) => Math.hypot(at(a).x, at(a).y);
    const [p, q] = tp.joined!.map(at);
    const short = (deg(Math.atan2(p.y + q.y, p.x + q.x)) + 360) % 360;
    const angle = (a: number, b: number, c: number) => {
      const t = Math.abs(deg(Math.atan2(at(a).y - at(b).y, at(a).x - at(b).x) - Math.atan2(at(c).y - at(b).y, at(c).x - at(b).x)));
      return Math.min(t, 360 - t);
    };
    const links = tp.ring.filter((a) => !mol.ringsOf[a].some((r) => mol.rings[r].length === 5));
    return { mol, tp, at, way, far, short, angle, links };
  }
  const sorted = (v: readonly number[]) => [...v].sort((p, q) => p - q);

  it.each([["corrole", corrole()], ["corrin", CORRIN]])("%s: each N pointing to the middle, as far from it; the short side one bond, upright, at the left", (_, smiles) => {
    const { mol, tp, at, way, far, short, links } = stood(smiles);
    sorted(tp.ns.map(way)).forEach((t, i) => expect(t).toBeCloseTo([47.96, 143.89, 216.11, 312.04][i], 1));
    for (const a of tp.ns) {
      expect(far(a)).toBeCloseTo(1.37, 3);
      // (its pyrrole's middle straight on from it)
      const ring = mol.rings.find((r) => r.length === 5 && r.includes(a))!;
      const c = { x: ring.reduce((s, b) => s + at(b).x, 0) / 5, y: ring.reduce((s, b) => s + at(b).y, 0) / 5 };
      expect((deg(Math.atan2(c.y, c.x)) + 360) % 360).toBeCloseTo(way(a), 1);
    }
    const [p, q] = tp.joined!.map(at);
    expect(Math.abs(p.y - q.y)).toBeCloseTo(1, 2);
    expect(p.x).toBeCloseTo(q.x, 3);
    expect(short).toBeCloseTo(180, 2);
    expect(links).toHaveLength(3);
    sorted(links.map((a) => (way(a) + 1) % 360)).forEach((t, i) => expect(t - 1).toBeCloseTo([0, 95.93, 264.07][i], 1));
    for (const a of links) expect(far(a)).toBeCloseTo(2.322, 2);
  });

  it("corrole: 131.7 degrees at each link, as in the square; beside a link 120.2 on the N's side and 131.8 on the other; where two join, 107.9 and 144.1", () => {
    const { mol, tp, angle, links } = stood(corrole());
    const own = (c: number) => mol.rings.find((r) => r.length === 5 && r.includes(c))!;
    const beside = (c: number, on: number, [n, beta]: readonly [number, number]) => {
      const near = mol.neighbours[c].filter((v) => own(c).includes(v));
      expect(angle(on, c, near.find((v) => mol.el[v] === "N")!)).toBeCloseTo(n, 1);
      expect(angle(on, c, near.find((v) => mol.el[v] !== "N")!)).toBeCloseTo(beta, 1);
    };
    for (const m of links) {
      const [a, b] = mol.neighbours[m];
      expect(angle(a, m, b)).toBeCloseTo(131.7, 1);
      for (const c of [a, b]) beside(c, m, [120.2, 131.8]);
    }
    const [p, q] = tp.joined!;
    beside(p, q, [107.9, 144.1]);
    beside(q, p, [107.9, 144.1]);
  });

  it("a corrole's short side on the side its groups leave: three phenyls or fluorinated ones have one hanging straight down and the short side above; a chain beside it hangs down, the short side at the left", () => {
    for (const aryl of ["(c9ccccc9)", "(c9c(F)c(F)c(F)c(F)c9F)"]) expect(stood(corrole(aryl, aryl)).short, aryl).toBeCloseTo(90, 1);
    expect(stood(corrole("", "(CCCCCC)")).short).toBeCloseTo(90, 1);
    const beside = stood(CORROLE.replace("*", "(CCCCCC)").replace("*", "").replace("#", ""));
    expect(beside.short).toBeCloseTo(180, 1);
    const chain = beside.mol.el.flatMap((_, a) => (beside.mol.ringsOf[a].length ? [] : [a]));
    expect(chain).toHaveLength(6);
    for (const a of chain) expect(beside.at(a).y).toBeLessThan(-2);
  });

  it("a corrin's at the left whatever hangs from it, and of its two carbons there the one with a methyl above; alike in that, what hangs from the ring below", () => {
    const hangs = (smiles: string) => {
      const d = stood(smiles);
      return { ...d, groups: d.mol.el.flatMap((_, a) => (d.mol.ringsOf[a].length ? [] : [a])) };
    };
    // (a chain on the link across from the short side, which turns a corrole)
    expect(hangs("C1CC2=NC1C3CCC(=N3)C=C4CCC(=N4)C(CCCCCC)=C5CCC(=C2)N5").short).toBeCloseTo(180, 1);
    // (a methyl on one of the two, a chain on the other's pyrrole or on its own)
    for (const on of ["C1CC2=NC1(C)C3CC(CCCCCC)C(=N3)C=C4CCC(=N4)C=C5CCC(=C2)N5", "C1C(CCCCCC)C2=NC1(C)C3CCC(=N3)C=C4CCC(=N4)C=C5CCC(=C2)N5"]) {
      const d = hangs(on);
      const methyl = d.groups.find((a) => d.mol.neighbours[a].some((v) => d.tp.joined!.includes(v)))!;
      const carries = d.mol.neighbours[methyl][0];
      expect(d.short, on).toBeCloseTo(180, 1);
      expect(d.at(carries).y, on).toBeCloseTo(0.5, 2);
      expect(d.at(methyl).y, on).toBeGreaterThan(0);
    }
    for (const on of ["C1C(CCCCCC)C2=NC1C3CCC(=N3)C=C4CCC(=N4)C=C5CCC(=C2)N5", "C1CC2=NC1C3CC(CCCCCC)C(=N3)C=C4CCC(=N4)C=C5CCC(=C2)N5"]) for (const a of hangs(on).groups) expect(hangs(on).at(a).y, on).toBeLessThan(0);
  }, measured(300));

  it("a cobalt ion of its own at the mean of the four N, no bond added", () => {
    const input = fromSmiles(`${CORRIN}.[Co+2]`);
    const mol = perceive(input);
    const { x, y } = layout2D(input);
    const co = mol.el.indexOf("Co");
    const ns = mol.el.flatMap((e, a) => (e === "N" ? [a] : []));
    expect(x[co]).toBeCloseTo(ns.reduce((s, a) => s + x[a], 0) / 4, 6);
    expect(y[co]).toBeCloseTo(ns.reduce((s, a) => s + y[a], 0) / 4, 6);
  });

  it("no ring of fifteen but with one atom at three of its sides and none at the fourth: two CH2 at one side and none at two is another", () => {
    const mol = perceive(fromSmiles("c12ccc([nH]1)c1ccc([nH]1)c1ccc([nH]1)Cc1ccc([nH]1)CC2"));
    expect(mol.rings.some((r) => r.length === 15)).toBe(true);
    expect(tetrapyrroleIn(mol, new Set(mol.pieces.flat()))).toBeNull();
  });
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
