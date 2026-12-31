/**
 * Places made for whole structures: every configuration asked read back from them by Meno's own reading of a molecule in 3D - the
 * whole of it (../cip/in3d, ../identity), not the generator's own check - and the shapes, refusals and counts that chemistry gives.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { measured } from "../../../testing/timeouts";
import { configuredIn3d } from "../cip/in3d";
import { heldAxes } from "../heldIn3d";
import { identity, type IdentityInput } from "../identity";
import { isomersOf } from "../isomers";
import { torsion } from "../perception/projection/solids";
import { plainReference, structureOf, withHydrogenAtoms } from "./plainGeometry.fixtures";
import { shapeOf, type Structure3d } from "./shape";
import { readerOf } from "./stereoHeld";
import { OUT_MOST, readyFor, tries, tryAt, type Counts, type Ready, type Try } from "./tries";

/** Its two rings' bond, 10-11, crowded: an axis. */
const BINAPHTHOL = "c1ccc2c(c1)ccc(O)c2-c1c(O)ccc2ccccc12";
const SEEDS = Array.from({ length: 20 }, (_, k) => k + 1);

function ready(s: Structure3d): Ready {
  const made = readyFor(s, plainReference(s));
  if ("refused" in made) throw new Error(made.refused);
  return made;
}

/** What Meno reads a structure's places as: its identity, every configuration by the places alone. */
const readBack = (s: Structure3d, places: Float64Array): string =>
  identity(configuredIn3d({ atoms: s.atoms, bonds: s.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order })), xyz: [...places] }).input).text;

const place = (x: Float64Array, i: number): [number, number, number] => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
const degrees = (x: Float64Array, a: number, b: number, c: number, d: number) => (torsion(place(x, a), place(x, b), place(x, c), place(x, d)) * 180) / Math.PI;

/** Runs `tries` to its end: every try it made, and its counts. */
function all(run: Generator<Try, Counts, void>): { made: Try[]; counts: Counts } {
  const made: Try[] = [];
  for (;;) {
    const next = run.next();
    if (next.done) return { made, counts: next.value };
    made.push(next.value);
  }
}

describe("every stereoisomer of a structure, made as asked at every seed", () => {
  it.each([
    ["a carbon: butan-2-ol", "CC(O)CC", 2],
    ["a meso form and its two: tartaric acid", "OC(=O)C(O)C(O)C(=O)O", 3],
    ["an N+: an ammonium of four groups", "CC[N+](C)(Cc1ccccc1)CCC", 2],
    ["a P of four groups: a phosphine oxide", "CP(=O)(CC)c1ccccc1", 2],
    ["a P and its lone pair: a phosphine", "CP(CC)c1ccccc1", 2],
    ["an S and its lone pair: a sulfoxide", "CS(=O)CC", 2],
    ["E and Z: hexa-2,4-diene", "CC=CC=CC", 3],
    ["E and Z on an N: an oxime", "CC(=NO)CC", 2],
    ["an allene", "CC=C=CC", 2],
    ["a butatriene", "CC=C=C=CC", 2],
    ["a ring's two centres, one form meso: 1,2-dimethylcyclohexane", "CC1CCCCC1C", 3],
    ["three centres: menthol", "CC(C)C1CCC(C)CC1O", 8],
    ["a small spiro ring", "CC1CC12CC2C", 6],
    ["a spiro centre", "C1CC2(CC1Cl)CCC(Cl)C2", 6],
    ["a ring fusion: decalin", "C1CCC2CCCCC2C1", 2],
    ["bridgeheads: norbornan-2-ol", "OC1CC2CCC1C2", 4],
    ["bridgeheads: camphor", "CC1(C)C2CCC1(C)C(=O)C2", 2],
    ["a cage: an adamantane of four different groups", "CC12CC3CC(C1)(Cl)CC(Br)(C3)C2", 2],
    ["an E bond, and a Z, in a ring of twelve", "C1=CCCCCCCCCCC1", 2],
    ["an E bond, and a Z, in a ring of eight", "C1=CCCCCCC1", 2],
    ["a ring of four and one of five, an N at both: penicillin's", "CC1(C)SC2C(NC(=O)C)C(=O)N2C1C(=O)O", 8],
  ] as const)("%s", (_, smiles, count) => {
    const found = isomersOf(smilesInput(smiles) as unknown as IdentityInput);
    if (!("isomers" in found)) throw new Error("not counted");
    expect(found.isomers).toHaveLength(count);
    for (const { text, input } of found.isomers) {
      const s = withHydrogenAtoms(input);
      const of = ready(s);
      const given = SEEDS.flatMap((seed) => tryAt(of, seed, 0, 0).places ?? []);
      expect(given.map((x) => readBack(s, x))).toEqual(given.map(() => text));
      expect(given.length).toBeGreaterThanOrEqual(15);
    }
  }, measured(1_000));

  it("an axis given to a biaryl, either way, as the axes of a molecule in 3D are read", () => {
    const binaphthol = structureOf(BINAPHTHOL);
    const asked = { atoms: [10, 11], refs: [8, 12] } as const;
    for (const sense of [1, -1] as const) {
      const s = { ...binaphthol, axes: [{ ...asked, sense }] };
      const of = ready(s);
      const given = SEEDS.flatMap((seed) => tryAt(of, seed, 0, 0).places ?? []);
      expect(given.length).toBeGreaterThanOrEqual(12);
      for (const x of given) expect(heldAxes(binaphthol as IdentityInput, s.atoms.map((_, i) => place(x, i)))).toEqual([{ ...asked, sense }]);
    }
  }, measured(400));

  it("what is not asked comes out either way: a centre, a double bond, an axis", () => {
    for (const [smiles, ways] of [["CC(O)CC", 2], ["CC=CC", 2]] as const) {
      const s = structureOf(smiles);
      const of = ready(s);
      expect(new Set(SEEDS.map((seed) => readBack(s, tryAt(of, seed, 0, 0).places!))).size).toBe(ways);
    }
    const biaryl = structureOf(BINAPHTHOL);
    const of = ready(biaryl);
    const senses = SEEDS.flatMap((seed) => {
      const x = tryAt(of, seed, 0, 0).places;
      return x ? heldAxes(biaryl as IdentityInput, biaryl.atoms.map((_, i) => place(x, i))).map((a) => a.sense) : [];
    });
    expect(new Set(senses).size).toBe(2);
  });
});

describe("the shapes they come in", () => {
  /** A six-ring's turns as the two waves they are made of: alternating round it (a chair's), and twice round it (a boat's or a twist-boat's), with where that one stands. */
  const waves = (x: Float64Array, ring: readonly number[]) => {
    const t = ring.map((_, k) => degrees(x, ring[k], ring[(k + 1) % 6], ring[(k + 2) % 6], ring[(k + 3) % 6]));
    const chair = Math.abs(t.reduce((s, v, k) => s + (k % 2 ? -v : v), 0)) / 6;
    const [c, s] = [Math.cos, Math.sin].map((f) => t.reduce((sum, v, k) => sum + v * f((2 * Math.PI * k) / 3), 0) / 3);
    return { chair, boat: Math.hypot(c, s), phase: ((((Math.atan2(s, c) * 180) / Math.PI) % 60) + 60) % 60 };
  };

  it("cyclohexane's are its chair and its twist-boat's family, and no third", () => {
    const of = ready(structureOf("C1CCCCC1"));
    let [chairs, twists] = [0, 0];
    for (let index = 0; index < 100; index++) {
      const { chair, boat, phase } = waves(tryAt(of, 1, 0, index).places!, [0, 1, 2, 3, 4, 5]);
      // (an ideal chair's turns are 55 degrees, a twist-boat's 33 and 71: a wave of 0 and one of 68)
      expect(Number(chair > 45 && boat < 30) + Number(boat > 45 && chair < 30)).toBe(1);
      if (chair > 45) chairs++;
      // (that family turns round without a stop, a twist-boat at every 60 degrees and a boat half way between)
      else if (Math.min(phase, 60 - phase) < 15) twists++;
    }
    expect(chairs).toBeGreaterThan(10);
    expect(twists).toBeGreaterThan(5);
  });

  it("methylcyclohexane's are both its chairs, the methyl equatorial and axial", () => {
    const of = ready(structureOf("CC1CCCCC1"));
    const seen = { equatorial: 0, axial: 0 };
    for (const seed of SEEDS) for (let index = 0; index < 5; index++) {
      const x = tryAt(of, seed, 0, index).places!;
      if (waves(x, [1, 2, 3, 4, 5, 6]).chair > 45) seen[Math.abs(degrees(x, 0, 1, 2, 3)) > 120 ? "equatorial" : "axial"]++;
    }
    expect(seen.equatorial).toBeGreaterThan(5);
    expect(seen.axial).toBeGreaterThan(5);
  });

  it("flat atoms and flat bonds are flat, an allene's ends square", () => {
    // (N-methylacrylamide, a phenyl on it: its amide, its double bond and its ring)
    const s = structureOf("C=CC(=O)N(C)c1ccccc1");
    const { flat, turns } = shapeOf(s);
    expect(flat).toEqual([0, 1, 2, 4, 6, 7, 8, 9, 10, 11]);
    // (the C=C, the amide's C-N, the ring's six)
    expect(turns).toHaveLength(8);
    const allene = structureOf("CC(C)=C=C(C)C");
    const [of, square] = [ready(s), ready(allene)];
    const run = shapeOf(allene).turns[0];
    for (const seed of SEEDS) {
      const x = tryAt(of, seed, 0, 0).places!;
      for (const { along: [i, j], groups: [[p], [q]] } of turns) expect(Math.abs(Math.sin((degrees(x, p, i, j, q) * Math.PI) / 180))).toBeLessThan(0.2);
      const y = tryAt(square, seed, 0, 0).places!;
      expect(Math.abs(Math.cos((degrees(y, run.groups[0][0], run.along[0], run.along[2], run.groups[1][0]) * Math.PI) / 180))).toBeLessThan(0.55);
    }
  });

  it("molecules no bond joins stand clear of each other, and near", () => {
    const s = structureOf("CCC[NH3+].[Cl-]");
    const x = tryAt(ready(s), 1, 0, 0).places!;
    const chloride = s.atoms.findIndex((a) => a.el === "Cl");
    const apart = s.atoms.flatMap((_, i) => (i === chloride ? [] : [Math.hypot(...place(x, i).map((v, d) => v - place(x, chloride)[d]))]));
    expect(Math.min(...apart)).toBeGreaterThan(1.8);
    expect(Math.min(...apart)).toBeLessThan(12);
    expect(tryAt(ready(structureOf("[Cl-]")), 1, 0, 0).places).toHaveLength(3);
  });
});

describe("what the places read as", () => {
  const isomer = (smiles: string) => {
    const found = isomersOf(smilesInput(smiles) as unknown as IdentityInput);
    if (!("isomers" in found)) throw new Error("not counted");
    return withHydrogenAtoms(found.isomers[0].input);
  };
  const reads = (s: Structure3d, x: Float64Array) => readerOf(s, shapeOf(s))(x);
  const mirrored = (x: Float64Array) => x.map((v, k) => (k % 3 ? v : -v));

  it("says what is not as asked: a centre, an axis, a double bond, a run", () => {
    for (const [smiles, what] of [["CC(O)CC", "centre"], ["CS(=O)CC", "centre"], ["CC=C=CC", "axis"]] as const) {
      const s = isomer(smiles);
      const x = tryAt(ready(s), 1, 0, 0).places!;
      expect([reads(s, x), reads(s, mirrored(x))]).toEqual([null, what]);
    }
    const alkene = isomer("CC=CC");
    const x = tryAt(ready(alkene), 1, 0, 0).places!;
    const other = { ...alkene, bonds: alkene.bonds.map((b) => (b.stereo ? { ...b, stereo: { ...b.stereo, cis: !b.stereo.cis } } : b)) };
    // (the same configuration by the hydrogen of one end: the other side)
    const byHydrogen = { ...alkene, bonds: alkene.bonds.map((b) => (b.stereo ? { ...b, stereo: { refs: [alkene.bonds.find((c) => c.a === 1 && alkene.atoms[c.b].el === "H")!.b, b.stereo.refs[1]] as [number, number], cis: !b.stereo.cis } } : b)) };
    expect([reads(alkene, x), reads(other, x), reads(byHydrogen, x)]).toEqual([null, "double bond", null]);
    const run = isomer("CC=C=C=CC");
    const y = tryAt(ready(run), 1, 0, 0).places!;
    expect([reads(run, y), reads({ ...run, cumulated: run.cumulated!.map((c) => ({ ...c, cis: !c.cis })) }, y)]).toEqual([null, "cumulated run"]);
  });

  it("holds a pyramid to the angles the page reads one by: a sulfoxide's sum to 350 degrees at most", () => {
    const s: Structure3d = { atoms: [{ el: "S", tetra: { neighbours: [1, 2, 3, -1], volume: 1 } }, { el: "O" }, { el: "C" }, { el: "C" }], bonds: [{ a: 0, b: 1, order: 2 }, { a: 0, b: 2, order: 1 }, { a: 0, b: 3, order: 1 }] };
    // three directions a third of a turn apart, each `up` off the plane: angles of arccos(1.5 up^2 - 0.5)
    const at = (up: number) => Float64Array.from([0, 0, 0, ...[0, 1, 2].flatMap((k) => [Math.sqrt(1 - up * up) * Math.cos((2 * Math.PI * k) / 3), Math.sqrt(1 - up * up) * Math.sin((2 * Math.PI * k) / 3), up])]);
    // (0.2 up they sum to 348.3 degrees, 0.17 up to 351.5)
    expect([reads(s, at(0.2)), reads(s, at(0.17)), reads(s, at(-0.2))]).toEqual([null, "centre", "centre"]);
  });
});

describe("what cannot be made", () => {
  it.each([
    ["norbornane with one bridgehead turned in", "[C@@H]12CC[C@@H](C1)CC2", "[C@@H]12CC[C@H](C1)CC2"],
    ["bicyclo[2.2.2]octane with one bridgehead turned in", "[C@@H]12CC[C@@H](CC1)CC2", "[C@@H]12CC[C@H](CC1)CC2"],
    ["bicyclo[2.1.0]pentane fused trans", "[C@@H]12CC[C@@H]1C2", "[C@@H]12CC[C@H]1C2"],
  ])("gives no try, says how many were made and why each was thrown away, and ends: %s", (_, made, not) => {
    expect(all(tries(ready(structureOf(made)), { seed: 1, wanted: 5, most: 30 })).counts.given).toBe(5);
    const { made: each, counts } = all(tries(ready(structureOf(not)), { seed: 1, wanted: 5, most: 30 }));
    expect(each.every((t) => !t.places)).toBe(true);
    expect(counts).toMatchObject({ tried: 30, given: 0 });
    expect(Object.values(counts.thrown).reduce((s, k) => s + k, 0)).toBe(30);
  });

  it("nor an E bond in a ring of six", () => {
    const s = structureOf("C1=CCCCC1");
    const ends = { refs: [5, 2] as [number, number] };
    const asked = (cis: boolean): Structure3d => ({ ...s, bonds: s.bonds.map((b) => (b.order === 2 ? { ...b, stereo: { ...ends, cis } } : b)) });
    expect(all(tries(ready(asked(true)), { seed: 1, wanted: 3, most: 10 })).counts).toEqual({ tried: 3, given: 3, random: 0, thrown: {} });
    expect(all(tries(ready(asked(false)), { seed: 1, wanted: 3, most: 10 })).counts).toEqual({ tried: 10, given: 0, random: 0, thrown: { "double bond": 10 } });
  });

  it("lengths and angles that fit no places are refused before any try, and a hydrogen that is no atom is not passed over", () => {
    const s = structureOf("CCC");
    const plain = plainReference(s);
    // a ring of three, two of its bonds 1.5 long: the third 9 long fits nothing; 3.1 long, 0.1 more than the two reach, fits with the
    // slack of 0.02 doubled (3.1 - 0.04 is under 3 + 0.08, and 3.1 - 0.02 over 3 + 0.04)
    const ring = structureOf("C1CC1");
    const third = (long: number) => readyFor(ring, { ...plainReference(ring), length: (a, b) => (a + b === 1 ? long : 1.5) });
    expect(third(9)).toEqual({ refused: "bounds" });
    expect(third(3.1)).toMatchObject({ loosened: 1 });
    expect(() => readyFor({ ...s, atoms: s.atoms.map((a, i) => (i ? a : { ...a, hs: 1 })) }, plain)).toThrow(/every hydrogen/);
  });
});

describe("the tries, one by one", () => {
  const of = ready(structureOf("CC(O)CC(C)CC=O"));

  it("are the same from one seed, draw and index, whoever makes them and in whatever order", () => {
    const here = all(tries(of, { seed: 4, draw: 2, wanted: 6, most: 6 })).made;
    const later = all(tries(of, { seed: 4, draw: 2, first: 3, wanted: 3, most: 3 })).made;
    expect(later).toEqual(here.slice(3));
    expect(tryAt(ready(structureOf("CC(O)CC(C)CC=O")), 4, 2, 5)).toEqual(here[5]);
    expect(tryAt(of, 5, 2, 0)).not.toEqual(here[0]);
    expect(tryAt(of, 4, 3, 0)).not.toEqual(here[0]);
  });

  it("are handed back one at a time, so that the caller can stop after any", () => {
    const run = tries(of, { seed: 1, wanted: 1000, most: 1000 });
    expect(run.next().value).toMatchObject({ index: 0 });
    expect(run.next().value).toMatchObject({ index: 1 });
    run.return({ tried: 2, given: 2, random: 0, thrown: {} });
    expect(run.next().done).toBe(true);
  });

  it("leave no distance farther out of its bounds than is said, or are thrown away for it", () => {
    const crowded = ready({ ...structureOf(BINAPHTHOL), axes: [{ atoms: [10, 11], refs: [8, 12], sense: 1 }] });
    const { n, lower, upper } = crowded.bounds;
    const { made, counts } = all(tries(crowded, { seed: 7, wanted: 40, most: 40 }));
    expect(counts.random).toBeGreaterThan(0);
    for (const { places } of made) {
      for (let i = 0; places && i < n; i++) for (let j = 0; j < i; j++) {
        const d = Math.hypot(...place(places, i).map((v, k) => v - place(places, j)[k]));
        expect(d).toBeGreaterThan(lower[i * n + j] - OUT_MOST);
        expect(d).toBeLessThan(upper[i * n + j] + OUT_MOST);
      }
    }
  });
});
