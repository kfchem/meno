import { describe, expect, it } from "vitest";
import type { Grown } from "./assemble";
import { layout2D } from "./engine";
import { mirror } from "./geometry";
import { perceive, type LayoutInput } from "./perceive";
import { misreadCentres } from "./readBack";
import { nsMiddle, placesRound, tetrapyrroleIn } from "./tetrapyrrole";
import { tetrapyrroleGroups } from "./tetrapyrroleGroups";
import benchmark from "../../../scripts/layout/molecules.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";
import { CHLOROPHYLLS, everyForm, GROUPS, porphyrin, VITAMIN_B12, withoutItsMetal } from "./testdata/tetrapyrroles";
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

/**
 * One compound, one drawing: a tetrapyrrole's ring can be written with its double bonds in up to twelve ways, and its atoms in any order. Worked out
 * by hand from the square: the lower outer carbon of the lower right pyrrole lies 3.050 out along the diagonal and half a bond off it, at (1.803,
 * -2.510); its group leaves at -81 degrees and turns outward by 60 at every other bond, so a propionic acid's carbons lie at (1.960, -3.498), (2.893,
 * -3.856) and (3.050, -4.844), the O of its C=O at (3.983, -5.202) and its OH at (2.273, -5.473).
 */
describe("a tetrapyrrole, one drawing", () => {
  const COMPOUNDS: Record<string, LayoutInput> = {
    ...Object.fromEntries(Object.entries(GROUPS).map(([name, groups]) => [name, fromSmiles(porphyrin(groups, "[Fe]"))])),
    haemin: fromSmiles(porphyrin(GROUPS["haem b"], "[Fe]", "Cl*")),
    ...Object.fromEntries(Object.entries({ ...CHLOROPHYLLS, "vitamin B12": VITAMIN_B12 }).map(([name, smiles]) => [name, fromSmiles(smiles)])),
  };
  /** A drawing to look at, but for which bonds of the ring are double: each atom with its H's where it is, and each bond and wedge. */
  const picture = (g: LayoutInput) => asSeen({ ...g, atoms: g.atoms.map((a) => ({ ...a, el: `${a.el}${a.hs ?? 0}` })), bonds: g.bonds.map((b) => ({ ...b, order: 1 })) }, layout2D(g));

  it.each(Object.keys(COMPOUNDS))("%s: the same however its double bonds are written, in five orders of its atoms, on its metal and free", (name) => {
    const bound = COMPOUNDS[name];
    for (const [of, compound] of Object.entries({ bound, free: withoutItsMetal(bound) })) {
      const forms = everyForm(compound);
      expect(forms.length, of).toBeGreaterThan(1);
      const drawn = new Set(forms.flatMap((form) => [form, ...SHUFFLE_SEEDS.slice(0, 4).map((seed) => shuffled(form, seed))]).map(picture));
      expect(drawn.size, of).toBe(1);
    }
  }, measured(700));

  /** A porphyrin laid out: its atoms' places from the middle, and the group at each of its eight outer carbons, clockwise from the left one of the upper left pyrrole, by the group's own atoms from the ring on. */
  function stood(input: LayoutInput) {
    const mol = perceive({ ...input, bonds: input.bonds.filter((b) => ![b.a, b.b].some((a) => ["Fe", "Zn"].includes(input.atoms[a].el))) });
    const { x, y } = layout2D(input);
    const found = tetrapyrroleIn(mol, new Set(mol.pieces.reduce((p, q) => (q.length > p.length ? q : p))))!;
    const middle = nsMiddle(found.ns, (a) => ({ x: x[a], y: y[a] }));
    const at = (a: number) => ({ x: x[a] - middle.x, y: y[a] - middle.y });
    const outer = placesRound(mol, found).filter((p) => !found.ring.includes(p.atom));
    const clockwise = (a: number) => (((160 - deg(Math.atan2(at(a).y, at(a).x))) % 360) + 360) % 360;
    outer.sort((p, q) => clockwise(p.atom) - clockwise(q.atom));
    return { mol, at, groups: outer.map((p) => p.atoms) };
  }
  const formulas = (d: ReturnType<typeof stood>) => d.groups.map((g) => ["C", "O", "N", "S"].map((el) => (g.some((a) => d.mol.el[a] === el) ? `${el}${g.filter((a) => d.mol.el[a] === el).length}` : "")).join(""));

  it("haem b, on its iron and free: pyrroles A to D clockwise from the upper left, A's methyl at the left; its two acids turned out, each the other's mirror image, their C=O up", () => {
    const bound = COMPOUNDS["haem b"];
    for (const compound of [bound, withoutItsMetal(bound)]) {
      const d = stood(compound);
      expect(formulas(d)).toEqual(["C1", "C2", "C1", "C2", "C1", "C3O2", "C3O2", "C1"]);
      const places = (g: number[], side: 1 | -1) => g.map((a) => `${d.mol.el[a]}${d.mol.el[a] === "O" ? d.mol.hs[a] : ""} ${(side * d.at(a).x).toFixed(2)} ${d.at(a).y.toFixed(2)}`).sort();
      const right = ["C 1.96 -3.50", "C 2.89 -3.86", "C 3.05 -4.84", "O0 3.98 -5.20", "O1 2.27 -5.47"];
      expect(places(d.groups[5], 1)).toEqual(right);
      expect(places(d.groups[6], -1)).toEqual(right);
    }
  });

  it("stands with its acids at the bottom whatever heavier group it has: haem c's two cysteines, haem a's long chain and vinyl above, each acid the other's mirror image, on iron and free, every centre as given", () => {
    for (const [name, groups] of [
      ["haem c", ["C1", "C5O2N1S1", "C1", "C5O2N1S1", "C1", "C3O2", "C3O2", "C1"]],
      ["haem a", ["C1", "C17O1", "C1", "C2", "C1", "C3O2", "C3O2", "C1O1"]],
    ] as const)
      for (const compound of [COMPOUNDS[name], withoutItsMetal(COMPOUNDS[name])]) {
        const d = stood(compound);
        expect(formulas(d), name).toEqual(groups);
        const places = (g: number[], side: 1 | -1) => g.map((a) => `${d.mol.el[a]}${d.mol.el[a] === "O" ? d.mol.hs[a] : ""} ${(side * d.at(a).x).toFixed(2)} ${d.at(a).y.toFixed(2)}`).sort();
        const right = ["C 1.96 -3.50", "C 2.89 -3.86", "C 3.05 -4.84", "O0 3.98 -5.20", "O1 2.27 -5.47"];
        expect(places(d.groups[5], 1), name).toEqual(right);
        expect(places(d.groups[6], -1), name).toEqual(right);
        expect(misreadCentres(compound, layout2D(compound)), name).toEqual([]);
      }
    // (a salt's, an ester's and an amide's as an acid's; an acid that hangs on by an S is not the ring's own)
    for (const acid of ["CCC(=O)[O-]", "CCC(=O)OC", "CCC(=O)N"]) {
      const d = stood(fromSmiles(porphyrin(["C", "C(C)SCCCCCC(=O)O", "C", "C(C)SCCCCCC(=O)O", "C", acid, acid, "C"], "[Zn]")));
      expect(formulas(d).map((f) => f.includes("S")), acid).toEqual([false, true, false, true, false, false, false, false]);
      expect(d.groups[5].concat(d.groups[6]).every((a) => d.at(a).y < -3), acid).toBe(true);
    }
  }, measured(1_150));

  it("stands, its acids as low, with the more of its groups low, and of the ways as low with the lighter group first, clockwise from the left of the upper left pyrrole", () => {
    expect(formulas(stood(COMPOUNDS["coproporphyrin III"]))).toEqual(["C1", "C3O2", "C1", "C3O2", "C1", "C3O2", "C3O2", "C1"]);
    expect(formulas(stood(COMPOUNDS["coproporphyrin I"]))).toEqual(["C1", "C3O2", "C1", "C3O2", "C1", "C3O2", "C1", "C3O2"]);
    expect(formulas(stood(COMPOUNDS["uroporphyrin III"]))).toEqual(["C2O2", "C3O2", "C2O2", "C3O2", "C2O2", "C3O2", "C3O2", "C2O2"]);
    // (no acid: the two chains low, each on by an S or not)
    for (const chain of ["CCCC", "CSCC"]) {
      const d = stood(fromSmiles(porphyrin(["C", "", "C", "", chain, "C", "C", chain], "[Zn]")));
      expect(d.groups.filter((g) => g.length === 4).every((g) => g.every((a) => d.at(a).y < 0)), chain).toBe(true);
    }
    // (two groups of three carbons: an isopropyl first, on zinc and free)
    for (const metal of ["[Zn]", ""]) {
      const d = stood(fromSmiles(porphyrin(["CCC", "C(C)C", "CCC", "C(C)C", "CCC", "C(C)C", "CCC", "C(C)C"], metal)));
      expect(d.groups.map((g) => d.mol.hs[g[0]])).toEqual([1, 2, 1, 2, 1, 2, 1, 2]);
    }
    // (one group alone: at the bottom, by the left)
    expect(formulas(stood(fromSmiles(porphyrin(["", "", "", "CCCC", "", "", "", ""], "[Zn]"))))).toEqual(["", "", "", "", "", "", "C4", ""]);
  });

  /** Of each group with an acid, whether its C=O is above its OH. */
  const oxoUp = (d: ReturnType<typeof stood>) =>
    d.groups.flatMap((g) => {
      const [oxo, oh] = [0, 1].map((hs) => g.find((a) => d.mol.el[a] === "O" && d.mol.hs[a] === hs));
      return oxo == null || oh == null ? [] : [d.at(oxo).y > d.at(oh).y];
    });

  /** The H of an O's OH, were it one: half a bond beside it, away from its carbon. */
  const hBeside = (d: ReturnType<typeof stood>, o: number) => ({ x: d.at(o).x + 0.5 * Math.sign(d.at(o).x - d.at(d.mol.neighbours[o][0]).x), y: d.at(o).y });
  /** A group's atoms' places, and its OH's H's. */
  const inkOf = (d: ReturnType<typeof stood>, g: number[]) => g.flatMap((a) => (d.mol.el[a] === "O" && d.mol.hs[a] ? [d.at(a), hBeside(d, a)] : [d.at(a)]));

  it("holds up the C=O of every acid of a uroporphyrin, I and III, and of a heptacarboxylic porphyrin, on iron and free, no two groups nearer than 1.25, the H of an OH with them", () => {
    for (const name of ["uroporphyrin I", "uroporphyrin III", "heptacarboxylic porphyrin III"])
      for (const compound of [COMPOUNDS[name], withoutItsMetal(COMPOUNDS[name])]) {
        const d = stood(compound);
        const up = oxoUp(d);
        expect(up.length, name).toBe(name.startsWith("uro") ? 8 : 7);
        expect(up.every(Boolean), name).toBe(true);
        const ink = d.groups.map((g) => inkOf(d, g));
        const apart = ink.flatMap((g, i) => ink.slice(0, i).flatMap((other) => g.flatMap((p) => other.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))));
        expect(Math.min(...apart), name).toBeGreaterThan(1.25);
      }
  });

  it("sets an acid's C=O below only where its OH would lie within a bond of a neighbour: one of eight acetic acids, all round", () => {
    const d = stood(fromSmiles(porphyrin(Array(8).fill("CC(=O)O"), "[Fe]")));
    expect(oxoUp(d).filter((up) => !up)).toHaveLength(1);
    const g = d.groups[oxoUp(d).indexOf(false)];
    const oxo = g.find((a) => d.mol.el[a] === "O" && !d.mol.hs[a])!;
    // (its two O exchanged: the H of the OH then there)
    const h = hBeside(d, oxo);
    expect(Math.min(...d.groups.filter((other) => other !== g).flatMap((other) => inkOf(d, other)).map((p) => Math.hypot(p.x - h.x, p.y - h.y)))).toBeLessThan(1);
  }, measured(1_050));

  it("sets two groups alike either side of a link as each other's mirror image, all eight of an octaethylporphyrin", () => {
    const d = stood(fromSmiles(porphyrin(Array(8).fill("CC"), "[Zn]")));
    const ends = d.groups.map((g) => g.map(d.at).reduce((p, q) => (Math.hypot(p.x, p.y) > Math.hypot(q.x, q.y) ? p : q)));
    for (const [p, q, sx, sy] of [[1, 2, -1, 1], [3, 4, 1, -1], [5, 6, -1, 1], [7, 0, 1, -1]] as const) {
      expect(ends[p].x).toBeCloseTo(sx * ends[q].x, 3);
      expect(ends[p].y).toBeCloseTo(sy * ends[q].y, 3);
    }
    // (and no two on one pyrrole turned toward each other: 1.37 bonds apart)
    for (const [p, q] of [[0, 1], [2, 3], [4, 5], [6, 7]]) expect(Math.hypot(ends[p].x - ends[q].x, ends[p].y - ends[q].y)).toBeGreaterThan(2);
  });

  it("turns no two groups toward each other where they can lie apart: a haem's vinyls, a uroporphyrin I's acids", () => {
    // (a vinyl on the upper right pyrrole's lower carbon at (2.510, 1.803): out at 9 degrees and then at 69, away from the methyl beside it on the pyrrole across the link)
    const haem = stood(COMPOUNDS["haem b"]);
    expect(haem.groups[3].map((a) => [haem.at(a).x.toFixed(2), haem.at(a).y.toFixed(2)])).toEqual([["3.50", "1.96"], ["3.86", "2.89"]]);
    const uro = stood(COMPOUNDS["uroporphyrin I"]);
    const apart = uro.groups.flatMap((g, i) => uro.groups.slice(0, i).flatMap((h) => g.flatMap((a) => h.map((b) => Math.hypot(uro.at(a).x - uro.at(b).x, uro.at(a).y - uro.at(b).y)))));
    expect(Math.min(...apart)).toBeGreaterThan(1.25);
    // (room before how far apart all of them lie: with an acetyl and hydroxymethyls, no two atoms not bound to each other nearer than 1.5)
    const mixed = fromSmiles(porphyrin(["CO", "C(=O)C", "CO", "C", "CCO", "CCC(N)=O", "CCC(N)=O", "C(=O)C"], "[Zn]"));
    const { x, y } = layout2D(mixed);
    const bound = new Set(mixed.bonds.flatMap((b) => [`${b.a},${b.b}`, `${b.b},${b.a}`]));
    const between = mixed.atoms.flatMap((_, a) => mixed.atoms.slice(0, a).flatMap((__, b) => (bound.has(`${a},${b}`) ? [] : [Math.hypot(x[a] - x[b], y[a] - y[b])])));
    expect(Math.min(...between)).toBeGreaterThan(1.5);
  });

  it("leaves a long chain on it, and all that hangs from a corrole, as they were laid", () => {
    const turned = (input: LayoutInput) => {
      const mol = perceive(input);
      const { x, y } = layout2D(input);
      const found = tetrapyrroleIn(mol, new Set(input.atoms.keys()))!;
      const middle = nsMiddle(found.ns, (a) => ({ x: x[a], y: y[a] }));
      // (every group turned over in its bond first: one the rule is for is set back)
      const pos: Grown = new Map(input.atoms.map((_, a) => [a, { x: x[a], y: y[a] }]));
      const places = placesRound(mol, found).filter((p) => p.atoms.length > 1);
      for (const { atom, atoms, roots } of places) for (const a of atoms) pos.set(a, mirror({ x: x[a], y: y[a] }, pos.get(atom)!, { x: x[roots[0]], y: y[roots[0]] }));
      const before = new Map(pos);
      tetrapyrroleGroups(mol, [...input.atoms.keys()], found, pos, middle, 6);
      return places.map(({ atoms }) => atoms.some((a) => Math.hypot(pos.get(a)!.x - before.get(a)!.x, pos.get(a)!.y - before.get(a)!.y) > 0.01));
    };
    expect(turned(fromSmiles(porphyrin(["", "", "", "", "", "CCC(=O)O", "CCC(=O)O", ""])))).toEqual([true, true]);
    expect(turned(fromSmiles(porphyrin(["", "", "", "", "", "CCCCCCC", "CCCCCCC", ""])))).toEqual([false, false]);
    const corrole = "CCC1=C(CC)C2=CC3=C(CC)C(CC)=C(N3)C3=C(CC)C(CC)=C(N3)C=C3C(CC)=C(CC)C(=N3)C=C1N2";
    expect(turned(fromSmiles(corrole)).some((t) => t)).toBe(false);
  });

  it("an iron's OH stands straight up inside the square, wherever the ring's double bonds are written", () => {
    for (const form of everyForm(fromSmiles(porphyrin(GROUPS["haem b"], "[Fe]", "O*")))) {
      const { x, y } = layout2D(form);
      const fe = form.atoms.findIndex((a) => a.el === "Fe");
      const oh = form.bonds.flatMap((b) => (b.a === fe ? [b.b] : b.b === fe ? [b.a] : [])).find((a) => form.atoms[a].el === "O")!;
      expect(x[oh] - x[fe]).toBeCloseTo(0, 3);
      expect(y[oh] - y[fe]).toBeCloseTo(1.4, 3);
    }
  });
});
