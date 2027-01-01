import { describe, expect, it } from "vitest";
import { layout2D, layout2DWithoutForms } from "./engine";
import { orderOf, perceive } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";
import { misreadCentres } from "./readBack";
import { drawsAlikeInAnyOrder } from "./testdata/inAnyOrder";
import { crossingsSeen, ringsFusedOn, SEEN_LONGEST, SEEN_SHORTEST, seenDrawings, systemCrossings } from "./cageSeen";
import { bondsWithin, keepsConfigurations, solidOf } from "./cage";
import { bareFaults, seenFormsView } from "./cageForms";

const LINES = [15, 60, 90, 120, 165];
// (three benzene rings on a bicyclo[2.2.2]octane; a three-ring across a norbornane; a cage of four-, five- and six-rings with its groups)
const PADDLE = "c1ccc2c(c1)C1c3ccccc3C2c2ccccc12";
const THREE_ON_CAGE = "CC1(C)C2CC3C1(C)C3C2";
// (two benzene rings on a bicyclo[2.2.2]octadiene)
const TWO_ON_CAGE = "C1=CC2c3ccccc3C1c1ccccc12";
const KETAL_CAGE = "C[C@]12C[C@@]3([C@@H]4C[C@]1([C@@]4([C@H](O2)O3)COC(=O)C5=CC=CC=C5)O[C@H]6[C@@H]([C@H]([C@@H]([C@H](O6)CO)O)O)O)O";
// (kept as they were, each drawn flat with a bridge across: where a flat drawing is kept no seen drawing is looked for)
const KEPT = [
  "CN1CC[C@]23c4c5ccc(O)c4O[C@H]2[C@@H](O)C=C[C@H]3[C@H]1C5",
  "CC[C@H]1C[C@@H]2C[C@@H]3[C@H]1N(C2)CCC4=C3NC5=C4C=C(C=C5)OC",
  "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
  "C/C=C/1\\[C@@H]2CC3=C([C@]1(CC(=C2)C)N)C=CC(=O)N3",
  "CC(=C)[C@@H]1[C@@H]2[C@@H]3[C@@]4([C@]([C@H]1C(=O)O2)(C[C@@H]5[C@]4(O5)C(=O)O3)O)C",
];

const systemOf = (smiles: string) => {
  const g = fromSmiles(smiles);
  const mol = perceive(g);
  const sys = mol.systems.reduce((p, q) => (q.rings.length > p.rings.length ? q : p));
  return { g, mol, sys };
};
const drawnCrossings = (smiles: string, lay = layout2D) => {
  const { g, mol, sys } = systemOf(smiles);
  const out = lay(g);
  return { out, g, crossings: systemCrossings(mol, sys, new Map(sys.atoms.map((a) => [a, { x: out.x[a], y: out.y[a] }]))) };
};
const lengthsOf = (smiles: string) => {
  const { g } = systemOf(smiles);
  const out = layout2D(g);
  const { mol, sys } = systemOf(smiles);
  const inside = new Set(sys.atoms);
  void mol;
  return g.bonds.filter((b) => inside.has(b.a) && inside.has(b.b)).map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b]));
};

describe("a solid seen from a side, its bonds on the chair's lines", () => {
  it("counts a crossing by its two bonds, and none between bonds that share an atom", () => {
    const pts = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 1, y: 0 }];
    expect(crossingsSeen(pts, [[0, 1], [2, 3]])).toEqual([[0, 1]]);
    expect(crossingsSeen(pts, [[0, 2], [1, 3]])).toEqual([]);
    expect(crossingsSeen([pts[0], pts[1], pts[1], pts[3]], [[0, 1], [1, 3]])).toEqual([]);
  });

  it("puts every bond on one of the lines given, each ring closed, every length within the band", () => {
    for (const smiles of [PADDLE, THREE_ON_CAGE]) {
      const { mol, sys } = systemOf(smiles);
      const solid = solidOf(mol, sys);
      const found = seenDrawings(mol, sys, sys.atoms, sys.atoms.map((a) => solid.get(a)!), LINES, 4);
      expect(found.length).toBeGreaterThan(0);
      const bonds = bondsWithin(mol, new Map(sys.atoms.map((a, i) => [a, i])));
      for (const d of found) {
        expect(d.crossings).toBe(found[0].crossings);
        for (const [a, b] of bonds) {
          const v = { x: d.pts[b]!.x - d.pts[a]!.x, y: d.pts[b]!.y - d.pts[a]!.y };
          const l = Math.hypot(v.x, v.y);
          expect(l).toBeGreaterThan(SEEN_SHORTEST - 1e-6);
          expect(l).toBeLessThan(SEEN_LONGEST + 1e-6);
          const deg = (((Math.atan2(v.y, v.x) * 180) / Math.PI) % 180 + 180) % 180;
          const lines = smiles === THREE_ON_CAGE ? [...LINES, 0, 30, 150] : LINES;
          expect(Math.min(...lines.map((t) => Math.min(Math.abs(deg - t), 180 - Math.abs(deg - t))))).toBeLessThan(1e-6);
        }
      }
      expect(found.map((d) => d.cost)).toEqual([...found.map((d) => d.cost)].sort((p, q) => p - q));
    }
  }, measured(1500));

  it.each([PADDLE, THREE_ON_CAGE, KETAL_CAGE, ...KEPT])("offers no drawing with a fault, every one with the fewest crossings: %s", (smiles) => {
    const { mol, sys } = systemOf(smiles);
    const solid = solidOf(mol, sys);
    const X = sys.atoms.map((a) => solid.get(a)!);
    const found = seenDrawings(mol, sys, sys.atoms, X, LINES, 1000);
    expect(found.length).toBeGreaterThan(0);
    const bonds = bondsWithin(mol, new Map(sys.atoms.map((a, i) => [a, i])));
    const bonded = new Set(bonds.flatMap(([a, b]) => [`${a},${b}`, `${b},${a}`]));
    const single = bonds.map(([a, b]) => orderOf(mol, sys.atoms[a], sys.atoms[b]) === 1);
    for (const d of found) {
      const scale = Math.hypot(...d.sx);
      const depth = X.map((p) => (p[0] * d.toViewer[0] + p[1] * d.toViewer[1] + p[2] * d.toViewer[2]) * scale);
      // (every crossing between single bonds; as many as every other drawing offered)
      const crossing = crossingsSeen(d.pts, bonds);
      expect(crossing.every(([i, j]) => single[i] && single[j])).toBe(true);
      expect(crossing.length).toBe(found[0].crossings);
      expect(d.crossings).toBe(found[0].crossings);
      // (no atom on an atom, none on a bond, no two bonds of an atom one way)
      d.pts.forEach((p, i) => {
        d.pts.forEach((q, j) => {
          if (i < j && !bonded.has(`${i},${j}`)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(0.45 - 1e-6);
        });
        for (const [a, b] of bonds) {
          if (a === i || b === i) continue;
          const v = { x: d.pts[b].x - d.pts[a].x, y: d.pts[b].y - d.pts[a].y };
          const t = Math.max(0, Math.min(1, ((p.x - d.pts[a].x) * v.x + (p.y - d.pts[a].y) * v.y) / (v.x * v.x + v.y * v.y)));
          expect(Math.hypot(p.x - d.pts[a].x - t * v.x, p.y - d.pts[a].y - t * v.y)).toBeGreaterThan(0.2 - 1e-6);
        }
        const ways = bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])).map((j) => Math.atan2(d.pts[j].y - p.y, d.pts[j].x - p.x));
        ways.forEach((w, k) => ways.slice(k + 1).forEach((u) => expect(Math.abs(Math.atan2(Math.sin(w - u), Math.cos(w - u)))).toBeGreaterThan(1e-6)));
      });
      // (every centre read as typed from where its atoms are and which is behind)
      expect(keepsConfigurations(mol, sys.atoms, new Map(sys.atoms.map((a, i) => [a, d.pts[i]])), new Map(sys.atoms.map((a, i) => [a, depth[i]])))).toBe(true);
    }
  }, measured(1500));

  it("keeps each drawing from the side that turns its bonds least", () => {
    // (the four offered of the cage of small rings, by what each costs: measured)
    const { mol, sys } = systemOf(KETAL_CAGE);
    const solid = solidOf(mol, sys);
    const found = seenDrawings(mol, sys, sys.atoms, sys.atoms.map((a) => solid.get(a)!), LINES, 4);
    expect(found.length).toBe(4);
    [0.375119, 0.431507, 0.844036, 1.104523].forEach((cost, k) => expect(found[k].cost).toBeCloseTo(cost, 3));
  });

  it("tells the rings fused onto a cage from the cage's own", () => {
    const fusedOn = (smiles: string) => {
      const { mol, sys } = systemOf(smiles);
      return ringsFusedOn(sys.rings.map((r) => mol.rings[r])).map((r) => r.length).sort();
    };
    // (three benzene rings on a cage, two and an alkene, one; a pyridine on a benzene on a cage: both)
    expect(fusedOn(PADDLE)).toEqual([6, 6, 6]);
    expect(fusedOn(TWO_ON_CAGE)).toEqual([6, 6]);
    expect(fusedOn("c1ccc2c(c1)C1CCC2CC1")).toEqual([6]);
    expect(fusedOn("c1cnc2cc3c(cc2c1)C1CCC3CC1")).toEqual([6, 6]);
    // (a cage's own rings, a three-ring across it among them; a spiro ring; a ring alone)
    expect(fusedOn(THREE_ON_CAGE)).toEqual([]);
    expect(fusedOn(KETAL_CAGE)).toEqual([]);
    expect(fusedOn("C1CC2CCC1CC2")).toEqual([]);
    expect(fusedOn("C1CCC2(CC1)CC1CCC2C1")).toEqual([]);
    expect(fusedOn("C1CCCCC1")).toEqual([]);
    // (whatever order the rings come in: a ring fused onto the cage listed before the ring fused onto it)
    const cage = [[0, 1, 2, 3, 5, 4], [0, 1, 2, 3, 7, 6]];
    const onCage = [4, 5, 8, 9, 10, 11];
    const onThat = [9, 10, 12, 13, 14, 15];
    expect(ringsFusedOn([onCage, onThat, ...cage])).toEqual([onThat, onCage]);
    expect(ringsFusedOn(cage)).toEqual([]);
  });

  it.each([PADDLE, TWO_ON_CAGE])("keeps a ring fused onto a cage a regular polygon, the system as it was drawn: %s", (smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    expect(out).toEqual(layout2DWithoutForms(g));
    for (const l of lengthsOf(smiles)) expect(l).toBeCloseTo(1, 6);
  }, measured(1500));

  it("draws a three-ring across a cage with no crossing where there was one", () => {
    expect(drawnCrossings(THREE_ON_CAGE, layout2DWithoutForms).crossings).toBe(1);
    expect(drawnCrossings(THREE_ON_CAGE).crossings).toBe(0);
  }, measured(1500));

  it("draws a cage of small rings with fewer crossings, its centres read back as typed", () => {
    const before = drawnCrossings(KETAL_CAGE, layout2DWithoutForms);
    const after = drawnCrossings(KETAL_CAGE);
    expect(after.crossings).toBeLessThan(before.crossings);
    expect(misreadCentres(after.g, after.out)).toEqual([]);
  }, measured(1500));

  it.each(KEPT)("keeps a flat drawing with a bridge across it as it was: %s", (smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    expect(out).toEqual(layout2DWithoutForms(g));
    expect(misreadCentres(g, out)).toEqual([]);
  }, measured(1500));

  it("offers no drawing with as many crossings as the one it would replace", () => {
    const { mol, sys } = systemOf(PADDLE);
    const solid = solidOf(mol, sys);
    const X = sys.atoms.map((a) => solid.get(a)!);
    expect(seenDrawings(mol, sys, sys.atoms, X, LINES, 4, 1)).toEqual([]);
    expect(seenDrawings(mol, sys, sys.atoms, X, LINES, 4, 2).every((d) => d.crossings === 1)).toBe(true);
  });

  it.each([KEPT[1], KEPT[3], KEPT[4]])("offers nothing where every drawing found begins a group inside a ring, on a bond or across one: %s", (smiles) => {
    const { mol, sys } = systemOf(smiles);
    const solid = solidOf(mol, sys);
    expect(seenDrawings(mol, sys, sys.atoms, sys.atoms.map((a) => solid.get(a)!), LINES, 4, 1).length).toBeGreaterThan(0);
    expect(seenFormsView(mol, sys, 1)).toBeNull();
  }, measured(1500));

  it("refuses, bare, a drawing with a group begun inside a ring or across a bond", () => {
    // (a six-ring as drawn, a group's first atom outside it; then inside it; then outside, its bond across the ring)
    const { mol, sys } = systemOf("CC1CCCCC1");
    const ring = [1, 2, 3, 4, 5, 6];
    const pos = new Map(ring.map((a, k) => [a, { x: Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3) }]));
    const view = (at: { x: number; y: number }) => ({ pos, depth: new Map(ring.map((a) => [a, 0])), hints: new Map([[1, new Map([[0, at]])]]), wedges: [] }) as unknown as Parameters<typeof bareFaults>[2];
    expect(bareFaults(mol, sys.atoms, view({ x: 2, y: 0 }))).toBe(false);
    expect(bareFaults(mol, sys.atoms, view({ x: 0.2, y: 0.1 }))).toBe(true);
    expect(bareFaults(mol, sys.atoms, view({ x: -2, y: 0.1 }))).toBe(true);
  });
});

drawsAlikeInAnyOrder(
  "systems drawn as their solid is seen",
  [
    { name: "a cage of small rings with its groups", smiles: KETAL_CAGE },
    { name: "a three-ring across a cage", smiles: THREE_ON_CAGE },
  ],
  1000,
);
