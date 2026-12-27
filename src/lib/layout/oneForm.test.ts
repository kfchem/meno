/**
 * A structure's double bonds in one form before it is laid out (docs/LAYOUT-2D.md, *One drawing however the double bonds are written*): an
 * aromatic ring's written on either three of its bonds, a naphthalene's in three ways, give one drawing, and the bonds given stay.
 */
import { describe, expect, it } from "vitest";
import { layoutAround } from "./around";
import { canonicalRanks, reordered, walkOrder } from "./canonical";
import { layout2D } from "./engine";
import { foldedToward, stayingPart } from "./foldToward";
import { inOneForm } from "./oneForm";
import { key, type LayoutInput } from "./perceive";
import { drawnAxisSense } from "./stereo";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";
import { measured } from "../../testing/timeouts";

/** `g` in each way its rings' double bonds can be written, the rings given by their atoms: every choice of bonds of them that leaves each atom with one, as it has. */
function everyWay(g: LayoutInput, rings: readonly (readonly number[])[]): LayoutInput[] {
  const own = new Set(rings.flatMap((r) => r.map((a, k) => key(a, r[(k + 1) % r.length]))));
  const doubled = new Set(g.bonds.flatMap((b) => (b.order === 2 && own.has(key(b.a, b.b)) ? [b.a, b.b] : [])));
  const open = g.bonds.filter((b) => own.has(key(b.a, b.b)) && doubled.has(b.a) && doubled.has(b.b));
  const out: LayoutInput[] = [];
  const go = (left: ReadonlySet<number>, on: readonly LayoutInput["bonds"][number][]) => {
    const [a] = left;
    if (a === undefined) return void out.push({ ...g, bonds: g.bonds.map((b) => (open.includes(b) ? { ...b, order: on.includes(b) ? 2 : 1 } : b)) });
    for (const b of open) if ((b.a === a || b.b === a) && left.has(b.a) && left.has(b.b)) go(new Set([...left].filter((x) => x !== b.a && x !== b.b)), [...on, b]);
  };
  go(doubled, []);
  return out;
}

/** The rings of `g` of seven atoms or fewer, found by walking. */
function smallRings(g: LayoutInput): number[][] {
  const near = g.atoms.map((_, a) => g.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])));
  const out: number[][] = [];
  const go = (path: number[]) => {
    for (const x of near[path[path.length - 1]]) {
      if (path.length > 2 && x === path[0]) out.push(path);
      else if (path.length < 7 && x > path[0] && !path.includes(x)) go([...path, x]);
    }
  };
  g.atoms.forEach((_, a) => go([a]));
  return out;
}

const waysOf = (smiles: string) => {
  const g = fromSmiles(smiles);
  return everyWay(g, smallRings(g));
};
/** A drawing without which of its bonds are double. */
const places = (g: LayoutInput, out = layout2D(g)) => asSeen({ ...g, bonds: g.bonds.map((b) => ({ ...b, order: 1 })) }, out);
const orders = (g: LayoutInput) => g.bonds.map((b) => b.order).join("");
/** `g` with its bonds as the layout reads them, its atoms in their own order. */
const read = (g: LayoutInput): LayoutInput => {
  const { own, to } = inOneForm(g);
  const order = new Map(own.bonds.map((b) => [key(b.a, b.b), b.order]));
  return { ...g, bonds: g.bonds.map((b) => ({ ...b, order: order.get(key(to[b.a], to[b.b]))! })) };
};

const CATECHIN = "O[C@H]1Cc2c(O)cc(O)cc2O[C@@H]1c1ccc(O)c(O)c1";
const CURCUMIN = "COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O";
const TRIPTYCENE = "c1ccc2C3c4ccccc4C(c2c1)c1ccccc13";

describe("one drawing however the double bonds are written", () => {
  // (how many ways each can be written, counted by hand: two for each benzene ring, three for a naphthalene, two for an azulene's ten and
  //  for a pyridine's six; an N-oxide's and a pyridinium's as the pyridine's)
  it.each([
    ["catechin", CATECHIN, 4],
    ["curcumin", CURCUMIN, 4],
    ["2,2'-binaphthyl", "c1ccc2cc(ccc2c1)-c1ccc2ccccc2c1", 9],
    ["4,4'-di-tert-butyl-2,2'-bipyridine", "CC(C)(C)c1ccnc(c1)-c1cc(ccn1)C(C)(C)C", 4],
    ["7-azaindole", "c1cnc2[nH]ccc2c1", 2],
    ["1-methylazulene", "Cc1ccc2cccccc12", 2],
    ["4-methylpyridazine", "Cc1ccnnc1", 2],
    ["2-methylquinoline N-oxide", "Cc1ccc2ccccc2[n+]1[O-]", 3],
    ["1,3-dimethylpyridinium", "C[n+]1cccc(C)c1", 2],
    ["3-fluorotoluene", "Cc1cccc(F)c1", 2],
    ["triptycene", TRIPTYCENE, 8],
  ])("%s", (_, smiles, count) => {
    const ways = waysOf(smiles);
    expect(new Set(ways.map(orders)).size).toBe(count);
    expect(new Set(ways.map((g) => JSON.stringify(inOneForm(g).own))).size).toBe(1);
    expect(new Set(ways.map((g) => places(g))).size).toBe(1);
  }, measured(400));

  it("the bonds given stay those drawn, and are read in one of the ways they can be written", () => {
    for (const smiles of [CATECHIN, "c1ccc2cc(ccc2c1)-c1ccc2ccccc2c1"]) {
      const ways = waysOf(smiles);
      const all = new Set(ways.map(orders));
      for (const g of ways) {
        const was = structuredClone(g);
        layout2D(g);
        expect(g).toEqual(was);
        expect(all).toContain(orders(read(g)));
      }
    }
  });

  it("which of a drawing's bonds are double is the same in any order of the atoms: 2,7-dihydroxynaphthalene, alone and beside a benzene, xanthone, catechin, BINOL", () => {
    for (const smiles of ["Oc1ccc2ccc(O)cc2c1", "Oc1ccc2ccc(O)cc2c1.c1ccccc1", "O=c1c2ccccc2oc2ccccc12", CATECHIN, "Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12"]) {
      for (const g of waysOf(smiles)) expect(new Set([g, ...SHUFFLE_SEEDS.map((seed) => shuffled(g, seed))].map((h) => asSeen(h, layout2D(h)))).size, smiles).toBe(1);
    }
  }, measured(400));

  it("a ring's double bonds, alike either way round, lie where the layout reads them: 2-methylbiphenyl, 2,3',5'-trimethylbiphenyl", () => {
    // (atoms 7 on the ring that is alike either way round)
    const other = (g: LayoutInput) => g.bonds.filter((b) => b.a >= 7 && b.b >= 7).map((b) => b.order);
    for (const smiles of ["Cc1ccccc1-c1ccccc1", "Cc1ccccc1-c1cc(C)cc(C)c1"]) for (const g of waysOf(smiles)) expect(other(read(g)), smiles).toEqual(other(g));
  });

  it("a ring whose atoms are alike either side of a line, but two of them bound to a metal, is read in one form too: benzene on a nickel by one of its bonds", () => {
    const benzene = fromSmiles("c1ccccc1");
    const bound = (g: LayoutInput): LayoutInput => ({ atoms: [...g.atoms, { el: "*", pi: [0, 1] }, { el: "Ni" }], bonds: [...g.bonds, { a: 6, b: 7, order: 1 }] });
    const ways = everyWay(benzene, smallRings(benzene)).map(bound);
    expect(ways).toHaveLength(2);
    expect(new Set(ways.map((g) => JSON.stringify(inOneForm(g).own))).size).toBe(1);
  });

  it("triptycene's cage as a boat whichever way its benzene rings are written, not laid flat with its bonds across each other", () => {
    for (const g of waysOf(TRIPTYCENE)) {
      const { solid } = layout2D(g);
      expect(solid.some(Boolean)).toBe(true);
      // (none of the three bonds its benzene rings share with the cage read as a double one)
      const heads = g.atoms.flatMap((a, i) => (a.hs === 1 && g.bonds.filter((b) => b.a === i || b.b === i).length === 3 ? [i] : []));
      const joined = new Set(g.bonds.flatMap((b) => (heads.includes(b.a) ? [b.b] : heads.includes(b.b) ? [b.a] : [])));
      expect(read(g).bonds.filter((b) => joined.has(b.a) && joined.has(b.b)).map((b) => b.order)).toEqual([1, 1, 1]);
    }
  });

  it("a double bond that has a side stays where it is given: the two 1,2-dimethylcyclooctatetraenes, [18]annulene, a stilbene, and a molecule with none to write otherwise", () => {
    for (const smiles of ["CC1=C(C)C=CC=CC=C1", "CC1=CC=CC=CC=C1C", "C1=CC=CC=CC=CC=CC=CC=CC=CC=C1", "CC(=O)/C=C/C", "C1CCCCC1", "C1=CCC=CC1"]) {
      const g = fromSmiles(smiles);
      const to = walkOrder(g, canonicalRanks(g));
      expect(inOneForm(g), smiles).toEqual({ own: reordered(g, to), to });
    }
    // (a stilbene's chain bond, beside rings that are read in one form)
    const stilbene = fromSmiles("C(=C/c1ccccc1)\\c1ccccc1");
    expect(read(stilbene).bonds[0]).toEqual(stilbene.bonds[0]);
  });

  it("an axis's wedge lies on a single bond of the bonds given, and says the same axis: 6,6'-dimethylbiphenyl-2,2'-diamine", () => {
    // (atoms 1 to 6 and 8 to 13 the rings, 7 and 8 the axis)
    for (const g of waysOf("Cc1cccc(N)c1-c1c(C)cccc1N"))
      for (const sense of [1, -1] as const) {
        const input: LayoutInput = { ...g, axes: [{ atoms: [7, 8], refs: [1, 9], sense }] };
        const { x, y, wedges } = layout2D(input);
        expect(wedges).toHaveLength(1);
        const [w] = wedges;
        expect(g.bonds.find((b) => key(b.a, b.b) === key(w.from, w.to))!.order).toBe(1);
        const axis = w.from === 7 ? { atoms: [7, 8] as const, refs: [1, 9] as const, sense } : { atoms: [8, 7] as const, refs: [9, 1] as const, sense };
        expect(drawnAxisSense((k) => ({ x: x[k], y: y[k] }), axis, w.to, w.stereo === "up" ? 1 : -1)).toBe(sense);
      }
  });

  it("folded toward a shape, and a part of it laid out again, the same too: gefitinib high, terphenyl's middle, 2,6-dimethylnaphthalene but for a methyl", () => {
    const seen = (smiles: string, of: (g: LayoutInput, first: LayoutInput) => string) => {
      const ways = waysOf(smiles);
      return new Set(ways.map((g) => of(g, ways[0]))).size;
    };
    expect(seen("COc1cc2ncnc(Nc3ccc(F)c(Cl)c3)c2cc1OCCCN1CCOCC1", (g, first) => places(g, foldedToward(g, layout2D(first), { w: 1, h: 3 })!))).toBe(1);
    expect(seen("c1ccc(cc1)-c1ccccc1-c1ccccc1", (g, first) => stayingPart(g, layout2D(first)).sort((p, q) => p - q).join(" "))).toBe(1);
    expect(
      seen("Cc1ccc2cc(C)ccc2c1", (g, first) => {
        const { x, y } = layout2D(first);
        const part = g.atoms.map((_, a) => a).slice(1);
        const r = layoutAround(g, part, { at: x.map((v, a) => (part.includes(a) ? null : { x: v, y: y[a] })) });
        return "refused" in r ? r.refused : places(g, r.layout);
      }),
    ).toBe(1);
  }, measured(400));
});
