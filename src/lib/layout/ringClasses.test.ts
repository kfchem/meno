import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { measured } from "../../testing/timeouts";
import { forgetLaidOut, layout2D, type Layout2D } from "./engine";
import { perceive, type Molecule } from "./perceive";
import { notAsGiven } from "./readBack";
import { bareOutline, crownByClass, drawnByClass, outlinesByClass, ringClass } from "./ringClasses";
import { fromSmiles } from "./testdata/fromSmiles";

// A macrocycle read by its class, and a cyclic peptide's ring drawn from its class's outlines (ringClasses.ts, outline.ts): what the
// drawings of the benchmark's cyclic peptides hold. Atoms by their index in the SMILES; the page's y runs up.

type Point = { x: number; y: number };
type Drawn = { mol: Molecule; out: Layout2D; at: (a: number) => Point; bond: number };

/** Cyclic peptides beside the benchmark's, whose C=O point out of the ring as far as its shape allows. */
const RELATIVES: Record<string, string> = {
  "Destruxin A": "CC[C@H](C)[C@@H]1NC(=O)[C@H]2CCCN2C(=O)[C@H](CC=C)OC(=O)CCNC(=O)[C@H](C)N(C)C(=O)[C@H](C(C)C)N(C)C1=O",
  "Destruxin B": "CC[C@H](C)[C@@H]1NC(=O)[C@H]2CCCN2C(=O)[C@H](CC(C)C)OC(=O)CCNC(=O)[C@H](C)N(C)C(=O)[C@H](C(C)C)N(C)C1=O",
  "Destruxin E": "CC[C@H](C)[C@@H]1NC(=O)[C@H]2CCCN2C(=O)[C@H](C[C@@H]2CO2)OC(=O)CCNC(=O)[C@H](C)N(C)C(=O)[C@H](C(C)C)N(C)C1=O",
  "Virginiamycin S1": "CC[C@@H]1C(=O)N2CCC[C@H]2C(=O)N(C)[C@@H](Cc2ccccc2)C(=O)N2CCC(=O)C[C@H]2C(=O)N[C@@H](c2ccccc2)C(=O)O[C@H](C)[C@H](NC(=O)c2ncccc2O)C(=O)N1",
  Isariin: "CCCCCCCCC[C@@H]1CC(=O)NCC(=O)N[C@@H](C(C)C)C(=O)N[C@H](CC(C)C)C(=O)N[C@@H](C)C(=O)N[C@@H](C(C)C)C(=O)O1",
  Cilengitide: "CC(C)[C@H]1N(C)C(=O)[C@@H](Cc2ccccc2)NC(=O)[C@H](CC(=O)O)NC(=O)CNC(=O)[C@H](CCCNC(=N)N)NC1=O",
  "Segetalin A": "CC(C)[C@@H]1NC(=O)CNC(=O)[C@H](C)NC(=O)[C@H](Cc2c[nH]c3ccccc23)NC(=O)[C@H](C(C)C)NC(=O)[C@@H]2CCCN2C1=O",
  // (enniatin B with one of its six centres the other way: the same bonds, no longer the same all round by its centres)
  "Enniatin B, one centre turned": "CC(C)[C@@H]1OC(=O)[C@H](C(C)C)N(C)C(=O)[C@@H](C(C)C)OC(=O)[C@H](C(C)C)N(C)C(=O)[C@@H](C(C)C)OC(=O)[C@H](C(C)C)N(C)C1=O",
};

const smilesOf = (name: string) => RELATIVES[name] ?? [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;

const drawings = new Map<string, Drawn>();

/** A benchmark molecule as the engine draws it, with its perceived molecule and its bond length; each drawn once. */
function drawn(name: string): Drawn {
  const known = drawings.get(name);
  if (known) return known;
  forgetLaidOut();
  const input = fromSmiles(smilesOf(name));
  const out = layout2D(input);
  const mol = perceive(input);
  const at = (a: number) => ({ x: out.x[a], y: out.y[a] });
  const lengths = mol.bonds
    .filter((b) => mol.el[b.a] !== "H" && mol.el[b.b] !== "H")
    .map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b]))
    .sort((p, q) => p - q);
  const d = { mol, out, at, bond: lengths[Math.floor(lengths.length / 2)] };
  drawings.set(name, d);
  return d;
}

/** The rings of nine or more read as a cyclic peptide's. */
const peptideRings = (mol: Molecule) => mol.rings.filter((r) => r.length >= 9 && ringClass(mol, r) === "peptide");

/** Whether a point lies inside a polygon. */
function inside(p: Point, poly: readonly Point[]): boolean {
  let within = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  }
  return within;
}

/** The angle at `a` between its bonds to `p` and `q`, in degrees, 0 to 180. */
function angleAt(d: Drawn, a: number, p: number, q: number): number {
  const [u, v] = [p, q].map((b) => Math.atan2(d.out.y[b] - d.out.y[a], d.out.x[b] - d.out.x[a]));
  const t = Math.abs(u - v) % (2 * Math.PI);
  return (Math.min(t, 2 * Math.PI - t) * 180) / Math.PI;
}

/** How far, in degrees, ring atom `a`'s bond to `b` lies off the bisector of its two bonds along `ring`, on the side away from them. */
function offBisector(d: Drawn, ring: readonly number[], a: number, b: number): number {
  const k = ring.indexOf(a);
  const [u, v] = [ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length]].map((c) => {
    const [dx, dy] = [d.out.x[c] - d.out.x[a], d.out.y[c] - d.out.y[a]];
    return { x: dx / Math.hypot(dx, dy), y: dy / Math.hypot(dx, dy) };
  });
  const out = Math.atan2(-(u.y + v.y), -(u.x + v.x));
  const t = Math.abs(out - Math.atan2(d.out.y[b] - d.out.y[a], d.out.x[b] - d.out.x[a])) % (2 * Math.PI);
  return (Math.min(t, 2 * Math.PI - t) * 180) / Math.PI;
}

/** A ring atom's C=O: the O double-bonded to it off the ring, if any. */
function carbonylO(mol: Molecule, ring: readonly number[], a: number): number | undefined {
  return mol.neighbours[a].find((o) => !ring.includes(o) && mol.el[o] === "O" && mol.bonds[mol.bondIndex.get(a < o ? `${a},${o}` : `${o},${a}`)!].order === 2);
}

/** The atoms on `b`'s side of the bond `a`-`b`, `b` first, short of the atoms `stop`. */
function sideOf(mol: Molecule, a: number, b: number, stop: ReadonlySet<number>): number[] {
  const seen = new Set([a, b, ...stop]);
  const atoms = [b];
  for (let i = 0; i < atoms.length; i++) {
    for (const v of mol.neighbours[atoms[i]]) {
      if (seen.has(v) || mol.el[v] === "H") continue;
      seen.add(v);
      atoms.push(v);
    }
  }
  return atoms;
}

/** Whether a ring is an aromatic five or six: two of its bonds or more not single (a phenyl, an imidazole, an indole's). */
function aromatic(mol: Molecule, ring: readonly number[]): boolean {
  if (ring.length !== 5 && ring.length !== 6) return false;
  const order = (a: number, b: number) => mol.bonds[mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`)!].order;
  return ring.filter((a, k) => order(a, ring[(k + 1) % ring.length]) !== 1).length >= 2;
}

/** The nearest a point comes to a segment. */
function toSegment(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** What stands inside a cyclic peptide's one large ring as drawn: its C=O's O, and the first atoms of the groups on it, rings fused on a side apart. */
function pointingIn(d: Drawn): { ring: number[]; poly: Point[]; carbonyls: number[]; groups: number[] } {
  const [ring] = peptideRings(d.mol);
  const poly = ring.map(d.at);
  const fused = new Set(d.mol.rings.filter((r) => r !== ring && r.filter((a) => ring.includes(a)).length >= 2).flat());
  const os = new Set(ring.map((a) => carbonylO(d.mol, ring, a)));
  const within = ring.flatMap((a) => d.mol.neighbours[a].filter((b) => !ring.includes(b) && d.mol.el[b] !== "H" && inside(d.at(b), poly)));
  return { ring, poly, carbonyls: within.filter((b) => os.has(b)), groups: within.filter((b) => !os.has(b) && !fused.has(b)) };
}

/** How many of a ring's bonds lie more than a degree off the 30-degree grid the page's bonds are drawn on. */
function offGrid(poly: readonly Point[]): number {
  return poly.filter((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const turn = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI / 30;
    return Math.abs(turn - Math.round(turn)) * 30 > 1;
  }).length;
}

/** Which way each ring atom's corner points as drawn, `o` out and `i` in, in ring order. */
function corners(poly: readonly Point[]): string {
  const n = poly.length;
  const turns = poly.map((p, i) => {
    const [a, b] = [poly[(i + n - 1) % n], poly[(i + 1) % n]];
    return Math.sign((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x));
  });
  const round = Math.sign(turns.reduce((s, t) => s + t, 0));
  return turns.map((t) => (t === round ? "o" : "i")).join("");
}

describe("a macrocycle's class", () => {
  const big = (smiles: string) => {
    const mol = perceive(fromSmiles(smiles));
    return { mol, ring: mol.rings.find((r) => r.length >= 9)! };
  };

  it("reads a cyclic peptide or depsipeptide, a crown, a macrolide, or none of those", () => {
    for (const name of ["Gramicidin S", "Valinomycin", "Enniatin B"]) {
      const { mol, ring } = big(smilesOf(name));
      expect(ringClass(mol, ring), name).toBe("peptide");
    }
    const crown = big("C1COCCOCCOCCOCCOCCO1");
    expect(ringClass(crown.mol, crown.ring)).toBe("crown");
    const erythromycin = big(smilesOf("Erythromycin"));
    expect(ringClass(erythromycin.mol, erythromycin.ring)).toBe("macrolide");
    const cyclododecane = big("C1CCCCCCCCCCC1");
    expect(ringClass(cyclododecane.mol, cyclododecane.ring)).toBe("other");
  });

  it("offers a cyclic peptide's ring three outlines at most, and none for one sharing three atoms or more with another large ring", () => {
    const gramicidin = big(smilesOf("Gramicidin S"));
    const offered = outlinesByClass(gramicidin.mol, gramicidin.ring, gramicidin.mol.rings, [])!;
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.length).toBeLessThanOrEqual(3);
    offered.forEach((o) => expect(o).toHaveLength(gramicidin.ring.length));
    expect(drawnByClass(gramicidin.mol, gramicidin.ring)).toBe(true);
    // (romidepsin's and alpha-amanitin's large rings share a path: neither is drawn by its class alone - the two are one ring and a
    // bridge, ringAcross.test.ts)
    for (const name of ["Romidepsin", "alpha-Amanitin"]) {
      const mol = perceive(fromSmiles(smilesOf(name)));
      const shared = mol.rings.filter((r) => r.length >= 9 && mol.rings.some((q) => q !== r && q.length >= 9 && q.filter((a) => r.includes(a)).length >= 3));
      expect(shared.length, name).toBeGreaterThan(0);
      shared.forEach((r) => expect(outlinesByClass(mol, r, mol.rings, []), name).toBeNull());
      shared.forEach((r) => expect(drawnByClass(mol, r), name).toBe(false));
    }
  });
});

describe("a cyclic peptide drawn by its class", () => {
  // (measured: about 10 s for the eight drawings, the first time)
  it(
    "stands every side chain outside its ring",
    { timeout: measured(10_000) },
    () => {
      for (const name of ["Gramicidin S", "Tyrocidine A", "Valinomycin", "Enniatin B", "Ciclosporin", "Bacitracin A", "Microcystin-LR", "Daptomycin"]) {
        const d = drawn(name);
        for (const ring of peptideRings(d.mol)) {
          const poly = ring.map(d.at);
          // (each root of a side chain off the ring and off any ring fused on it: proline's is its pyrrolidine)
          const fused = new Set(d.mol.rings.filter((r) => r !== ring && r.filter((a) => ring.includes(a)).length >= 2).flat());
          for (const r of d.mol.residues.values()) {
            if (!ring.includes(r.alpha)) continue;
            for (const root of r.side.filter((s) => d.mol.el[s] !== "H" && !ring.includes(s) && !fused.has(s))) {
              expect(inside(d.at(root), poly), `${name}: side chain ${root} of ${r.alpha}`).toBe(false);
            }
          }
        }
      }
    },
  );

  // (the same all round by its bonds: drawn alike at each repeat, whichever way each centre is)
  it.each(["Enniatin B", "Beauvericin", "Enniatin B, one centre turned"])("draws %s three-fold, every C=O on its ring pointing in", { timeout: measured(1_000) }, (name) => {
    const d = drawn(name);
    const [ring] = peptideRings(d.mol);
    expect(ring).toHaveLength(18);
    const pts = ring.map(d.at);
    const c = { x: pts.reduce((t, p) => t + p.x, 0) / 18, y: pts.reduce((t, p) => t + p.y, 0) / 18 };
    const turn = (2 * Math.PI) / 3;
    pts.forEach((p, i) => {
      const r = { x: c.x + (p.x - c.x) * Math.cos(turn) - (p.y - c.y) * Math.sin(turn), y: c.y + (p.x - c.x) * Math.sin(turn) + (p.y - c.y) * Math.cos(turn) };
      const onto = Math.min(...[6, 12].map((s) => Math.hypot(r.x - pts[(i + s) % 18].x, r.y - pts[(i + s) % 18].y)));
      expect(onto / d.bond, `atom ${ring[i]}`).toBeLessThan(0.01);
    });
    const os = ring.map((a) => carbonylO(d.mol, ring, a)).filter((o) => o != null);
    expect(os).toHaveLength(6);
    os.forEach((o) => expect(inside(d.at(o), pts), `O ${o}`).toBe(true));
  });

  it("turns three of the six C=O at most into the destruxins' ring, none written over another, no group in, its bonds all one and all but two on the grid", { timeout: measured(4_000) }, () => {
    for (const name of ["Destruxin A", "Destruxin B", "Destruxin E"]) {
      const d = drawn(name);
      const { ring, poly, carbonyls, groups } = pointingIn(d);
      expect(ring, name).toHaveLength(19);
      expect(ring.filter((a) => carbonylO(d.mol, ring, a) != null), name).toHaveLength(6);
      expect(carbonyls.length, name).toBeLessThanOrEqual(3);
      expect(groups, name).toEqual([]);
      carbonyls.forEach((o, i) => carbonyls.slice(i + 1).forEach((q) => expect(Math.hypot(d.at(o).x - d.at(q).x, d.at(o).y - d.at(q).y) / d.bond, `${name}: O ${o}, O ${q}`).toBeGreaterThan(0.95)));
      poly.forEach((p, i) => expect(Math.hypot(p.x - poly[(i + 1) % 19].x, p.y - poly[(i + 1) % 19].y) / d.bond, `${name}: bond ${i}`).toBeCloseTo(1, 3));
      expect(offGrid(poly), name).toBeLessThanOrEqual(2);
    }
  });

  it("turns no N-methyl into virginiamycin S1's ring, no C=O into isariin's, and three of the six at most into segetalin A's", { timeout: measured(5_000) }, () => {
    expect(pointingIn(drawn("Virginiamycin S1")).groups).toEqual([]);
    const isariin = pointingIn(drawn("Isariin"));
    expect(isariin.carbonyls).toEqual([]);
    expect(isariin.groups).toEqual([]);
    const segetalin = pointingIn(drawn("Segetalin A"));
    expect(segetalin.carbonyls.length).toBeLessThanOrEqual(3);
    expect(segetalin.groups).toEqual([]);
  });

  it("writes no O over an N-H across cilengitide's small ring: one C=O in, though its N-methyl is in with it", { timeout: measured(1_500) }, () => {
    const d = drawn("Cilengitide");
    const { ring, carbonyls, groups } = pointingIn(d);
    expect(ring).toHaveLength(15);
    expect(carbonyls).toHaveLength(1);
    expect(groups).toHaveLength(1);
    const across = ring.filter((a) => !d.mol.neighbours[a].includes(carbonyls[0]));
    across.forEach((a) => expect(Math.hypot(d.at(a).x - d.at(carbonyls[0]).x, d.at(a).y - d.at(carbonyls[0]).y) / d.bond, `atom ${a}`).toBeGreaterThan(1.1));
  });

  it("keeps the shape of a ring its main chain leaves as a tail: oxytocin's, polymyxin B1's, teixobactin's and actinomycin D's two", { timeout: measured(5_000) }, () => {
    const shapes: Record<string, string[]> = {
      Oxytocin: ["oiooiooiooioioooioio"],
      "Polymyxin B1": ["oiioooiooiioioooiooioio"],
      Teixobactin: ["ooioooiooiooi"],
      "Actinomycin D": ["oooioioooiooiooi", "ooiooiooioooioio"],
    };
    for (const [name, shape] of Object.entries(shapes)) {
      const d = drawn(name);
      expect(peptideRings(d.mol).map((r) => corners(r.map(d.at))), name).toEqual(shape);
    }
  });

  it("sets every ring C=O of oxytocin, bacitracin A and actinomycin D on its carbon's bisector", { timeout: measured(3_000) }, () => {
    for (const name of ["Oxytocin", "Bacitracin A", "Actinomycin D"]) {
      const d = drawn(name);
      for (const ring of peptideRings(d.mol)) {
        for (const a of ring) {
          const o = carbonylO(d.mol, ring, a);
          if (o != null) expect(offBisector(d, ring, a, o), `${name}: C=O ${a}`).toBeLessThanOrEqual(5);
        }
      }
    }
  });

  it("lays each aromatic side chain square on its CH2: on its ring's bisector, 120 degrees at the CH2", { timeout: measured(5_000) }, () => {
    for (const name of ["Gramicidin S", "Tyrocidine A", "Bacitracin A", "Oxytocin", "Polymyxin B1"]) {
      const d = drawn(name);
      let seen = 0;
      for (const ring of peptideRings(d.mol)) {
        for (const r of d.mol.residues.values()) {
          if (!ring.includes(r.alpha)) continue;
          for (const ch2 of r.side.filter((s) => d.mol.el[s] === "C" && !d.mol.ringsOf[s].length)) {
            const heavy = d.mol.neighbours[ch2].filter((v) => d.mol.el[v] !== "H");
            const ipso = heavy.find((v) => v !== r.alpha && d.mol.ringsOf[v].some((q) => aromatic(d.mol, d.mol.rings[q])));
            if (heavy.length !== 2 || ipso == null) continue;
            const aryl = d.mol.rings.find((q) => q.includes(ipso) && aromatic(d.mol, q))!;
            expect(offBisector(d, aryl, ipso, ch2), `${name}: ${ch2}-${ipso}`).toBeLessThan(0.5);
            expect(angleAt(d, ch2, r.alpha, ipso), `${name}: at ${ch2}`).toBeCloseTo(120, 3);
            seen++;
          }
        }
      }
      expect(seen, name).toBeGreaterThan(0);
    }
  });

  it("keeps each proline's ring whole: a pentagon's area", { timeout: measured(3_000) }, () => {
    const pentagon = 1.720477400588967;
    for (const name of ["Gramicidin S", "Tyrocidine A", "Actinomycin D"]) {
      const d = drawn(name);
      const fused = d.mol.rings.filter((r) => r.length === 5 && peptideRings(d.mol).some((m) => r.filter((a) => m.includes(a)).length === 2));
      expect(fused.length, name).toBeGreaterThan(0);
      for (const r of fused) {
        const pts = r.map(d.at);
        const area = Math.abs(pts.reduce((t, p, i) => t + p.x * pts[(i + 1) % 5].y - pts[(i + 1) % 5].x * p.y, 0)) / 2;
        expect(area / d.bond ** 2 / pentagon, `${name}: ring at ${r[0]}`).toBeCloseTo(1, 2);
      }
    }
  });

  it("closes an odd ring bending at four atoms, or at five each within 108 to 135 where four close it only pressed, the rest at 120", { timeout: measured(10_000) }, () => {
    // (microcystin-LR's four bends close only with one pressed to 100 degrees: a fifth eases them; teixobactin's are as pressed, but
    // its five would turn two C=O into the ring, so it keeps four)
    const five = ["Microcystin-LR"];
    for (const name of ["Ciclosporin", "Bacitracin A", "Polymyxin B1", "Teixobactin", "Microcystin-LR", "Daptomycin"]) {
      const d = drawn(name);
      const odd = peptideRings(d.mol).filter((r) => r.length % 2);
      expect(odd.length, name).toBeGreaterThan(0);
      for (const ring of odd) {
        const angles = ring.map((a, k) => angleAt(d, a, ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length]));
        const bent = angles.filter((a) => Math.abs(a - 120) > 1);
        if (!five.includes(name)) expect(bent.length, `${name}: ${bent.join(",")}`).toBeLessThanOrEqual(4);
        else {
          expect(bent.length, `${name}: ${bent.join(",")}`).toBe(5);
          bent.forEach((a) => expect(a >= 107.5 && a <= 135.5, `${name}: ${a}`).toBe(true));
        }
      }
    }
  });

  it("opens no branch point of its peptide cards to more than 150 degrees between two of its bonds", { timeout: measured(10_000) }, () => {
    // (an atom of single bonds only and three heavy neighbours: two side chains that meet are turned 30 degrees apart, to 150 at most)
    for (const name of ["Gramicidin S", "Tyrocidine A", "Valinomycin", "Enniatin B", "Oxytocin", "Teixobactin", "Daptomycin", "Microcystin-LR"]) {
      const d = drawn(name);
      for (let a = 0; a < d.mol.n; a++) {
        const heavy = d.mol.neighbours[a].filter((v) => d.mol.el[v] !== "H");
        if (heavy.length !== 3 || d.mol.neighbours[a].some((v) => d.mol.bonds[d.mol.bondIndex.get(a < v ? `${a},${v}` : `${v},${a}`)!].order !== 1)) continue;
        heavy.forEach((p, i) => heavy.slice(i + 1).forEach((q) => expect(angleAt(d, a, p, q), `${name}: at ${a}`).toBeLessThanOrEqual(150 + 1e-6)));
      }
    }
  });

  it("keeps tyrocidine A's tyrosine clear of its glutamine's H2N: no atom or bond of the Tyr side chain within 1.5 bonds", { timeout: measured(1_000) }, () => {
    const d = drawn("Tyrocidine A");
    const ring = new Set(peptideRings(d.mol)[0]);
    const sides = [...d.mol.residues.values()].map((r) => ({ r, atoms: r.side.filter((s) => d.mol.el[s] !== "H").flatMap((s) => sideOf(d.mol, r.alpha, s, ring)) }));
    // (the tyrosine: a side chain with a six-membered ring and an O; the glutamine: CH2, CH2, C, O and its amide's N, bonded to that C alone)
    const tyr = sides.find((s) => s.atoms.some((a) => d.mol.ringsOf[a].some((q) => d.mol.rings[q].length === 6)) && s.atoms.some((a) => d.mol.el[a] === "O"))!;
    const gln = sides.find((s) => s.atoms.length === 5 && s.atoms.filter((a) => d.mol.el[a] === "C").length === 3 && s.atoms.some((a) => d.mol.el[a] === "N"))!;
    expect(tyr).toBeDefined();
    expect(gln).toBeDefined();
    const nh2 = gln.atoms.find((a) => d.mol.el[a] === "N")!;
    const p = d.at(nh2);
    for (const a of tyr.atoms) expect(Math.hypot(p.x - d.at(a).x, p.y - d.at(a).y) / d.bond, `atom ${a}`).toBeGreaterThan(1.5);
    const tyrAtoms = new Set([tyr.r.alpha, ...tyr.atoms]);
    for (const b of d.mol.bonds) {
      if (!tyrAtoms.has(b.a) || !tyrAtoms.has(b.b) || d.mol.el[b.a] === "H" || d.mol.el[b.b] === "H") continue;
      expect(toSegment(p, d.at(b.a), d.at(b.b)) / d.bond, `bond ${b.a}-${b.b}`).toBeGreaterThan(1.5);
    }
  });
});

describe("a crown and a bare ring drawn by their class", () => {
  /** A SMILES as the engine draws it, with its perceived molecule, its largest ring and its bond length. */
  const drawnSmiles = (smiles: string) => {
    forgetLaidOut();
    const input = fromSmiles(smiles);
    const out = layout2D(input);
    const mol = perceive(input);
    const ring = mol.rings.filter((r) => r.length >= 9).sort((p, q) => q.length - p.length)[0];
    const at = (a: number) => ({ x: out.x[a], y: out.y[a] });
    const bond = Math.hypot(out.x[ring[1]] - out.x[ring[0]], out.y[ring[1]] - out.y[ring[0]]);
    return { input, out, mol, ring, pts: ring.map(at), at, bond };
  };
  /** Whether each atom of a ring is a corner pointing out (else in), as the ring lies. */
  const convexOf = (pts: readonly Point[]) => {
    const n = pts.length;
    const area = pts.reduce((t, p, i) => t + p.x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * p.y, 0);
    return pts.map((p, i) => {
      const [a, b] = [pts[(i + n - 1) % n], pts[(i + 1) % n]];
      return Math.sign((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) === Math.sign(area);
    });
  };
  /** Whether a cyclic sequence is some turn of another. */
  const sameRound = (a: readonly boolean[], b: readonly boolean[]) => a.length === b.length && a.some((_, s) => a.every((_, i) => a[(i + s) % a.length] === b[i]));
  /** The least root-mean-square distance, in bonds, from points to their images (`image`) after the best turn, with or without a mirror. */
  const offSymmetry = (pts: readonly Point[], image: (i: number) => number, bond: number) => {
    const c = { x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length };
    const ps = pts.map((p) => ({ x: p.x - c.x, y: p.y - c.y }));
    return Math.min(
      ...[1, -1].map((m) => {
        const from = ps.map((p) => ({ x: m * p.x, y: p.y }));
        const to = ps.map((_, i) => ps[image(i)]);
        const t = Math.atan2(
          from.reduce((s, p, i) => s + p.x * to[i].y - p.y * to[i].x, 0),
          from.reduce((s, p, i) => s + p.x * to[i].x + p.y * to[i].y, 0),
        );
        const sq = from.reduce((s, p, i) => s + (p.x * Math.cos(t) - p.y * Math.sin(t) - to[i].x) ** 2 + (p.x * Math.sin(t) + p.y * Math.cos(t) - to[i].y) ** 2, 0);
        return Math.sqrt(sq / pts.length) / bond;
      }),
    );
  };

  const CROWNS: [string, string][] = [
    ["12-crown-4", "C1COCCOCCOCCO1"],
    ["15-crown-5", "C1COCCOCCOCCOCCO1"],
    ["18-crown-6", "C1COCCOCCOCCOCCOCCO1"],
    ["21-crown-7", "C1COCCOCCOCCOCCOCCOCCO1"],
    ["24-crown-8", "C1COCCOCCOCCOCCOCCOCCOCCO1"],
    ["benzo-15-crown-5", "c1ccc2c(c1)OCCOCCOCCOCCO2"],
    ["dibenzo-18-crown-6", "C1COCCOc2ccccc2OCCOCCOc2ccccc2O1"],
    ["1-aza-18-crown-6", "C1CNCCOCCOCCOCCOCCO1"],
    ["1,10-diaza-18-crown-6", "C1COCCNCCOCCOCCNCCO1"],
  ];

  it(
    "draws each crown the same about every symmetry of its ring, to 0.05 bond, every O and N pointing in",
    { timeout: measured(3_000) },
    () => {
      for (const [name, smiles] of CROWNS) {
        const d = drawnSmiles(smiles);
        const n = d.ring.length;
        expect(notAsGiven(d.input, d.out), name).toEqual([]);
        const convex = convexOf(d.pts);
        d.ring.forEach((a, i) => d.mol.el[a] !== "C" && expect(convex[i], `${name}: ${d.mol.el[a]} ${a}`).toBe(false));
        // (every turn and mirror of the ring that keeps each atom's element, and whether it is on another ring)
        const label = (i: number) => `${d.mol.el[d.ring[i]]}${d.mol.ringsOf[d.ring[i]].length}`;
        let symmetries = 0;
        for (const way of [1, -1])
          for (let s = 0; s < n; s++) {
            const image = (i: number) => (((s + way * i) % n) + n) % n;
            if ((way === 1 && s === 0) || !d.ring.every((_, i) => label(i) === label(image(i)))) continue;
            symmetries++;
            expect(offSymmetry(d.pts, image, d.bond), `${name}: ${way === 1 ? "turned" : "mirrored"} by ${s}`).toBeLessThan(0.05);
          }
        expect(symmetries, name).toBeGreaterThan(0);
      }
    },
  );

  it("offers a crown one outline, stood on a mirror line: a fused benzene at the left, an aza crown's N at the bottom, else an O at the top", { timeout: measured(2_000) }, () => {
    const crown = perceive(fromSmiles("C1COCCOCCOCCOCCOCCO1"));
    expect(outlinesByClass(crown, crown.rings[0], crown.rings, [])).toHaveLength(1);
    const centre = (ps: readonly Point[]) => ({ x: ps.reduce((t, p) => t + p.x, 0) / ps.length, y: ps.reduce((t, p) => t + p.y, 0) / ps.length });
    const direction = (d: ReturnType<typeof drawnSmiles>, p: Point) => {
      const c = centre(d.pts);
      return (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI;
    };
    const benzo = drawnSmiles(CROWNS[5][1]);
    const benzene = benzo.mol.rings.find((r) => r.length === 6)!;
    expect(Math.abs(Math.abs(direction(benzo, centre(benzene.map(benzo.at)))) - 180)).toBeLessThan(1);
    const aza = drawnSmiles(CROWNS[7][1]);
    const n = aza.ring.find((a) => aza.mol.el[a] === "N")!;
    expect(Math.abs(direction(aza, aza.at(n)) + 90)).toBeLessThan(1);
    const plain = drawnSmiles(CROWNS[2][1]);
    expect(Math.min(...plain.ring.filter((a) => plain.mol.el[a] === "O").map((o) => Math.abs(direction(plain, plain.at(o)) - 90)))).toBeLessThan(1);
  });

  it("draws none of a cryptand's rings as a crown alone, and no crown whose double bonds no outline keeps", () => {
    // (the cryptand's rings share a path: it is drawn as one ring and a bridge, ringAcross.test.ts)
    const cryptand = perceive(fromSmiles("C1COCCOCCN2CCOCCOCCN1CCOCCOCC2"));
    for (const ring of cryptand.rings) {
      expect(crownByClass(cryptand, ring)).toBe(false);
      expect(outlinesByClass(cryptand, ring, cryptand.rings, [])).toBeNull();
    }
    // (a fourteen read as a crown, its two C=C each cis along the ring: every outline of fourteen on the lattice turns one trans)
    const twoCis = perceive(fromSmiles("C/C1=C/CN[C@H](CO)CCOC/C=C\\COC1"));
    const ring = twoCis.rings.find((r) => r.length === 14)!;
    expect(crownByClass(twoCis, ring)).toBe(true);
    expect(
      outlinesByClass(twoCis, ring, twoCis.rings, [
        { i: 0, cis: true },
        { i: 9, cis: true },
      ]),
    ).toBeNull();
  });

  it("draws cyclododecane in three lobes and cyclotetradecane as the preferred cross, upright, one atom alone at the top", { timeout: measured(1_000) }, () => {
    for (const [smiles, unit, tall] of [
      ["C1CCCCCCCCCCC1", [true, true, true, false], 0.95],
      ["C1CCCCCCCCCCCCC1", [true, true, false, true, true, false, true], 1.4],
    ] as const) {
      const d = drawnSmiles(smiles);
      const n = d.ring.length;
      expect(sameRound(convexOf(d.pts), Array.from({ length: n }, (_, i) => unit[i % unit.length])), smiles).toBe(true);
      const ys = d.pts.map((p) => p.y);
      const xs = d.pts.map((p) => p.x);
      const top = Math.max(...ys);
      expect(ys.filter((y) => y > top - 0.1 * d.bond), smiles).toHaveLength(1);
      expect((top - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs)), smiles).toBeGreaterThan(tall);
    }
    // (a ring of twelve carrying anything but H, and a bare ring of another size, keep the shapes they have)
    expect(bareOutline(16)).toBeNull();
    for (const smiles of ["CC1CCCCCCCCCCC1", "C1CCCCCCCCCCCCCCC1", "C1=CCCCCCCCCCC1"]) {
      const mol = perceive(fromSmiles(smiles));
      const ring = mol.rings.find((r) => r.length >= 9)!;
      expect(outlinesByClass(mol, ring, mol.rings, []), smiles).toBeNull();
    }
  });
});
