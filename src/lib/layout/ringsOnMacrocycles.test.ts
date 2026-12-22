import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { measured } from "../../testing/timeouts";
import { layout2D, measureLaidOut } from "./engine";
import { labelsCrossed } from "./labelsRead";
import { layoutMetrics, ringMisshapen } from "./metrics";
import { perceive } from "./perceive";
import { misreadCentres } from "./readBack";
import { cornersHeld } from "./ringClasses";
import { macrocycleVariants } from "./ringSystem";
import { fromSmiles } from "./testdata/fromSmiles";

// A macrocycle of twelve or more that runs through a smaller ring, or has one fused on a side, holds that ring to its shape
// (ringClasses.ts `cornersHeld`, ringSystem.ts `macrocycleVariants`, `placeChainRun`; docs/LAYOUT-2D.md, *Macrocycles*). The known
// answers are geometry's: a ring through three atoms of the macrocycle is regular and convex only where the macrocycle turns into
// itself at the middle one - the ring then stands outside it, in the room that corner leaves - and out at the two either side; a ring
// fused on a side has room only where both atoms of the side point out. Atoms by their index in the SMILES; the page's y runs up.

const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles!;

/** A ring's angles inside it, in degrees (past 180 where it is bent in), and its bonds over the drawing's bond (the median). */
function shapeOf(x: readonly number[], y: readonly number[], ring: readonly number[], bond: number) {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += x[ring[i]] * y[ring[(i + 1) % n]] - x[ring[(i + 1) % n]] * y[ring[i]];
  const angles = ring.map((a, i) => {
    const [p, q] = [ring[(i - 1 + n) % n], ring[(i + 1) % n]];
    const [ux, uy, vx, vy] = [x[p] - x[a], y[p] - y[a], x[q] - x[a], y[q] - y[a]];
    const angle = (Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180) / Math.PI;
    const turn = (x[a] - x[p]) * (y[q] - y[a]) - (y[a] - y[p]) * (x[q] - x[a]);
    return Math.sign(turn) === Math.sign(area) ? angle : 360 - angle;
  });
  const bonds = ring.map((a, i) => Math.hypot(x[ring[(i + 1) % n]] - x[a], y[ring[(i + 1) % n]] - y[a]) / bond);
  return { angles, bonds };
}

describe("the corners a macrocycle holds for the rings it runs through", () => {
  it("turns the middle atom of a ring it runs through by three atoms in, the two either side out; both atoms of a ring fused on a side out", () => {
    // (a 13-membered ring through a tetrahydropyran's C-O-C - 5 and 9 the carbons, 10 the O - with a cyclohexane fused on its side
    // 14-19)
    const mol = perceive(fromSmiles("C1CCCCC2CCCC(O2)CCCC3CCCCC31"));
    const ring = mol.rings.find((r) => r.length === 13)!;
    const held = cornersHeld(ring, mol.rings)!;
    const at = (a: number) => held[ring.indexOf(a)];
    expect(at(10)).toBe(false);
    expect([at(5), at(9)]).toEqual([true, true]);
    expect([at(14), at(19)]).toEqual([true, true]);
    const bare = ring.filter((a) => ![5, 9, 10, 14, 19].includes(a));
    expect(bare.map(at)).toEqual(bare.map(() => undefined));
  });

  it("holds none for a ring under twelve, which shares three atoms with a smaller one as a bridged pair", () => {
    const mol = perceive(fromSmiles("C1CC2CCCC(O2)CCC1"));
    const ring = mol.rings.reduce((b, r) => (r.length > b.length ? r : b));
    expect(ring.length).toBeLessThan(12);
    expect(cornersHeld(ring, mol.rings)).toBeNull();
  });

  it("holds none for an epoxide fused on a side: a ring of three fits in the room a corner pointing in leaves", () => {
    const mol = perceive(fromSmiles("C1CCCCC2OC2CCCCCC1"));
    const ring = mol.rings.find((r) => r.length === 13)!;
    expect(cornersHeld(ring, mol.rings)).toBeNull();
  });

  it("reads a pyran it runs through by its C-O-C as part of its outline, not as a sugar seen from above: its O at the top or the bottom alike", () => {
    // (a 16-membered ring through a tetrahydropyran with two OHs on its carbons - a sugar's ring, by its oxygens - the ring O 13; the
    // same drawing turned over top to bottom puts that O at the other end of the pyran)
    const g = fromSmiles("C1CCCCCCC2C(O)C(O)CC(O2)CCCCC1");
    const d = layout2D(g);
    const drawn = { x: [...d.x], y: [...d.y], edges: g.bonds.map((b) => [b.a, b.b] as [number, number]), orders: g.bonds.map((b) => b.order), elements: g.atoms.map((a) => a.el), hydrogens: g.atoms.map((a) => a.hs ?? 0) };
    const over = { ...drawn, y: drawn.y.map((v) => -v) };
    expect(layoutMetrics(over).readingOrder).toBe(layoutMetrics(drawn).readingOrder);
  });

  it.each(["Sirolimus", "Bryostatin 1", "Halichondrin B", "Tacrolimus"])("offers %s's macrocycle only in ways that turn every held corner as held", (name) => {
    const mol = perceive(fromSmiles(smilesOf(name)));
    for (const sys of mol.systems) {
      const rings = sys.rings.map((i) => mol.rings[i]);
      for (const ring of rings.filter((r) => cornersHeld(r, rings))) {
        const held = cornersHeld(ring, rings)!;
        const variants = macrocycleVariants(mol, ring, rings);
        expect(variants.length).toBeGreaterThan(0);
        for (const { shape, at } of variants) {
          const n = ring.length;
          const P = ring.map((_, i) => shape[at(i)]);
          let area = 0;
          for (let i = 0; i < n; i++) area += P[i].x * P[(i + 1) % n].y - P[(i + 1) % n].x * P[i].y;
          const out = P.map((q, i) => {
            const [p, s] = [P[(i - 1 + n) % n], P[(i + 1) % n]];
            return Math.sign((q.x - p.x) * (s.y - q.y) - (q.y - p.y) * (s.x - q.x)) === Math.sign(area);
          });
          expect(held.flatMap((h, i) => (h !== undefined && h !== out[i] ? [ring[i]] : []))).toEqual([]);
        }
      }
    }
  }, measured(4500));
});

/**
 * The rings drawn, each through a macrocycle or fused on its side: [molecule, an atom of the ring, its size]. Sirolimus, its
 * tetrahydropyran through O 41; bryostatin 1, its three through O 32, O 44 and O 49; halichondrin B, its tetrahydrofuran through O 11
 * and the tetrahydropyran fused on its side at C 35 and C 72, through O 71; ivermectin and avermectin B1a, their tetrahydrofuran fused
 * on a side beside a six fused on the next, through O 25, and the spiroketal's pyran through O 14.
 */
const drawnRings: [string, number, number][] = [
  ["Sirolimus", 41, 6],
  ["Bryostatin 1", 32, 6],
  ["Bryostatin 1", 44, 6],
  ["Bryostatin 1", 49, 6],
  ["Halichondrin B", 11, 5],
  ["Halichondrin B", 71, 6],
  ["Ivermectin", 25, 5],
  ["Ivermectin", 14, 6],
  ["Avermectin B1a", 25, 5],
  ["Avermectin B1a", 14, 6],
];

describe("the rings a macrocycle runs through, drawn", () => {
  const drawings = new Map<string, ReturnType<typeof layout2D>>();
  const drawingOf = (name: string) => {
    if (!drawings.has(name)) drawings.set(name, layout2D(fromSmiles(smilesOf(name))));
    return drawings.get(name)!;
  };
  it.each(drawnRings)("draws %s's ring through atom %i regular: every angle within a degree of its polygon's, every bond within a hundredth", (name, atom, size) => {
    const input = fromSmiles(smilesOf(name));
    const mol = perceive(input);
    const ring = mol.rings.find((r) => r.length === size && r.includes(atom))!;
    const out = drawingOf(name);
    const lengths = input.bonds.map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b])).sort((p, q) => p - q);
    const { angles, bonds } = shapeOf(out.x, out.y, ring, lengths[lengths.length >> 1]);
    const ideal = 180 - 360 / size;
    expect(Math.max(...angles.map((a) => Math.abs(a - ideal))), angles.map((a) => a.toFixed(1)).join(" ")).toBeLessThan(1);
    expect(Math.min(...bonds)).toBeGreaterThan(0.99);
    expect(Math.max(...bonds)).toBeLessThan(1.01);
  }, measured(4500));

  // (an atom between one a small ring is held outside at and one with a group keeps 120 degrees or more, so that the two do not lean
  // together: C 78, the methyl beside the pyran fused on the side, and O 33 of the lactone's C=O stand furthest in, 0.85 of a bond
  // apart; leaning, 0.63)
  it("draws no two atoms of halichondrin B nearer than four fifths of a bond", () => {
    const input = fromSmiles(smilesOf("Halichondrin B"));
    const { x, y } = drawingOf("Halichondrin B");
    const lengths = input.bonds.map((b) => Math.hypot(x[b.a] - x[b.b], y[b.a] - y[b.b])).sort((p, q) => p - q);
    const L = lengths[lengths.length >> 1];
    const heavy = input.atoms.flatMap((a, i) => (a.el === "H" ? [] : [i]));
    const near = heavy.flatMap((a) => heavy.flatMap((b) => (a < b && Math.hypot(x[a] - x[b], y[a] - y[b]) < 0.8 * L ? [`${a}-${b}`] : [])));
    expect(near).toEqual([]);
  }, measured(4500));

  // (C 15 alone within it, the cage's atom at its long bond; the shortest run round has the cage's four rings within)
  it("draws halichondrin B's large ring beside its cage, not round it: every other ring and group outside", () => {
    const input = fromSmiles(smilesOf("Halichondrin B"));
    const mol = perceive(input);
    const ring = mol.rings.reduce((p, q) => (q.length > p.length ? q : p));
    const { x, y } = drawingOf("Halichondrin B");
    const inside = input.atoms.flatMap((_, v) => {
      if (ring.includes(v)) return [];
      let odd = false;
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        if (y[a] > y[v] !== y[b] > y[v] && x[v] < ((x[b] - x[a]) * (y[v] - y[a])) / (y[b] - y[a]) + x[a]) odd = !odd;
      });
      return odd ? [v] : [];
    });
    expect(inside).toEqual([15]);
  }, measured(4500));

  // (the row of rings on the run stands level where that bends the run little more than any way does, and askew where it would bend it
  // much further: with an atom more in the run on either side of the lactone's C=O and the cage, held level at any price, it left the
  // drawing with two atoms of the cage on each other)
  it("draws a longer run from halichondrin B's cage with no atom on another and its tetrahydrofuran regular", () => {
    const smiles = smilesOf("Halichondrin B").replace("(O3)CC[C@]45", "(O3)CCC[C@]45").replace("(O8)CC(=O)O", "(O8)CCC(=O)O");
    const input = fromSmiles(smiles);
    const mol = perceive(input);
    const big = mol.rings.reduce((p, q) => (q.length > p.length ? q : p));
    expect(big.length).toBe(24);
    const out = layout2D(input);
    const { overlaps, misshapenRings, wrongDoubles } = measureLaidOut(input, out);
    expect({ overlaps, wrongDoubles }).toEqual({ overlaps: 0, wrongDoubles: 0 });
    expect(misreadCentres(input, out)).toEqual([]);
    const lengths = input.bonds.map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b])).sort((p, q) => p - q);
    const furan = mol.rings.find((r) => r.length === 5 && r.includes(11))!;
    const { angles, bonds } = shapeOf(out.x, out.y, furan, lengths[lengths.length >> 1]);
    for (const a of angles) expect(Math.abs(a - 108)).toBeLessThan(1);
    for (const l of bonds) expect(Math.abs(l - 1)).toBeLessThan(0.01);
    expect(misshapenRings).toBeLessThanOrEqual(1);
  }, measured(6000));

  // (halichondrin B's run is closed as a chain from its cage, its tetrahydrofuran through O 11 regular in it: C 6 and C 11's side of
  // the ring once stood 0.79 and 0.82 bonds from the cage's O 23. Two atoms bonded to one with a five-ring's 108 degrees between are
  // 1.62 apart, the nearest two not bonded in a regular drawing; an atom of the run nearer than a bond to anything is crowded)
  it("draws halichondrin B's tetrahydrofuran clear of the oxygen of its cage, every bond of the run from the cage as long as any other", () => {
    const input = fromSmiles(smilesOf("Halichondrin B"));
    const mol = perceive(input);
    const out = drawingOf("Halichondrin B");
    const lengths = input.bonds.map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b])).sort((p, q) => p - q);
    const L = lengths[lengths.length >> 1];
    const furan = mol.rings.find((r) => r.length === 5 && r.includes(11))!;
    for (const a of furan) expect(Math.hypot(out.x[a] - out.x[23], out.y[a] - out.y[23]) / L, `${a}-23`).toBeGreaterThan(0.95);
    const big = mol.rings.reduce((p, q) => (q.length > p.length ? q : p));
    const small = mol.rings.filter((r) => r !== big);
    // (the cage: rings sharing more than two atoms with another that is not the large ring)
    const caged = new Set(small.flatMap((r) => (small.some((o) => o !== r && o.filter((a) => r.includes(a)).length > 2) ? r : [])));
    big.forEach((a, i) => {
      const b = big[(i + 1) % big.length];
      if (!(caged.has(a) && caged.has(b))) expect(Math.abs(Math.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b]) / L - 1), `${a}-${b}`).toBeLessThan(0.01);
    });
  }, measured(4500));

  // (a macrocycle's run drawn as a chain from a stereocentre already placed - halichondrin B's from C 14 of its cage, whose long bond
  // across the cage lies beside another - never leaves that centre's bonds all on one side of a line through it, where no wedge reads)
  it.each(["Sirolimus", "Bryostatin 1", "Halichondrin B"])("draws %s with every stereocentre read back as given", (name) => {
    expect(misreadCentres(fromSmiles(smilesOf(name)), drawingOf(name))).toEqual([]);
  }, measured(4500));
  // (bryostatin 1's macrocycle holds its three pyrans only on a lattice outline that touches itself, C 25 a bond from C 19: opened
  // there by bending it at four atoms it does not hold, to a gap of half a bond more than a bond, read as open - ringClasses
  // `heldOutlines`, outline `openedAtFour`)
  it("draws bryostatin 1's macrocycle open where its outline touches itself: no two of its atoms three bonds or more apart round it nearer than 1.5 bonds", () => {
    const input = fromSmiles(smilesOf("Bryostatin 1"));
    const mol = perceive(input);
    const ring = mol.rings.reduce((p, q) => (q.length > p.length ? q : p));
    const out = drawingOf("Bryostatin 1");
    const lengths = input.bonds.map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b])).sort((p, q) => p - q);
    const L = lengths[lengths.length >> 1];
    const n = ring.length;
    const near: string[] = [];
    for (let i = 0; i < n; i++)
      for (let j = i + 3; j < n; j++) {
        const d = Math.hypot(out.x[ring[i]] - out.x[ring[j]], out.y[ring[i]] - out.y[ring[j]]) / L;
        if (n - (j - i) >= 3 && d < 1.5 - 1e-3) near.push(`${ring[i]}-${ring[j]} ${d.toFixed(3)}`);
      }
    expect(near).toEqual([]);
  }, measured(4500));

  it("draws bryostatin 1 with every ring of five or six in shape and no bond through a label", () => {
    const input = fromSmiles(smilesOf("Bryostatin 1"));
    const mol = perceive(input);
    const out = drawingOf("Bryostatin 1");
    const lengths = input.bonds.map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b])).sort((p, q) => p - q);
    const L = lengths[lengths.length >> 1];
    expect(mol.rings.filter((r) => r.length <= 6 && ringMisshapen(out.x, out.y, r, L))).toEqual([]);
    const crossed = labelsCrossed(
      input.atoms.map((a) => ({ el: a.el, hs: a.hs, charge: a.charge, labelSide: a.labelSide })),
      input.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
      (i) => ({ x: out.x[i], y: out.y[i] }),
      { wedges: out.wedges, hydrogens: out.hydrogens },
      out.reads,
    );
    expect(crossed).toEqual([]);
  }, measured(4500));
});
