/**
 * Cages and small rings given places at every try, the start from places at random, the ends of cumulated double bonds, and whether a
 * stereoisomer can be made: against what every textbook has of these molecules.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../../testing/timeouts";
import { smilesInput } from "../../layout/smilesInput";
import type { IdentityInput } from "../identity";
import { isomersOf, NOT_COUNTED_JOINED } from "../isomers";
import type { Tetrahedral } from "../perception/stereo/types";
import { canBeMade, FORCED, mostForced } from "./canBeMade";
import { plainReference, structureOf, withHydrogenAtoms } from "./plainGeometry.fixtures";
import { shapeOf, type Structure3d } from "./shape";
import { readerOf, runsStand } from "./stereoHeld";
import { readyFor, tries, tryAt, type Counts, type Ready, type Try } from "./tries";

function ready(s: Structure3d): Ready {
  const made = readyFor(s, plainReference(s));
  if ("refused" in made) throw new Error(made.refused);
  return made;
}

const counted = (smiles: string): IdentityInput[] => {
  const found = isomersOf(smilesInput(smiles) as unknown as IdentityInput);
  if (!("isomers" in found)) throw new Error("not counted");
  return found.isomers.map((i) => i.input);
};

/** Every way round of the centres `at` of `s`, asked one after another. */
const everyWay = (s: Structure3d, at: readonly number[]) => {
  const { around } = shapeOf(s);
  return Array.from({ length: 1 << at.length }, (_, way) => new Map(at.map((c, k): [number, Tetrahedral] => [c, { neighbours: [...around[c]], volume: (way >> k) & 1 ? 1 : -1 }])));
};
const answers = (smiles: string, at: readonly number[]) => {
  const s = structureOf(smiles);
  return everyWay(s, at).map((centres) => canBeMade(s, { centres }, plainReference(s), { most: 12 }));
};
const tally = (made: readonly { can: string }[]) => ["yes", "no", "not settled"].map((can) => made.filter((m) => m.can === can).length);

describe("every try of a cage that can be made comes out", () => {
  it.each([
    ["norbornane", "C1CC2CCC1C2"], ["bicyclo[2.2.2]octane", "C1CC2CCC1CC2"], ["DABCO", "C1CN2CCN1CC2"], ["adamantane", "C1C2CC3CC1CC(C2)C3"],
    ["tropane", "CN1C2CCCC1CC2"], ["cubane", "C12C3C4C1C5C2C3C45"], ["prismane", "C12C3C1C1C2C31"], ["bicyclobutane", "C1C2CC12"],
    ["[1.1.1]propellane", "C1C23CC12C3"], ["triptycene", "c1ccc2c(c1)C1c3ccccc3C2c2ccccc12"],
  ])("%s", (_, smiles) => {
    const of = ready(withHydrogenAtoms(counted(smiles)[0]));
    expect(Array.from({ length: 40 }, (__, index) => tryAt(of, 1, 0, index).thrown)).toEqual(Array(40).fill(undefined));
  }, measured(800));
});

it("a centre is held among its four neighbours: norbornane comes out of its distances every time, no bridgehead's hydrogen turned in", () => {
  const of = ready(withHydrogenAtoms(counted("C1CC2CCC1C2")[0]));
  expect(Array.from({ length: 60 }, (_, index) => tryAt(of, 1, 0, index).start)).toEqual(Array(60).fill("distances"));
});

describe("a start from places at random, where the distances' own come to nothing", () => {
  const of = ready(withHydrogenAtoms(counted("C1CC2CCC1CC2")[0]));
  const run = (seed: number) => {
    const made: Try[] = [];
    const each = tries(of, { seed, wanted: 40, most: 40 });
    for (;;) {
      const next = each.next();
      if (next.done) return { made, counts: next.value as Counts };
      made.push(next.value);
    }
  };

  it("is told of each try, and counted; the same seed gives the same set, another another", () => {
    const { made, counts } = run(1);
    const random = made.filter((t) => t.start === "random").length;
    expect(random).toBeGreaterThan(0);
    expect(random).toBeLessThan(20);
    expect(counts).toEqual({ tried: 40, given: 40, random, thrown: {} });
    expect(run(1).made).toEqual(made);
    expect(run(2).made[0].places).not.toEqual(made[0].places);
  });
});

describe("the ends of cumulated double bonds stand as they must, asked or not", () => {
  it.each([["an allene", "CC=C=CC", 4], ["a butatriene", "CC=C=C=CC", 5], ["a pentatetraene", "CC=C=C=C=CC", 6], ["a hexapentaene", "CC=C=C=C=C=CC", 7]])("%s", (_, smiles, last) => {
    const s = structureOf(smiles);
    const shape = shapeOf(s);
    const of = ready(s);
    for (let index = 0; index < 20; index++) {
      const { places } = tryAt(of, 1, 0, index);
      expect(runsStand(shape, places!)).toBe(true);
      // (the last end turned a quarter round the run, what is on it with it: neither one plane nor square is what it was)
      const turned = Float64Array.from(places!);
      const [o, e] = [3 * 1, 3 * (last - 1)].map((k) => [...places!.slice(k, k + 3)]);
      const long = Math.hypot(e[0] - o[0], e[1] - o[1], e[2] - o[2]);
      const [x, y, z] = [0, 1, 2].map((d) => (e[d] - o[d]) / long);
      for (const i of shape.around[last - 1].filter((k) => k !== last - 2)) {
        const v = [0, 1, 2].map((d) => places![3 * i + d] - e[d]);
        const along = v[0] * x + v[1] * y + v[2] * z;
        const across = [y * v[2] - z * v[1], z * v[0] - x * v[2], x * v[1] - y * v[0]];
        [x, y, z].forEach((a, d) => { turned[3 * i + d] = e[d] + along * a + across[d]; });
      }
      expect(runsStand(shape, turned)).toBe(false);
      expect(readerOf(s, shape)(turned)).toBe("cumulated run");
    }
  }, measured(400));
});

describe("whether a stereoisomer can be made", () => {
  it.each([
    ["norbornane's bridgeheads: one way to each other", "C1CC2CCC1C2", [2, 5], [2, 2, 0]],
    ["camphor: 2 of 4", "CC1(C)C2CCC1(C)C(=O)C2", [3, 6], [2, 2, 0]],
    ["alpha-pinene: 2 of 4", "CC1=CCC2CC1C2(C)C", [4, 6], [2, 2, 0]],
    ["tropane's bridgeheads: one way", "CN1C2CCCC1CC2", [2, 6], [2, 2, 0]],
    ["bicyclo[2.2.2]octane's: one way", "C1CC2CCC1CC2", [2, 5], [2, 2, 0]],
    ["decalin: cis and trans", "C1CCC2CCCCC2C1", [3, 8], [4, 0, 0]],
    ["bicyclo[3.3.0]octane: cis, and trans, strained", "C1CC2CCCC2C1", [2, 6], [4, 0, 0]],
    ["bicyclo[2.2.0]hexane: cis; trans for the energy to say", "C1CC2CCC12", [2, 5], [2, 0, 2]],
    ["bicyclobutane: one way", "C1C2CC12", [1, 3], [2, 2, 0]],
    ["bicyclo[6.6.6]icosane: in,out as well as out,out", "C1CCCCCC2CCCCCCC1CCCCCC2", [6, 13], [4, 0, 0]],
  ] as const)("%s", (_, smiles, at, found) => {
    expect(tally(answers(smiles, at))).toEqual(found);
  }, measured(1_500));

  it("says which: the bridgeheads that refuse, the angle that is forced", () => {
    const no = answers("C1CC2CCC1C2", [2, 5]).find((m) => m.can === "no");
    expect(no).toEqual({ can: "no", why: "The rings do not let C3 and C6 stand as asked together", at: [2, 5], tried: 12 });
    const open = answers("C1CC2CCC12", [2, 5]).find((m) => m.can === "not settled");
    expect(open).toMatchObject({ tried: 12, why: expect.stringMatching(/^The distances allow it, but in 12 tries the angle C\d-C\d-C\d was forced to 1\d\d degrees, 1\d from the usual/) });
  }, measured(400));

  it("agrees with the count: every isomer it lists of a cage with a group on it can be made", () => {
    for (const smiles of ["OC1CC2CCC1C2", "CC12CC3CC(C1)(Cl)CC(Br)(C3)C2", "CC1CC2CCC1CC2"]) {
      for (const input of counted(smiles)) {
        const s = withHydrogenAtoms(input);
        expect(canBeMade(s, {}, plainReference(s)).can).toBe("yes");
      }
    }
  }, measured(400));

  it("norbornene oxide, which the count leaves out: its exo and its endo form, each written two ways round, and no other", () => {
    const smiles = "C1CC2CC1C1OC21";
    expect(isomersOf(smilesInput(smiles) as unknown as IdentityInput)).toEqual({ notCounted: NOT_COUNTED_JOINED });
    expect(tally(answers(smiles, [2, 4, 5, 7]))[0]).toBe(4);
  }, measured(3_000));

  it("an E double bond in a ring: from eight on, in none of seven, though its refs are the hydrogens", () => {
    for (const [size, can] of [[6, "no"], [7, "no"], [8, "yes"], [10, "yes"]] as const) {
      const s = structureOf(`C1=C${"C".repeat(size - 2)}1`);
      const { around } = shapeOf(s);
      const [p, q] = [around[0].find((x) => s.atoms[x].el === "H")!, around[1].find((x) => s.atoms[x].el === "H")!];
      const asked = (refs: [number, number], cis: boolean) => canBeMade(s, { doubles: new Map([[s.bonds.findIndex((b) => b.order === 2), { refs, cis }]]) }, plainReference(s));
      expect([asked([p, q], false).can, asked([p, 2], true).can, asked([p, q], true).can]).toEqual([can, can, "yes"]);
      const no = { can, why: `The double bond between C1 and C2 is trans in a ring of ${size}: no ring under 8 keeps one`, at: [0, 1], tried: 0 };
      if (can === "no") expect([asked([p, q], false), asked([p, 2], true)]).toEqual([no, no]);
    }
  }, measured(400));

  it("does not say no where it had no time, or where nothing at all is met", () => {
    const s = structureOf("C1CC2CCC1C2");
    const [, wrong] = everyWay(s, [2, 5]).filter((centres) => canBeMade(s, { centres }, plainReference(s), { most: 4 }).can === "no");
    let now = 0;
    expect(canBeMade(s, { centres: wrong }, plainReference(s), { time: { ms: 3, now: () => now++ } })).toMatchObject({ can: "not settled", why: expect.stringMatching(/tries came out in the time given$/) });
    const plain = plainReference(s);
    expect(canBeMade(s, { centres: wrong }, { ...plain, length: (a, b) => (a + b === 1 ? 9 : plain.length(a, b)) }, { most: 2 })).toMatchObject({ can: "not settled", at: [] });
  });

  it("the same whatever the atoms are numbered, and the places it hands back are what was asked", () => {
    const [input] = counted("OC1CC2CCC1C2");
    const s = withHydrogenAtoms(input);
    const n = s.atoms.length;
    const to = (i: number) => n - 1 - i;
    const back: Structure3d = {
      atoms: s.atoms.map((_, i) => { const a = s.atoms[to(i)]; return a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map(to) } } : a; }),
      bonds: s.bonds.map((b) => ({ ...b, a: to(b.a), b: to(b.b) })),
    };
    for (const each of [s, back]) {
      const made = canBeMade(each, {}, plainReference(each));
      if (made.can !== "yes") throw new Error(made.why);
      expect(readerOf(each, shapeOf(each))(made.places)).toBeNull();
      expect(mostForced(each, shapeOf(each).around, plainReference(each), made.places).off).toBeLessThan(FORCED);
    }
  });
});
