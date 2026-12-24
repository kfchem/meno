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

describe("a cyclic peptide's odd ring", () => {
  /** A made-up cyclic peptide's large ring, each outline offered for it with what points in: its pairs side by side, its C=O, its side chains. */
  const offered = (smiles: string) => {
    const mol = perceive(fromSmiles(smiles));
    const ring = mol.rings.find((r) => r.length >= 9)!;
    const n = ring.length;
    const off = (a: number) => mol.neighbours[a].filter((b) => !ring.includes(b) && mol.el[b] !== "H");
    return outlinesByClass(mol, ring, mol.rings, [])!.map((pts) => {
      const at = (i: number) => pts[(i + n) % n];
      const area = pts.reduce((s, p, i) => s + p.x * at(i + 1).y - at(i + 1).x * p.y, 0);
      const out = pts.map((p, i) => Math.sign((p.x - at(i - 1).x) * (at(i + 1).y - p.y) - (p.y - at(i - 1).y) * (at(i + 1).x - p.x)) === Math.sign(area));
      const inward = ring.filter((_, i) => !out[i]);
      return {
        n,
        pairs: out.filter((c, i) => !c && !out[(i + 1) % n]).length,
        carbonyls: inward.filter((a) => off(a).some((b) => mol.el[b] === "O")).length,
        groups: inward.filter((a) => off(a).some((b) => mol.el[b] === "C")).length,
      };
    });
  };
  const ala = "N[C@@H](C)C(=O)";
  /** Residues joined head to tail into a ring, the first one's N closing on the last one's C=O. */
  const cyclo = (...residues: string[]) => residues.join("").replace(/^([NO])/, "$11").replace(/C\(=O\)$/, "C1=O");

  it("has no two corners side by side pointing in and no side chain in, a tail on it or none", { timeout: measured(8_000) }, () => {
    const rings: [string, number][] = [
      [cyclo(ala, ala, ala, ala, ala), 15],
      [cyclo(ala, ala, "NCCC(=O)", ala, "NCCC(=O)"), 17],
      [cyclo("O[C@@H](C)C(=O)", "N7CCC[C@H]7C(=O)", ala, "N(C)[C@@H](C)C(=O)", ala, "NCCC(=O)"), 19],
      [cyclo(ala, ala, ala, ala, ala, ala, ala), 21],
      [`CC(=O)${ala}${ala}N[C@@H](CCN1)C(=O)${ala}${ala}${ala}${ala}${ala}N[C@@H](C)C1=O`, 23],
    ];
    for (const [smiles, size] of rings) {
      const found = offered(smiles);
      expect(found.length, smiles).toBeGreaterThan(0);
      for (const o of found) expect(o, smiles).toMatchObject({ n: size, pairs: 0, groups: 0 });
    }
  });

  it("of fifteen atoms points every C=O out where one of its five residues is a glycine", { timeout: measured(500) }, () => {
    const found = offered(cyclo("NCC(=O)", ala, ala, ala, ala));
    expect(found.length).toBeGreaterThan(0);
    for (const o of found) expect(o).toMatchObject({ n: 15, pairs: 0, groups: 0, carbonyls: 0 });
  });

  it("of thirteen atoms is closed as any odd ring, its C=O following the shape", { timeout: measured(500) }, () => {
    const found = offered(cyclo(ala, ala, ala, "NCCC(=O)"));
    expect(found.length).toBeGreaterThan(0);
    for (const o of found) expect(o.n).toBe(13);
    expect(found.some((o) => o.carbonyls > 0)).toBe(true);
  });

  it("is closed as any odd ring where its side chains leave none without a pair: eleven residues, each with one", { timeout: measured(8_000) }, () => {
    const found = offered(cyclo(...new Array<string>(11).fill(ala)));
    expect(found.length).toBeGreaterThan(0);
    for (const o of found) {
      expect(o).toMatchObject({ n: 33, groups: 0 });
      expect(o.pairs).toBeGreaterThan(0);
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

  it("closes an odd ring bending at four atoms, or at five where four close it only past what they may, the rest at 120", { timeout: measured(10_000) }, () => {
    // (microcystin-LR's four bends close only with one pressed to 100 degrees: a fifth eases them to 108 to 135; teixobactin's are as
    // pressed, but its five would turn two C=O into the ring, so it keeps four. With no two corners side by side pointing in,
    // bacitracin A's and polymyxin B1's four bends open past 143 degrees, and five keep within 100 to that)
    const five: Record<string, [number, number]> = { "Microcystin-LR": [108, 135], "Bacitracin A": [100, 143], "Polymyxin B1": [100, 143] };
    for (const name of ["Ciclosporin", "Bacitracin A", "Polymyxin B1", "Teixobactin", "Microcystin-LR", "Daptomycin"]) {
      const d = drawn(name);
      const odd = peptideRings(d.mol).filter((r) => r.length % 2);
      expect(odd.length, name).toBeGreaterThan(0);
      for (const ring of odd) {
        const angles = ring.map((a, k) => angleAt(d, a, ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length]));
        const bent = angles.filter((a) => Math.abs(a - 120) > 1);
        if (!five[name]) expect(bent.length, `${name}: ${bent.join(",")}`).toBeLessThanOrEqual(4);
        else {
          expect(bent.length, `${name}: ${bent.join(",")}`).toBe(5);
          const [least, most] = five[name];
          bent.forEach((a) => expect(a >= least - 0.5 && a <= most + 0.5, `${name}: ${a}`).toBe(true));
        }
      }
    }
  });

  it("draws polymyxin B1's, bacitracin A's and daptomycin's rings with no dent: no two corners side by side pointing in", { timeout: measured(8_000) }, () => {
    // (each ring's size, and how many of its C=O point in)
    const cards: Record<string, [number, number]> = { "Polymyxin B1": [23, 1], "Bacitracin A": [25, 1], Daptomycin: [31, 5] };
    for (const [name, [size, carbonylsIn]] of Object.entries(cards)) {
      const d = drawn(name);
      const [ring, ...more] = peptideRings(d.mol);
      expect(more, name).toEqual([]);
      expect(ring, name).toHaveLength(size);
      const pts = ring.map(d.at);
      const turn = (i: number) => {
        const [p, q, r] = [pts[(i + size - 1) % size], pts[i], pts[(i + 1) % size]];
        return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
      };
      const way = Math.sign(pts.reduce((t, p, i) => t + p.x * pts[(i + 1) % size].y - pts[(i + 1) % size].x * p.y, 0));
      const pointsIn = pts.map((_, i) => Math.sign(turn(i)) === -way);
      expect(pointsIn.filter((v, i) => v && pointsIn[(i + 1) % size]), name).toEqual([]);
      const inward = ring.filter((_, i) => pointsIn[i]);
      expect(inward.filter((a) => carbonylO(d.mol, ring, a) != null), name).toHaveLength(carbonylsIn);
      // (what else points in holds nothing but its H)
      for (const a of inward.filter((x) => carbonylO(d.mol, ring, x) == null)) {
        expect(d.mol.neighbours[a].filter((b) => !ring.includes(b) && d.mol.el[b] !== "H"), `${name}: at ${a}`).toEqual([]);
      }
      expect(notAsGiven(fromSmiles(smilesOf(name)), d.out), name).toEqual([]);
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
