import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { measured } from "../../testing/timeouts";
import { forgetLaidOut, layout2D, type Layout2D } from "./engine";
import { perceive, type Molecule } from "./perceive";
import { drawnByClass, outlinesByClass, ringClass } from "./ringClasses";
import { fromSmiles } from "./testdata/fromSmiles";

// A macrocycle read by its class, and a cyclic peptide's ring drawn from its class's outlines (ringClasses.ts, outline.ts): what the
// drawings of the benchmark's cyclic peptides hold. Atoms by their index in the SMILES; the page's y runs up.

type Point = { x: number; y: number };
type Drawn = { mol: Molecule; out: Layout2D; at: (a: number) => Point; bond: number };

const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;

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
    // (romidepsin's and alpha-amanitin's large rings share a path: each keeps the shapes it has, and the steps every ring has)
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

  it("draws enniatin B three-fold, every C=O on its ring pointing in", { timeout: measured(1_000) }, () => {
    const d = drawn("Enniatin B");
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
