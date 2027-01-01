import { describe, expect, it } from "vitest";
import benchmark from "../../../../scripts/layout/molecules.json";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { shuffled, SHUFFLE_SEEDS } from "../../layout/testdata/shuffled";
import { bridgedRings, cageAtoms, cageCore, CAGE_MOST_ATOMS, CAGE_MOST_RING, isCage, solidSized, WHOLE_SOLID_MOST_ATOMS, type RingsOf } from "./cages";
import { ringSystemsOf, sharesThreeAtoms, smallestRings } from "./rings";

// Bridged, a cage, a cage core: the core's one answer to each (cages.ts), known answers counted on the structure - in the order the
// SMILES gives its atoms and in every other the shuffles give, since a cage is read from every smallest set of its rings, not the one
// the order of the atoms picks.

const smilesOf = (name: string) => (benchmark.molecules as { name: string; smiles: string }[]).find((m) => m.name === name)!.smiles;

/** A structure as the questions read it, and its largest ring system. */
function readOf(g: ReturnType<typeof fromSmiles>): { g: RingsOf; sys: { atoms: number[]; rings: number[] } } {
  const n = g.atoms.length;
  const rings = smallestRings(
    n,
    g.bonds.map((b) => [b.a, b.b] as const),
  );
  const neighbours: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    neighbours[b.a].push(b.b);
    neighbours[b.b].push(b.a);
  }
  const sys = ringSystemsOf(n, rings).reduce((p, q) => (q.atoms.length > p.atoms.length ? q : p));
  return { g: { el: g.atoms.map((a) => a.el), rings, neighbours }, sys };
}

/** Each order's answers: whether the largest ring system is bridged, a cage, and its cage core's elements (none: "-"). */
function answersInEveryOrder(smiles: string): string[] {
  const g = fromSmiles(smiles);
  return [g, ...SHUFFLE_SEEDS.map((seed) => shuffled(g, seed))].map((h) => {
    const { g: read, sys } = readOf(h);
    const core = cageCore(read, sys);
    const bridged = bridgedRings(sys.rings.map((r) => read.rings[r]));
    return `${bridged ? "bridged" : "not bridged"}, ${isCage(read, sys) ? "a cage" : "no cage"}, core ${core ? core.atoms.map((a) => read.el[a]).sort().join("") : "-"}`;
  });
}

describe("two rings bridged: three atoms or more in common", () => {
  it("norbornane's two five-membered rings share three; naphthalene's two six-membered rings share a bond, spiro rings an atom", () => {
    expect(sharesThreeAtoms([0, 1, 2, 3, 6], [3, 4, 5, 0, 6])).toBe(true);
    expect(sharesThreeAtoms([0, 1, 2, 3, 4, 5], [4, 5, 6, 7, 8, 9])).toBe(false);
    expect(sharesThreeAtoms([0, 1, 2, 3, 4], [4, 5, 6, 7, 8])).toBe(false);
    expect(bridgedRings([[0, 1, 2, 3, 4, 5], [4, 5, 6, 7, 8, 9]])).toBe(false);
    expect(bridgedRings([[0, 1, 2, 3, 4, 5], [4, 5, 6, 7, 8, 9], [0, 1, 2, 3, 6]])).toBe(true);
  });
});

describe("a cage, its core and its bridgeheads, the same in any order the atoms come in", () => {
  it.each([
    // (cages: every ring bridged to another - or, cubane, every atom in two rings: its faces share bonds, never three atoms)
    ["adamantane", smilesOf("Adamantane"), "bridged, a cage, core -", 4],
    ["norbornane", smilesOf("Norbornane"), "bridged, a cage, core -", 2],
    ["cubane", smilesOf("Cubane"), "not bridged, a cage, core -", 8],
    ["DABCO", smilesOf("DABCO"), "bridged, a cage, core -", 2],
    ["bicyclo[1.1.1]pentane", "C1C2CC1C2", "bridged, a cage, core -", 2],
    // (no cages: rings fused on a bond, or on one atom)
    ["decalin", "C1CCC2CCCCC2C1", "not bridged, no cage, core -", 0],
    ["spiro[4.5]decane", "C1CCC2(CC1)CCCC2", "not bridged, no cage, core -", 0],
    ["a steroid, cholesterol", smilesOf("Cholesterol"), "not bridged, no cage, core -", 0],
    // (morphine: bridged, its benzene ring fused on a side, so no cage as a whole - its cage core the 2-azabicyclo[3.3.1]nonane its
    //  piperidine ring makes with the ring it is bridged across)
    ["morphine", smilesOf("Morphine"), "bridged, no cage, core CCCCCCCCN", 2],
  ] as const)("%s: %s", (_, smiles, answer, bridgeheads) => {
    expect(new Set(answersInEveryOrder(smiles))).toEqual(new Set([answer]));
    expect(cageAtoms(fromSmiles(smiles)).size).toBe(bridgeheads);
  });
});

describe("the sizes a cage and a whole solid are read at", () => {
  it("are named once: a cage of sixteen atoms at most, no ring of more than eight; a whole solid of twenty", () => {
    expect([CAGE_MOST_ATOMS, CAGE_MOST_RING, WHOLE_SOLID_MOST_ATOMS]).toEqual([16, 8, 20]);
  });

  it("a ring system past the size is no cage, nor one with a ring of nine, nor one through a metal or a star", () => {
    const ring = (k: number) => Array.from({ length: k }, (_, i) => i);
    const el = (k: number, at = -1, as = "Fe") => Array.from({ length: k }, (_, i) => (i === at ? as : "C"));
    expect(solidSized(el(16), ring(16), [ring(8)], CAGE_MOST_ATOMS)).toBe(true);
    expect(solidSized(el(17), ring(17), [ring(8)], CAGE_MOST_ATOMS)).toBe(false);
    expect(solidSized(el(17), ring(17), [ring(8)], WHOLE_SOLID_MOST_ATOMS)).toBe(true);
    expect(solidSized(el(9), ring(9), [ring(9)], CAGE_MOST_ATOMS)).toBe(false);
    expect(solidSized(el(8, 3), ring(8), [ring(8)], CAGE_MOST_ATOMS)).toBe(false);
    expect(solidSized(el(8, 3, "*"), ring(8), [ring(8)], CAGE_MOST_ATOMS)).toBe(false);
  });
});
