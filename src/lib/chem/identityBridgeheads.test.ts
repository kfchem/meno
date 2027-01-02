import { describe, expect, it } from "vitest";
import { fromSmiles } from "../layout/testdata/fromSmiles";
import { identityBefore, identityText, unitsOf, type IdentityInput } from "./identity";

/** The same structure, its atoms numbered by `to` (the new place of each). */
function renumbered(g: IdentityInput, to: readonly number[]): IdentityInput {
  const at = (i: number) => (i < 0 ? i : to[i]);
  const atoms: IdentityInput["atoms"][number][] = [];
  g.atoms.forEach((a, i) => (atoms[to[i]] = a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(at) } } : a));
  return { ...g, atoms, bonds: g.bonds.map((b) => ({ ...b, a: at(b.a), b: at(b.b), ...(b.stereo ? { stereo: { ...b.stereo, refs: [at(b.stereo.refs[0]), at(b.stereo.refs[1])] as [number, number] } } : {}) })).reverse() };
}

/** A structure's text, written from its atoms as they come, backwards, and by threes: one, or the test fails here. */
function textOf(smiles: string): string {
  const g = fromSmiles(smiles);
  const n = g.atoms.length;
  const stepped = [0, 1, 2].flatMap((r) => Array.from({ length: n }, (_, i) => i).filter((i) => i % 3 === r));
  const orders = [g, renumbered(g, Array.from({ length: n }, (_, i) => n - 1 - i)), renumbered(g, stepped)];
  const texts = new Set(orders.map(identityText));
  expect([smiles, texts.size]).toEqual([smiles, 1]);
  return [...texts][0];
}
const textsOf = (all: readonly string[]) => new Set(all.map(textOf)).size;

/*
 * Worked by hand. A bridgehead's three bridges p, q, r, seen from its fourth group, go round one way, and seen from the other bridgehead's
 * fourth group the other way: the cage seen from its two ends. In C[C@]12CC[C@](Cl)(CC1)CC2 the first, from its CH3, has closure 1 (q),
 * closure 2 (r), then p anticlockwise; the second is written p, Cl, q, r, one exchange from Cl, p, q, r, so its @ is p, q, r clockwise from
 * the Cl: the cage as it stands. With @@ there the two go round alike, which no such cage can.
 */
describe("a small cage's bridgeheads, each with a group of its own, are one compound however it is drawn", () => {
  const cages: readonly [string, readonly string[], string][] = [
    ["1-chloro-4-methylbicyclo[2.2.2]octane", ["CC12CCC(Cl)(CC1)CC2", "C[C@]12CC[C@](Cl)(CC1)CC2", "C[C@@]12CC[C@@](Cl)(CC1)CC2", "C[C@]12CCC(Cl)(CC1)CC2", "CC12CC[C@](Cl)(CC1)CC2", "ClC12CCC(C)(CC1)CC2", "C1C[C@]2(C)CC[C@@]1(Cl)CC2"], "C[C@]12CC[C@@](Cl)(CC1)CC2"],
    ["1,4-dimethylbicyclo[2.2.2]octane", ["CC12CCC(C)(CC1)CC2", "C[C@]12CC[C@](C)(CC1)CC2", "C[C@@]12CCC(C)(CC1)CC2"], "C[C@]12CC[C@@](C)(CC1)CC2"],
    ["1-chloro-3-methylbicyclo[1.1.1]pentane", ["CC12CC(Cl)(C1)C2", "C[C@]12C[C@](Cl)(C1)C2", "C[C@@]12CC(Cl)(C1)C2"], "C[C@]12C[C@@](Cl)(C1)C2"],
    ["1-chloro-4-methylbicyclo[2.2.1]heptane", ["CC12CCC(Cl)(CC1)C2", "C[C@]12CC[C@](Cl)(CC1)C2", "CC12CC[C@@](Cl)(CC1)C2"], "C[C@]12CC[C@@](Cl)(CC1)C2"],
    ["1-chloro-5-methylbicyclo[3.3.1]nonane", ["CC12CCCC(Cl)(CCC1)C2", "C[C@]12CCC[C@](Cl)(CCC1)C2", "C[C@@]12CCCC(Cl)(CCC1)C2"], "C[C@]12CCC[C@@](Cl)(CCC1)C2"],
    ["4-fluoro-1-methylquinuclidinium", ["C[N+]12CCC(F)(CC1)CC2", "C[N@+]12CC[C@](F)(CC1)CC2", "C[N@@+]12CC[C@@](F)(CC1)CC2", "C[N@+]12CCC(F)(CC1)CC2", "C[N+]12CC[C@@](F)(CC1)CC2"], "C[N@+]12CC[C@@](F)(CC1)CC2"],
    // (its bridgeheads each other's mirror image, no two groups of either alike: with a hydrogen on each, and with a methyl)
    ["norbornene", ["C1=CC2CCC1C2", "C1=C[C@H]2CC[C@@H]1C2", "C1=C[C@@H]2CC[C@H]1C2", "C1=C[C@H]2CCC1C2"], "C1=C[C@H]2CC[C@H]1C2"],
    ["1,4-dimethylnorbornene", ["C1=CC2(C)CCC1(C)C2", "C1=C[C@]2(C)CC[C@@]1(C)C2", "C1=C[C@@]2(C)CC[C@]1(C)C2", "C1=CC2(C)CC[C@]1(C)C2"], "C1=C[C@]2(C)CC[C@]1(C)C2"],
    // (two four-membered rings on one bond join cis alone: seen from above, each junction has the other, then one ring, then the other ring)
    ["1-chloro-4-methylbicyclo[2.2.0]hexane", ["CC12CCC1(Cl)CC2", "C[C@]12CC[C@@]1(Cl)CC2", "C[C@]12CCC1(Cl)CC2"], "C[C@]12CC[C@]1(Cl)CC2"],
  ];
  for (const [name, drawings, impossible] of cages)
    it(`${name}: plain, half marked and wholly marked; the way no cage can have stays another`, () => {
      expect(textsOf(drawings)).toBe(1);
      expect(textOf(impossible)).not.toBe(textOf(drawings[0]));
    });

  it("camphor with one bridgehead drawn is camphor with both; its mirror image, and the one with neither drawn, are others", () => {
    const one = ["CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2", "CC1(C)C2CC[C@@]1(C)C(=O)C2", "CC1(C)[C@@H]2CCC1(C)C(=O)C2"];
    const other = ["CC1(C)[C@H]2CC[C@]1(C)C(=O)C2", "CC1(C)C2CC[C@]1(C)C(=O)C2", "CC1(C)[C@H]2CCC1(C)C(=O)C2"];
    expect([textsOf(one), textsOf(other), textsOf([...one, ...other, "CC1(C)C2CCC1(C)C(=O)C2"])]).toEqual([1, 1, 3]);
  });

  it("norbornan-2-ol keeps its four, exo and endo and each one's mirror image, with one bridgehead drawn or both", () => {
    const hands = ["@", "@@"];
    const whole = hands.flatMap((a) => hands.flatMap((b) => hands.map((c) => textOf(`O[C${a}H]1C[C${b}H]2CC[C${c}H]1C2`))));
    const half = hands.flatMap((a) => hands.map((b) => textOf(`O[C${a}H]1C[C${b}H]2CCC1C2`)));
    const far = hands.flatMap((a) => hands.map((c) => textOf(`O[C${a}H]1CC2CC[C${c}H]1C2`)));
    expect([new Set(whole).size, new Set(half).size]).toEqual([8, 4]);
    expect([...half].sort()).toEqual([...far].sort());
    expect(half.every((t) => whole.includes(t))).toBe(true);
  });

  it("adamantane with four groups at its bridgeheads is two, each said by any one of them; of the sixteen ways to draw all four, one is each", () => {
    const drawn = (w: readonly string[]) => `C[C${w[0]}]12C[C${w[1]}]3(F)C[C${w[2]}](Cl)(C1)C[C${w[3]}](Br)(C2)C3`.replace(/\[C\]/g, "C");
    const ones = [0, 1, 2, 3].flatMap((i) => ["@", "@@"].map((h) => textOf(drawn([0, 1, 2, 3].map((k) => (k === i ? h : ""))))));
    expect(new Set(ones).size).toBe(2);
    const all = Array.from({ length: 16 }, (_, k) => textOf(drawn([0, 1, 2, 3].map((i) => ((k >> i) & 1 ? "@@" : "@")))));
    expect([...new Set(ones)].map((t) => all.filter((x) => x === t).length)).toEqual([1, 1]);
  });

  it("a centre beside such a cage is two, whatever is drawn at the bridgeheads", () => {
    const beside = (h: string) => [`C[C${h}H](O)C12CCC(Cl)(CC1)CC2`, `C[C${h}H](O)[C@]12CC[C@](Cl)(CC1)CC2`, `C[C${h}H](O)[C@@]12CC[C@@](Cl)(CC1)CC2`, `C[C${h}H](O)[C@]12CCC(Cl)(CC1)CC2`];
    expect([textsOf(beside("@")), textsOf(beside("@@")), textsOf([...beside("@"), ...beside("@@")])]).toEqual([1, 1, 2]);
  });

  it("bridges of four atoms and of eight let the bridgeheads stand in or out: each hand is kept, and one drawn says nothing of the other", () => {
    for (const k of [4, 8]) {
      const c = "C".repeat(k);
      const [inOut, outOut, half] = ["@@", "@", ""].map((h) => textOf(`C[C@]12${c}${h ? `[C${h}]` : "C"}(Cl)(${c}1)${c}2`));
      expect([k, new Set([inOut, outOut, half]).size]).toEqual([k, 3]);
    }
  });

  it("one bridgehead drawn says nothing where the other follows it and the two are mirror images: norbornene's, not camphor's", () => {
    const says = (smiles: string, at: number) => unitsOf(fromSmiles(smiles))({ kind: "centre", at });
    expect(says("C1=C[C@H]2CCC1C2", 2)).toBe(false);
    expect(says("CC1(C)[C@@H]2CCC1(C)C(=O)C2", 3)).toBe(true);
  });

  it("what an older file says of a cage is read as it was written: the plain drawing and the marked one apart", () => {
    const before = (s: string) => identityBefore(fromSmiles(s)).text;
    expect(before("CC12CCC(Cl)(CC1)CC2")).not.toBe(before("C[C@]12CC[C@](Cl)(CC1)CC2"));
  });
});
