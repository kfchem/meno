import { describe, expect, it } from "vitest";
import { identity, identityBefore, identityKey, identityUntied } from "../identity";
import { chance, figures, severalParts, shuffled } from "../testdata/severalParts";
import { SEVERAL_PARTS_KNOWN } from "../testdata/severalPartsKnown";
import { smilesInput } from "../../layout/smilesInput";
import { canonicalSearched, symmetryOrbits, type SymmetryInput } from "./symmetry";

/** Those with an unpaired electron on an oxygen of a carbonyl or a carboxyl: identity writes it as the pi system's since (./openShell), which no figure written down knows of. */
const SHARED: Record<string, number[]> = { "alike but for an unpaired electron": [32, 96, 100, 124, 144, 156] };

/**
 * Those with a small cage written another way since its bridgeheads say each other's hand (./stereo/units `tiesWithin`) - norbornane,
 * quinuclidine, cubane drawn plain. The figures written down are those of before, which `identityUntied` writes still.
 */
const TIED: Record<string, number[]> = {
  "two kinds, each more than once": [0, 76, 116],
  "salts of like ions": [36],
  "alike but for a charge": [148, 160, 176],
  "nothing alike": [32, 44, 100, 104],
};

/** How many of the list the plain search ran out of steps on. */
const UNFINISHED = 249;

const copies = (smiles: string, n: number) => smilesInput(Array.from({ length: n }, () => smiles).join("."));
const PACLITAXEL =
  "CC1=C2C([C@]([C@H]([C@@H]3[C@]4([C@H](OC4)C[C@@H]([C@]3(C(=O)[C@@H]2OC(=O)C)C)O)OC(=O)C)OC(=O)c5ccccc5)(C[C@@H]1OC(=O)[C@H](O)[C@@H](NC(=O)c6ccccc6)c7ccccc7)O)(C)C";

/** Whether `g` takes every atom of `input` onto one alike and every bond onto a bond of its order. */
function symmetryOf(input: SymmetryInput, g: readonly number[]): boolean {
  const bonds = new Set(input.bonds.flatMap((b) => [`${b.a},${b.b},${b.order}`, `${b.b},${b.a},${b.order}`]));
  const same = (a: number, b: number) => input.atoms[a].el === input.atoms[b].el && input.atoms[a].charge === input.atoms[b].charge && input.atoms[a].hs === input.atoms[b].hs;
  return new Set(g).size === input.atoms.length && g.every((b, a) => same(a, b)) && input.bonds.every((b) => bonds.has(`${g[b.a]},${g[b.b]},${b.order}`));
}

describe("a drawing in several parts, searched part by part", () => {
  const list = severalParts(200);

  it("is a list of 2,400: twelve kinds, 200 of each, no kind left out of what is written down", () => {
    expect(list).toHaveLength(2400);
    expect([...new Set(list.map((d) => d.kind))]).toEqual(Object.keys(SEVERAL_PARTS_KNOWN));
    const known = Object.values(SEVERAL_PARTS_KNOWN);
    expect(known.map((k) => k.text.length / 4)).toEqual(Array(12).fill(200));
    expect(known.map((k) => k.identity.length / 4)).toEqual(Array(12).fill(50));
    // (those the plain search did not finish: nothing to hold the new one to)
    expect(known.flatMap((k) => k.text.match(/----/g) ?? [])).toHaveLength(UNFINISHED);
  });

  it.each(Object.keys(SEVERAL_PARTS_KNOWN))("writes the texts of the whole search, letter for letter: %s", { timeout: 120_000 }, (kind) => {
    const known = SEVERAL_PARTS_KNOWN[kind];
    const off: string[] = [];
    const shared: number[] = [];
    const tied: number[] = [];
    list
      .filter((d) => d.kind === kind)
      .forEach(({ input }, i) => {
        const text = known.text.slice(4 * i, 4 * i + 4);
        const found = canonicalSearched(input);
        if (text !== "----" && (!found.complete || figures(`${found.text}\n${found.ranks.join()}`) !== text)) off.push(`text ${i}`);
        if (i % 4) return;
        const own = known.identity.slice(i, i + 4);
        const now = identity(input).text;
        const system = /~e\d/.test(now);
        if (system) shared.push(i);
        if (own === "----" || figures(system ? identityBefore(input).text : now) === own) return;
        // (a small cage's: as it was written before, and now one text whatever order its atoms came in)
        const was = identityUntied(input);
        if (!was || figures(was.text) !== own || identity(shuffled(input, chance(i))).text !== now) off.push(`identity ${i}`);
        else tied.push(i);
      });
    expect(off).toEqual([]);
    expect(shared).toEqual(SHARED[kind] ?? []);
    expect(tied).toEqual(TIED[kind] ?? []);
  });

  it("writes one text whatever order the atoms came in, and every symmetry it gives is one", { timeout: 120_000 }, () => {
    const next = chance(7);
    for (let i = 0; i < list.length; i += 16) {
      const { input } = list[i];
      const found = canonicalSearched(input);
      if (!found.complete) continue;
      expect(canonicalSearched(shuffled(input, next)).text).toBe(found.text);
      expect(found.automorphisms.every((g) => symmetryOf(input, g))).toBe(true);
    }
  });

  it("does not take a mirror image for a like part, nor a part of another charge", () => {
    const orbits = (smiles: string) => new Set(symmetryOrbits(smilesInput(smiles)).orbit).size;
    expect(orbits("C[C@H](N)C(=O)O.C[C@H](N)C(=O)O")).toBe(6);
    expect(orbits("C[C@H](N)C(=O)O.C[C@@H](N)C(=O)O")).toBe(12);
    expect(orbits("CC(=O)[O-].CC(=O)O")).toBe(8);
  });

  it("finishes for eight and sixteen like molecules, and for like parts of many like arms", { timeout: 60_000 }, () => {
    const one = symmetryOrbits(copies(PACLITAXEL, 1));
    for (const n of [8, 16]) {
      const { orbit, complete } = symmetryOrbits(copies(PACLITAXEL, n));
      expect(complete).toBe(true);
      expect(new Set(orbit).size).toBe(new Set(one.orbit).size);
    }
    const arms = symmetryOrbits(copies("CC(C)(C)c1cc(C(C)(C)C)cc(C(C)(C)C)c1", 6));
    expect(arms.complete).toBe(true);
    expect(new Set(arms.orbit).size).toBe(new Set(symmetryOrbits(copies("CC(C)(C)c1cc(C(C)(C)C)cc(C(C)(C)C)c1", 1)).orbit).size);
    expect(identityKey(copies(PACLITAXEL, 8))).not.toBe(identityKey(copies(PACLITAXEL, 7)));
  });
});
