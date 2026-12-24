import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { cageSides } from "./cage";
import { cageBlock, cagesOf } from "./cageInRing";
import { laidOutWithoutForms, layout2D, measureLaidOut, type Layout2D } from "./engine";
import { segmentsCross } from "./geometry";
import { key, perceive, type LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import benchmark from "../../../scripts/layout/molecules.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

// A cage that a large ring runs through is drawn as the cage is alone, the large ring closed round it, where the drawing has a fault
// otherwise and none is made by it (cageInRing.ts; engine.ts `givenWay`, `cageAsAlone`; docs/LAYOUT-2D.md, *Macrocycles*). The known
// answers are the drawings themselves, one against another: the same molecule with its large ring cut open far from the cage has the
// cage alone, and drawn by the rules every cage is drawn by; the cage in the ring has the same distances between all its atoms.
// Halichondrin B's is laid flat alone and in the ring (cageFlat.ts); what is said of the sides of a solid is asked of it drawn as one
// (`asSolids`).
// Natural products: PubChem's structures.

const halichondrinB = benchmark.molecules.find((m) => m.name === "Halichondrin B")!.smiles!;
const eribulin = "C[C@@H]1C[C@@H]2CC[C@H]3C(=C)C[C@@H](O3)CC[C@]45C[C@@H]6[C@H](O4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H]8[C@@H](O7)CC[C@@H](O8)CC(=O)C[C@H]9[C@H](C[C@H](C1=C)O2)O[C@@H]([C@@H]9OC)C[C@@H](CN)O";
const norhalichondrinB = "C[C@@H]1C[C@@H]2CC[C@H]3C(=C)C[C@@H](O3)CC[C@]45C[C@@H]6[C@H](O4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H]8[C@@H](O7)CC[C@@H](O8)CC(=O)O[C@@H]9[C@H]([C@H]3C(C[C@@H]4[C@H](O3)C[C@@]3(O4)CC4C(O3)[C@H](C[C@]3(O4)C[C@@H]([C@H]4[C@@H](O3)C[C@H]([C@H](O4)CC(=O)O)O)C)C)O[C@H]9C[C@H](C1=C)O2)C";
const halichondrinC = "C[C@@H]1C[C@@H]2CC[C@H]3C(=C)C[C@@H](O3)CC[C@]45C[C@@]6([C@H](O4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H]8[C@@H](O7)CC[C@@H](O8)CC(=O)O[C@@H]9[C@H]([C@H]3[C@H](C[C@@H]4[C@H](O3)C[C@@]3(O4)C[C@H]4[C@@H](O3)[C@H](C[C@]3(O4)C[C@@H]([C@H]4[C@@H](O3)C[C@H](O4)[C@H](C[C@H](CO)O)O)C)C)O[C@H]9C[C@H](C1=C)O2)C)O";
const relative = "C[C@@H]1C[C@@H]2C[C@H]3C(=C)C[C@@H](O3)C[C@]45C[C@@H]6[C@H](O4)[C@H]7[C@@H](O6)[C@@H](O5)[C@@H]8[C@@H](O7)CC[C@@H](O8)CC(=O)O[C@@H]9[C@H]([C@H]3[C@H](C[C@@H]4[C@H](O3)C[C@@]3(O4)C[C@H]4[C@@H](O3)[C@H](C[C@]3(O4)C[C@@H]([C@H]4[C@@H](O3)C[C@H](O4)[C@H](C[C@H](CO)O)O)C)C)O[C@H]9C[C@H](C1=C)O2)C";
const satratoxinH = "CC1=CC2C3(CC1)COC(=O)/C=C/4\\CCOC(C4O)(C=CC=CC(=O)OC5C3(C6(CO6)C(C5)O2)C)C(C)O";
/** A trichothecene's rings in a ring of twelve. */
const twelve = "C1C(=O)C2CC3C4(CO4)C2(C)C5(CCC(C)=CC5O3)C(C)(C)CCCC1";
const roridinA = "C[C@@H]1CCO[C@H](/C=C/C=C\\C(=O)O[C@@H]2C[C@@H]3[C@]4([C@]2([C@]5(CCC(=C[C@H]5O3)C)COC(=O)[C@H]1O)C)CO4)[C@@H](C)O";
const sorangicinA = "C[C@H]1[C@H]2C/C=C/[C@H]3[C@@H]([C@H]4C[C@@H](O3)[C@H](O4)/C=C/C=C\\C=C/C(=O)O[C@H]5C=C[C@H](C/C=C/CC/C=C/[C@@H]([C@@H]([C@H](O2)C[C@@H]1O)O)O)O[C@H]5/C(=C/[C@H](C)CCCCC(=O)O)/C)C";
const pectenotoxin2 = "C[C@@H]1CCO[C@@]([C@@H]1O)([C@@H]2C[C@@H]3[C@H](O2)/C=C/C(=C/[C@@H](C[C@]4(CC[C@@H](O4)[C@]56CC[C@](O5)(C[C@@H](O6)[C@@H]7C(=O)C[C@@](O7)([C@H]([C@@H]8CC[C@]9(O8)CCC[C@H](O9)[C@H](C(=O)O3)C)O)C)C)C)C)/C)O";
const pinnatoxinA = "C[C@H]1C[C@]23CCC(=C[C@@H]2[C@H]4[C@H]5[C@@H]([C@@H](C[C@@](O4)(O5)C[C@H]6CCC[C@]7(O6)CC[C@@]8(O7)[C@](CC[C@H](O8)CC(=C)CCCC3=NC[C@@H]1C)(C)O)C)O)C(=O)O";
const abyssomicinC = "C[C@H]1C[C@H](C(=O)C2=C3[C@]4(CC(C(O3)C(C4/C=C\\C1=O)O)C)OC2=O)C";

const NONE = { overlaps: 0, crossings: 0, clashes: 0, misshapenRings: 0, wrongDoubles: 0 };
const faultsOf = (input: LayoutInput, d: Layout2D) => {
  const { overlaps, crossings, clashes, misshapenRings, wrongDoubles } = measureLaidOut(input, d);
  return { overlaps, crossings, clashes, misshapenRings, wrongDoubles };
};
/** A drawing's distances in bonds of its own (the median). */
const apartIn = (input: LayoutInput, d: Layout2D) => {
  const lengths = input.bonds.map((b) => Math.hypot(d.x[b.a] - d.x[b.b], d.y[b.a] - d.y[b.b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1];
  return (a: number, b: number) => Math.hypot(d.x[a] - d.x[b], d.y[a] - d.y[b]) / L;
};
/** The molecule's cage in a large ring (`cageBlock`) and the atoms of it and the small rings joined to it. */
const cageIn = (input: LayoutInput) => {
  const mol = perceive(input);
  const [found] = mol.systems.flatMap((_, i) => cageBlock(mol, i) ?? []);
  return found && { ...found, atoms: found.open.systems[found.block].atoms };
};
/** The molecule with its cages drawn as their solids, none laid flat. */
const asSolids = (input: LayoutInput): LayoutInput => ({ ...input, cagesAsSolids: true });
/** The furthest two of `atoms` are from as far apart in one drawing as they, or `as` they are called there, in another. */
const mostApart = (atoms: readonly number[], p: ReturnType<typeof apartIn>, q: ReturnType<typeof apartIn>, as = (a: number) => a) =>
  Math.max(...atoms.flatMap((a) => atoms.map((b) => Math.abs(p(a, b) - q(as(a), as(b))))));

describe("a cage that a large ring runs through", () => {
  const smallest = (input: LayoutInput) => perceive(input).rings.map((r) => r.length).sort((p, q) => p - q);

  it("is a system of its own once the large ring is cut open far from it, and nothing else of the molecule changed", () => {
    // (bicyclo[2.2.2]octane, a chain of nine from the one bridgehead to the other atom next to it: a ring of twelve)
    const input = fromSmiles("C1CC2(CC3)CCC3(CC2)CCCCCCCCC1");
    const it = cageIn(input)!;
    expect(it.atoms.length).toBe(8);
    expect(it.open.input.bonds.length).toBe(input.bonds.length - 1);
    expect(it.open.input.atoms).toEqual(input.atoms);
    expect(smallest(it.open.input)).toEqual([6, 6]);
    // (the chain's nine and the two atoms at its other end, eleven in a row: cut at one of the two bonds in the middle of it)
    const left = new Set(it.open.input.bonds.map((b) => key(b.a, b.b)));
    const cut = input.bonds.find((b) => !left.has(key(b.a, b.b)))!;
    const from = (a: number, to: number) => {
      const near = perceive(it.open.input).neighbours;
      let round = [a];
      for (let step = 0; ; step++) {
        if (round.includes(to)) return step;
        round = [...new Set(round.flatMap((v) => near[v]))];
      }
    };
    const far = [cut.a, cut.b].map((a) => Math.min(...it.atoms.map((b) => from(a, b))));
    expect(Math.abs(far[0] - far[1])).toBeLessThan(2);
  });

  it("has the small rings joined to it with it: halichondrin B's cage of four rings and the pyran fused on it, seventeen atoms", () => {
    expect(cageIn(fromSmiles(halichondrinB))!.atoms.length).toBe(17);
  });

  it.each([
    ["a cage with no large ring", "C1CC2CCC1CC2"],
    ["a cage beside a large ring, joined to it by a bond", "C1CC2(CCC1CC2)C3CCCCCCCCCCC3"],
    ["a large ring through a ring that is no cage", "C1CC2CCCC(O2)CCCCCCCC1"],
    ["a large ring through two fused rings", "C1CC2CCC3CCCCC3C2CCCCCCCC1"],
    // (two large rings through one cage: which of them to cut, and the other's shape with it, is not settled)
    ["a cage in two large rings", "C1CCCCCCC23CCC(CC2)(CC3)CCCCCCCC4(CCCCCCCC1)CCCCCCCCC4"],
  ])("is none: %s", (_name, smiles) => {
    expect(cageIn(fromSmiles(smiles))).toBeUndefined();
  });

  it("is not cut open at a double bond or at a stereocentre, nor in a small ring", () => {
    // (the last with a stereocentre in the middle of its chain, at the atom farthest from the cage)
    for (const smiles of [halichondrinB, eribulin, halichondrinC, roridinA, sorangicinA, "C1CC2(CC3)CCC3(CC2)CCCCC[C@H](O)CCC1"]) {
      const input = fromSmiles(smiles);
      const left = new Set(cageIn(input)!.open.input.bonds.map((b) => key(b.a, b.b)));
      const [cut, ...more] = input.bonds.filter((b) => !left.has(key(b.a, b.b)));
      expect(more).toEqual([]);
      expect(cut.order).toBe(1);
      expect([input.atoms[cut.a].tetra, input.atoms[cut.b].tetra]).toEqual([undefined, undefined]);
      expect(perceive(input).rings.some((r) => r.length < 9 && r.includes(cut.a) && r.includes(cut.b))).toBe(false);
    }
  });

  it("is drawn as it is alone, whichever cage it is, and nothing else is out of shape for it", () => {
    for (const [name, smiles] of Object.entries({ halichondrinB, eribulin, norhalichondrinB, satratoxinH, roridinA, twelve })) {
      const input = fromSmiles(smiles);
      const { open, atoms } = cageIn(input)!;
      const [here, alone] = [layout2D(input), layout2D(open.input)];
      expect(mostApart(atoms, apartIn(input, here), apartIn(open.input, alone)), name).toBeLessThan(1e-3);
      expect(faultsOf(input, here), name).toEqual(NONE);
      const apart = apartIn(input, here);
      const outside = input.bonds.filter((b) => !(atoms.includes(b.a) && atoms.includes(b.b)));
      // (a methyl beside another group may stand a little farther off or nearer)
      const ends = (a: number) => input.bonds.filter((b) => b.a === a || b.b === a).length === 1;
      for (const b of outside) {
        const [least, most] = ends(b.a) || ends(b.b) ? [0.84, 1.31] : [0.95, 1.2];
        expect(apart(b.a, b.b), name).toBeGreaterThan(least);
        expect(apart(b.a, b.b), name).toBeLessThan(most);
      }
    }
  }, measured(9000));

  it.each(Object.entries({ halichondrinB, eribulin, norhalichondrinB, halichondrinC, satratoxinH }))("has every centre and double bond as given: %s", (_name, smiles) => {
    const input = fromSmiles(smiles);
    expect(notAsGiven(input, layout2D(input))).toEqual([]);
  }, measured(3000));

  it.each(Object.entries({ halichondrinB, eribulin, norhalichondrinB, halichondrinC }))("lies on the left, all that hangs from the large ring running to the right: %s", (_name, smiles) => {
    const input = fromSmiles(smiles);
    const d = layout2D(input);
    const { atoms } = cageIn(input)!;
    const system = perceive(input).systems.find((s) => s.atoms.includes(atoms[0]))!.atoms;
    const mean = (of: readonly number[], v: readonly number[]) => of.reduce((s, a) => s + v[a], 0) / of.length;
    const rest = input.atoms.map((_, a) => a).filter((a) => !system.includes(a));
    expect(mean(rest, d.x) - mean(atoms, d.x)).toBeGreaterThan(Math.abs(mean(rest, d.y) - mean(atoms, d.y)));
    expect(Math.max(...d.x) - Math.min(...d.x)).toBeGreaterThan(1.2 * (Math.max(...d.y) - Math.min(...d.y)));
  }, measured(3000));

  it("is the same drawing whatever order the atoms come in", () => {
    for (const smiles of [halichondrinB, eribulin, satratoxinH]) {
      const input = fromSmiles(smiles);
      const first = asSeen(input, layout2D(input));
      for (const seed of SHUFFLE_SEEDS.slice(0, 2)) {
        const other = shuffled(input, seed);
        expect(asSeen(other, layout2D(other))).toEqual(first);
      }
    }
  }, measured(12000));
});

describe("a cage laid flat in a large ring", () => {
  // (each with its ketal's carbon by its place in the SMILES, the eleven atoms after it the rest of the cage in the same order)
  it.each([
    ["eribulin", eribulin, 14],
    ["norhalichondrin B", norhalichondrinB, 14],
    ["halichondrin C, an OH on it", halichondrinC, 14],
    ["a relative with smaller rings on its large ring", relative, 12],
  ])("is halichondrin B's, whatever the large ring: %s", (_name, smiles, ketal) => {
    const [b, other] = [fromSmiles(halichondrinB), fromSmiles(smiles)];
    const [ofB, ofOther] = [layout2D(b), layout2D(other)];
    expect([ofB, ofOther].flatMap((d) => d.solid.filter(Boolean))).toEqual([]);
    const cage = Array.from({ length: 12 }, (_, k) => 14 + k);
    expect(mostApart(cage, apartIn(b, ofB), apartIn(other, ofOther), (a) => a - 14 + ketal)).toBeLessThan(1e-3);
  }, measured(9000));
});

describe("a large ring closed round a cage laid flat", () => {
  /** The rings of six drawn standing point up, two bonds upright and the others 30 degrees off level, to half a degree. */
  const standing = (input: LayoutInput, d: Layout2D) =>
    perceive(input).rings.filter((r) => r.length === 6 && r.every((a, i) => {
      const b = r[(i + 1) % 6];
      const way = (Math.atan2(d.y[b] - d.y[a], d.x[b] - d.x[a]) * 180) / Math.PI;
      return Math.abs(((((way - 30) % 60) + 90) % 60) - 30) < 0.5;
    })).length;

  it("has the cage's fused rings stand point up and, with them, the six it goes through, eribulin's, or the row of rings it carries, halichondrin B's", () => {
    const [e, h] = [fromSmiles(eribulin), fromSmiles(halichondrinB)];
    // (all three of eribulin's; of halichondrin B's seven, all but the one between its cage and its row)
    expect(perceive(e).rings.filter((r) => r.length === 6).length).toBe(3);
    expect(standing(e, layout2D(e))).toBe(3);
    expect(perceive(h).rings.filter((r) => r.length === 6).length).toBe(7);
    expect(standing(h, layout2D(h))).toBe(6);
  }, measured(7000));
});

describe("the side a cage in a large ring is seen from, drawn as its solid", () => {
  /** A drawing's bonds of the cage that pass behind others. */
  const behind = (input: LayoutInput, d: Layout2D, atoms: readonly number[]) => {
    const at = (a: number) => ({ x: d.x[a], y: d.y[a] });
    const own = input.bonds.filter((b) => atoms.includes(b.a) && atoms.includes(b.b));
    return own.flatMap((p, i) => own.slice(i + 1).filter((q) => ![p.a, p.b].some((a) => a === q.a || a === q.b) && segmentsCross(at(p.a), at(p.b), at(q.a), at(q.b)))).length;
  };

  it("is halichondrin B's for halichondrin C, one bond behind another, not the side its OH alone would have it seen from", () => {
    const [b, c] = [fromSmiles(halichondrinB), fromSmiles(halichondrinC)].map(asSolids);
    const [cageB, cageC] = [cageIn(b)!, cageIn(c)!];
    const [ofB, ofC] = [layout2D(b), layout2D(c)];
    // (the two SMILES name the same atoms in the same order, but for the OH, written last)
    expect(cageC.atoms).toEqual(cageB.atoms);
    expect(mostApart(cageC.atoms, apartIn(c, ofC), apartIn(b, ofB))).toBeLessThan(0.6);
    expect(behind(b, ofB, cageB.atoms)).toBe(1);
    expect(behind(c, ofC, cageC.atoms)).toBe(1);
    const alone = layout2D(cageC.open.input);
    expect(mostApart(cageC.atoms, apartIn(cageC.open.input, alone), apartIn(b, ofB))).toBeGreaterThan(1);
  }, measured(9000));

  it("is one with one bond behind another where two would be: a relative of halichondrin B with smaller rings on its large ring", () => {
    const input = asSolids(fromSmiles(relative));
    const { open, atoms } = cageIn(input)!;
    expect(behind(open.input, layout2D(open.input), atoms)).toBe(2);
    expect(behind(input, layout2D(input), atoms)).toBe(1);
  }, measured(6000));

  it("is one of several of its solid, each a whole drawing with every bond in the cage's band", () => {
    const { open, block } = cageIn(fromSmiles(halichondrinC))!;
    const sides = cageSides(open, open.systems[block]).flat();
    expect(sides.length).toBeGreaterThan(3);
    for (const { pos } of sides) expect(pos.size).toBe(open.systems[block].atoms.length);
  }, measured(1500));
});

describe("a molecule with a cage in a large ring keeps its drawing", () => {
  it.each(Object.entries({ sorangicinA, pectenotoxin2 }))("where that has no fault, its cage flat and none as it is alone: %s", (_name, smiles) => {
    const input = fromSmiles(smiles);
    const d = layout2D(input);
    const { open, atoms } = cageIn(input)!;
    expect(faultsOf(input, d)).toEqual(NONE);
    expect(notAsGiven(input, d)).toEqual([]);
    expect(mostApart(atoms, apartIn(input, d), apartIn(open.input, layout2D(open.input)))).toBeGreaterThan(1);
  }, measured(6000));
});

describe("a cage in a large ring drawn as it is alone with as many faults, or others", () => {
  it.each([
    ["pinnatoxin A, a crossing", pinnatoxinA, { crossings: 1, overlaps: 0 }],
    ["abyssomicin C, three", abyssomicinC, { crossings: 3, overlaps: 0 }],
    // (a methyl on its epoxide: its ring of five has no room for it, opened round it)
    ["a trichothecene's rings in a ring of twelve, two", "C1C(=O)C2CC3C4(C(C)O4)C2(C)C5(CCC(C)=CC5O3)C(C)(C)CCCC1", { crossings: 2, overlaps: 0 }],
  ])("is drawn as before: %s", (_name, smiles, faults) => {
    const input = fromSmiles(smiles);
    const d = layout2D(input);
    const { open, atoms } = cageIn(input)!;
    expect(faultsOf(input, d)).toMatchObject(faults);
    expect(mostApart(atoms, apartIn(input, d), apartIn(open.input, layout2D(open.input)))).toBeGreaterThan(1);
  }, measured(4500));
});

describe("a molecule whose cage drawn as it is alone comes out as good, no better", () => {
  it.each([
    ["nargenicin A1", "C[C@@H]1/C=C(/[C@]23[C@@H](C[C@H](C(=O)O[C@H]1C(C)O)OC)C=C[C@@H]4[C@H]2[C@@H]([C@H]([C@H]([C@@H]4O3)OC(=O)C5=CC=CN5)C)O)\\C"],
    ["homohalichondrin B, no centre stated", "CC1CC2CCC3C(=C)CC(O3)CCC45CC6C(O4)C7C(O6)C(O5)C8C(O7)CCC(O8)CC(=O)OC9C(C3C(CC4C(O3)CC3(O4)CC4C(O3)C(CC3(O4)CC(C4C(O3)CC3C(O4)CC(O3)C(CO)O)C)C)OC9CC(C1=C)O2)C"],
  ])("is drawn as before, a crossing in it: %s", (_name, smiles) => {
    const input = fromSmiles(smiles);
    const places = ({ x, y }: Layout2D) => x.map((v, a) => `${v},${y[a]}`).sort();
    const d = layout2D(input);
    expect(faultsOf(input, d).crossings).toBe(1);
    // (neither has a drawing by forms, so this is the drawing before any other way was tried)
    expect(places(d)).toEqual(places(laidOutWithoutForms(input, true).laid));
  }, measured(3000));
});

describe("cagesOf", () => {
  it("is each cage's bonds, and no large ring's", () => {
    const sizes = (smiles: string) => cagesOf(perceive(fromSmiles(smiles))).map((c) => c.size).sort();
    expect(sizes("C1CC2CCC1CC2.C1CC2CCC1C2")).toEqual([8, 9]);
    expect(sizes("C1CC2(CC3)CCC3(CC2)CCCCCCCCC1")).toEqual([9]);
  });
});
