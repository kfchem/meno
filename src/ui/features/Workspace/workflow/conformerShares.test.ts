import { describe, expect, it } from "vitest";
import { formsOf, weightsOf } from "../../../../lib/boltzmann";
import { geometryKey, type Property } from "../../../../lib/entry";
import type { Molecule3D } from "../store/types";
import { joined } from "../utils/asConformers";
import { editedCopy, placesOf } from "../utils/edit3d";
import { sharesOf } from "../utils/molecule3d";
import { measuredOf, copiesMeasured, withCopiesKnown } from "./copies";
import { frameXyz, setEntries, type SetEntry } from "./entries";
import { ensembleSet } from "./ensembleStep";
import { formsGiven } from "./forms";
import { runMeno } from "./meno";
import { isFailure, workedOf } from "./programs";
import { resultsOf } from "./run";
import { alkane, butane, chairOver, dichloroethane, diol, neopentane, reflected, ring, set, type Shape, triButylPhosphine, twistOver } from "./shapes.fixtures";
import { framesMolecule, tableRows } from "./setTable";

/*
 * By hand, all of these at 298.15 K: R T = 8.314462618 x 298.15 / 4184 = 0.592485 kcal/mol, and
 * exp(-0.6 / RT) = 0.363246, exp(-1.0 / RT) = 0.184929, exp(-2.8 / RT) = 0.008861.
 */
const KCAL = 1 / 627.5094740631;
const KELVIN = 298.15;
const RT = (8.314462618 * KELVIN) / 4184;

const percent = (shares: readonly number[] | undefined) => shares?.map((x) => +(100 * x).toFixed(1));
const ok = (out: ReturnType<typeof runMeno>) => {
  if (!out.ok || !("holds" in out)) throw new Error(out.said);
  return out;
};
/** The conformers of one compound, their energies in kcal/mol. */
const conformers = (shapes: readonly Shape[], kcal: readonly number[]) => set(shapes, kcal.map((e) => e * KCAL));
/** The same after *Remove duplicates*, mirror images counted in. */
const countedIn = (shapes: readonly Shape[], kcal: readonly number[]) => ok(runMeno("duplicates", conformers(shapes, kcal), "conformers", { mirrors: "counted" })).kept;
const populated = (entries: readonly SetEntry[]) => ok(runMeno("populations", entries, "conformers", { temperature: KELVIN }));
/** The same conformers as one molecule of the page, its frames measured as the page does it (./copiesWatch). */
function held(entries: readonly SetEntry[], more: Partial<Molecule3D> = {}): Molecule3D {
  const [e, ...rest] = entries;
  const counts = entries.map((x) => x.degeneracy ?? 1);
  const m = {
    id: 1,
    at: { x: 0, y: 0 },
    atoms: e.atoms.map((a, i) => ({ ...a, x: e.xyz[3 * i], y: e.xyz[3 * i + 1], z: e.xyz[3 * i + 2] })),
    bonds: e.bonds,
    frames: rest.map((x) => [...x.xyz]),
    energies: entries.map((x) => x.energy!),
    conformerSet: true,
    ...(counts.some((c) => c !== 1) ? { degeneracies: counts } : {}),
    ...more,
  } as Molecule3D;
  copiesMeasured(m.frames!, measuredOf({ atoms: m.atoms, bonds: m.bonds, frames: [frameXyz(m, 0), ...m.frames!] }));
  return withCopiesKnown(m);
}

const PENTANE = [alkane(180, 180), alkane(180, 65), alkane(65, 65), alkane(65, -65)];
const PENTANE_KCAL = [0, 0.6, 1.0, 2.8];

describe("How much a conformer counts beside its energy", () => {
  it("is its count over its symmetry number, by the one its energy holds already", () => {
    // (pentane's four, 1/2 : 2/1 : 2/2 : 1/1)
    const pentane = [{ count: 1, symmetryNumber: 2 }, { count: 2, symmetryNumber: 1 }, { count: 2, symmetryNumber: 2 }, { count: 1, symmetryNumber: 1 }];
    expect(weightsOf(pentane)).toEqual([0.5, 2, 1, 1]);
    expect(formsOf(pentane)).toEqual([1, 4, 2, 2]);
    // (a chair, D3d, 1/6; a twist-boat, D2, its two hands 2/4)
    expect(formsOf([{ count: 1, symmetryNumber: 6 }, { count: 2, symmetryNumber: 4 }])).toEqual([1, 3]);
    // (each energy with its own symmetry number in it: nothing more to count than the hands)
    expect(weightsOf(pentane.map((f) => ({ ...f, held: f.symmetryNumber })))).toEqual([1, 2, 2, 1]);
    expect(weightsOf(pentane.map((f) => ({ ...f, held: "its own" as const })))).toEqual([1, 2, 2, 1]);
    // (one of them not told: none is counted, never some by theirs and some without)
    expect(weightsOf([{ count: 2, symmetryNumber: 2 }, { count: 1 }])).toEqual([2, 1]);
    expect(formsOf([{ count: 2, symmetryNumber: 2 }, { count: 4 }])).toEqual([1, 2]);
    expect(formsOf([])).toEqual([]);
  });
});

describe("The shares of conformers, by hand at 298.15 K", () => {
  // (pentane tt, tg, g+g+, g+g-: 0.5, 2 x 0.363246, 0.184929, 0.008861, of 1.420283)
  const cases: [string, Shape[], number[], number[], number[]][] = [
    ["pentane", PENTANE, PENTANE_KCAL, [1, 4, 2, 2], [35.2, 51.2, 13.0, 0.6]],
    // (anti 1/2, gauche 2/2: 1 : 2 as ever; exp(-0.9 / RT) = 0.218925)
    ["butane", [butane(180), butane(65)], [0, 0.9], [1, 2], [69.5, 30.5]],
    // (the same; exp(-1.1 / RT) = 0.156205)
    ["1,2-dichloroethane", [dichloroethane(180), dichloroethane(65)], [0, 1.1], [1, 2], [76.2, 23.8]],
    // (1/6 to 2/4 x 0.184929 at 1 kcal/mol, an energy invented so that the lesser is seen)
    ["cyclohexane's chair and twist-boat", [ring(chairOver), ring(twistOver)], [0, 1.0], [1, 3], [64.3, 35.7]],
    // (hexane's ten, 0.6 kcal/mol for each gauche turn: 27 forms, of a sum of 5.146225 by the chain's one)
    [
      "hexane",
      [alkane(180, 180, 180), alkane(180, 180, 65), alkane(180, 65, 180), alkane(180, 65, 65), alkane(180, 65, -65), alkane(65, 180, 65), alkane(65, 180, -65), alkane(65, 65, 65), alkane(65, 65, -65), alkane(65, -65, 65)],
      [0, 0.6, 0.6, 1.2, 1.2, 1.2, 1.2, 1.8, 1.8, 1.8],
      [1, 4, 2, 4, 4, 2, 2, 2, 4, 2],
      [19.4, 28.2, 14.1, 10.3, 10.3, 5.1, 5.1, 1.9, 3.7, 1.9],
    ],
  ];
  it.each(cases)("%s: the chip, the table and Populations alike", (_, shapes, kcal, alike, shares) => {
    const kept = countedIn(shapes, kcal);
    expect(kept).toHaveLength(shapes.length);
    const out = populated(kept);
    expect(percent(out.shares)).toEqual(shares);
    const m = held(kept);
    expect(percent(sharesOf(m))).toEqual(shares);
    const rows = tableRows([m], "conformers");
    expect(percent(rows.map((r) => r.share!))).toEqual(shares);
    expect(rows.map((r) => r.degeneracy)).toEqual(alike);
  });

  it("propane-1,3-diol's 25 conformers stand for the 81 ways its four bonds can be turned", () => {
    // (three ways about each of O-C, C-C, C-C, C-O; turned end for end and mirrored, 25 are left: the straight one, one of 81; four laid
    //  on themselves by turning, four by a mirror or a centre, two each; sixteen by neither, four each: 1 + 8 + 8 + 64)
    const [ways, all] = [[180, 65, -65], [] as Shape[]];
    for (const a of ways) for (const c of ways) for (const d of ways) for (const e of ways) all.push(diol(a, c, d, e));
    const kept = countedIn(all, all.map(() => 0));
    const alike = tableRows([held(kept)], "conformers").map((r) => r.degeneracy!);
    expect([...alike].sort((p, q) => p - q)).toEqual([1, ...Array(8).fill(2), ...Array(16).fill(4)]);
    // (all of one energy: each 81st part, as many times as it has forms)
    populated(kept).shares!.forEach((x, k) => expect(x).toBeCloseTo(alike[k] / 81, 10));
  });

  it("both hands kept, each an entry: the two of a pair together are what they are counted in as one", () => {
    // (tt, tg and its mirror image, g+g+ and its, g+g-)
    const two = [PENTANE[0], PENTANE[1], reflected(PENTANE[1]), PENTANE[2], reflected(PENTANE[2]), PENTANE[3]];
    const kept = ok(runMeno("duplicates", conformers(two, [0, 0.6, 0.6, 1, 1, 2.8]), "conformers")).kept;
    expect(kept.map((e) => e.degeneracy)).toEqual(Array(6).fill(undefined));
    const s = populated(kept).shares!;
    expect(percent([s[0], s[1] + s[2], s[3] + s[4], s[5]])).toEqual([35.2, 51.2, 13.0, 0.6]);
    expect(s[1]).toBeCloseTo(s[2], 12);
    expect(percent(sharesOf(held(kept)))).toEqual([35.2, 25.6, 25.6, 6.5, 6.5, 0.6]);
    // (each beside the others in whole numbers, a tg twice what the straight chain is)
    expect(tableRows([held(kept)], "conformers").map((r) => r.degeneracy)).toEqual([1, 2, 2, 1, 1, 2]);
  });
});

describe("What an energy has in it already is not counted again", () => {
  /** A free energy at 298.15 K of `e`, `eh` as its program gave it, with the symmetry number it says it used. */
  const free = (e: SetEntry, eh: number, symmetryNumber?: number): SetEntry => ({
    ...e,
    properties: {
      ...e.properties,
      "thermo.free-energy": { value: eh, unit: "Eh", at: { geometry: geometryKey(e.xyz), kelvin: KELVIN, atm: 1 }, by: { program: "P", method: "M", ...(symmetryNumber ? { symmetryNumber } : {}) }, status: "computed" } as Property,
    },
  });
  const kept = countedIn(PENTANE, PENTANE_KCAL);
  const own = [2, 1, 2, 1];

  it("a free energy worked out with each conformer's own symmetry number, or with none, gives the same shares", () => {
    // (a rotational entropy with R ln s taken off it: G higher by RT ln s, 0.410679 kcal/mol where s is 2)
    const without = kept.map((e, k) => free(e, PENTANE_KCAL[k] * KCAL, 1));
    const with_ = kept.map((e, k) => free(e, (PENTANE_KCAL[k] + RT * Math.log(own[k])) * KCAL, own[k]));
    for (const entries of [without, with_]) {
      const out = populated(entries);
      expect(percent(out.shares)).toEqual([35.2, 51.2, 13.0, 0.6]);
      expect(out.said).toBe("1 compound at 298.15 K, from free energies (G)");
    }
  });

  it("one that took too few, or one for all, is put right by the same rule", () => {
    // (the program found 1 for the g+g+ form, whose own is 2)
    const mixed = kept.map((e, k) => free(e, (PENTANE_KCAL[k] + (k === 0 ? RT * Math.log(2) : 0)) * KCAL, k === 0 ? 2 : 1));
    expect(percent(populated(mixed).shares)).toEqual([35.2, 51.2, 13.0, 0.6]);
  });

  it("one that does not say which it used is taken as holding each conformer's own - nothing changed - and that is said", () => {
    const out = populated(kept.map((e, k) => free(e, PENTANE_KCAL[k] * KCAL)));
    // (1 : 2 : 2 : 1 of the hands alone: 1, 0.726492, 0.369858, 0.008861 of 2.105211)
    expect(percent(out.shares)).toEqual([47.5, 34.5, 17.6, 0.4]);
    expect(out.said).toBe("1 compound at 298.15 K, from free energies (G) · G's symmetry number not stated: taken as each conformer's own");
    // (nothing to say where no conformer has a symmetry of its own)
    const plain = populated(kept.slice(1, 2).concat(kept.slice(3)).map((e, k) => free(e, k * KCAL)));
    expect(plain.said).not.toContain("symmetry");
  });

  it("Ensemble energy takes the same sum: -RT ln of what each counts by exp(-G/RT)", () => {
    // (0.5 + 2 x 0.363246 + 0.184929 + 0.008861 = 1.420283: -0.592485 x ln 1.420283 = -0.207873 kcal/mol)
    const without = kept.map((e, k) => free(e, PENTANE_KCAL[k] * KCAL, 1));
    const with_ = kept.map((e, k) => free(e, (PENTANE_KCAL[k] + RT * Math.log(own[k])) * KCAL, own[k]));
    for (const entries of [without, with_]) {
      const out = ensembleSet(entries, "conformers", { property: "thermo.free-energy", as: "G-ens" });
      if (!out.ok) throw new Error(out.said);
      expect((out.kept[0].properties!["G-ens"].value as number) / KCAL).toBeCloseTo(-0.207873, 5);
      // (worked by, and never left on what it gives)
      expect(Object.keys(out.kept[0].properties!)).not.toContain("symmetry-number");
    }
  });

  it("an enthalpy has no symmetry number in it, whatever its program used beside it for the entropy", () => {
    // (R ln s is the entropy's alone: the same 1.420283 as of energies without it, -0.207873 kcal/mol)
    const entries = kept.map((e, k) => {
      const { "thermo.free-energy": g, ...rest } = free(e, PENTANE_KCAL[k] * KCAL, own[k]).properties!;
      return { ...e, properties: { ...rest, "thermo.enthalpy": g } };
    });
    const out = ensembleSet(entries, "conformers", { property: "thermo.enthalpy", as: "H-ens" });
    if (!out.ok) throw new Error(out.said);
    expect((out.kept[0].properties!["H-ens"].value as number) / KCAL).toBeCloseTo(-0.207873, 5);
  });
});

describe("A molecule that maps onto itself in more than 1,000 ways", () => {
  // (tri-tert-butylphosphine, 1,296 ways: its propeller, of three turns, at 0, and one group turned otherwise, of one, at 0.6 kcal/mol:
  //  1/3 to 0.363246, 0.333333 / 0.696579 = 47.9%; uncounted, 1 to 0.363246 would be 73.4%)
  const two = conformers([triButylPhosphine(20, 20, 20), triButylPhosphine(20, 20, 50)], [0, 0.6]);

  it("has its conformers' symmetry counted as any other, on the page, in its table and in a step, and nothing said of it", () => {
    const m = held(two);
    expect(m.symmetryNumbers).toEqual([3, 1]);
    expect(percent(sharesOf(m))).toEqual([47.9, 52.1]);
    expect(tableRows([m], "conformers").map((r) => r.degeneracy)).toEqual([1, 3]);
    const out = populated(two);
    expect(percent(out.shares)).toEqual([47.9, 52.1]);
    expect(out.said).toBe("1 compound at 298.15 K, from energies");
  });
});

describe("What a plugin is told of each conformer's forms", () => {
  it("how many there are beside the others of its compound - pentane's 1, 4, 2 and 2 - each compound by itself", () => {
    const one = countedIn(PENTANE, PENTANE_KCAL);
    expect(formsGiven(one)).toEqual([1, 4, 2, 2]);
    // (not measured yet: measured here. No mirror images counted in: by their symmetry alone)
    expect(formsGiven(conformers(PENTANE, PENTANE_KCAL))).toEqual([1, 2, 1, 2]);
    const both = [one[1], { ...conformers([ring(chairOver)], [0])[0], compound: 1 }, one[0], { ...conformers([ring(twistOver)], [0])[0], compound: 1 }];
    expect(formsGiven(both)).toEqual([4, 2, 1, 3]);
  });

  it("a search's own count as it gave it", () => {
    const own = conformers(PENTANE, PENTANE_KCAL).map((e, k) => ({ ...e, degeneracy: [2, 8, 4, 4][k], countsFrom: "search" as const }));
    expect(formsGiven(own)).toEqual([2, 8, 4, 4]);
  });
});

describe("Where symmetry is not counted", () => {
  const kept = countedIn(PENTANE, PENTANE_KCAL);

  it("a count a search gave stands as it is, in its shares and in the table", () => {
    // (a search that counted 1, 4, 2 and 2 of them alike itself: those by the energies, no symmetry over them)
    const own = kept.map((e, k) => ({ ...e, degeneracy: [1, 4, 2, 2][k], countsFrom: "search" as const, symmetryNumber: undefined }));
    expect(percent(populated(own).shares)).toEqual([35.2, 51.2, 13.0, 0.6]);
    expect(percent(populated(own.map((e, k) => ({ ...e, symmetryNumber: [2, 1, 2, 1][k] }))).shares)).toEqual([35.2, 51.2, 13.0, 0.6]);
    const m = held(own, { countsFrom: "search" });
    expect(m.symmetryNumbers).toBeUndefined();
    expect(percent(sharesOf(m))).toEqual([35.2, 51.2, 13.0, 0.6]);
    // (nor by a symmetry number that came beside it)
    expect(percent(sharesOf({ ...m, symmetryNumbers: [2, 1, 2, 1] }))).toEqual([35.2, 51.2, 13.0, 0.6]);
    // (its own numbers, not made the smallest)
    const twice = held(own, { countsFrom: "search", degeneracies: [2, 8, 4, 4] });
    expect(tableRows([twice], "conformers").map((r) => r.degeneracy)).toEqual([2, 8, 4, 4]);
  });

  it("nor is a share given before it is measured: none, never one that is changed after", () => {
    const m = held(kept);
    expect(sharesOf({ ...m, symmetryNumbers: undefined })).toBeUndefined();
    // (numbers of other frames than its own are none)
    expect(sharesOf({ ...m, symmetryNumbers: [2, 1, 2] })).toBeUndefined();
    expect(withCopiesKnown({ ...m, symmetryNumbers: [2, 1, 2] }).symmetryNumbers).toEqual([2, 1, 2, 1]);
    // (but one conformer alone, all there is of its compound)
    expect(sharesOf({ ...m, frames: undefined, energies: [0], degeneracies: undefined, symmetryNumbers: undefined })).toEqual([1]);
  });

  it("a column of counts comes only where it tells conformers apart", () => {
    const alike = held(conformers([PENTANE[1], reflected(PENTANE[1]), PENTANE[3]], [0, 0, 1]));
    expect(alike.symmetryNumbers).toEqual([1, 1, 1]);
    expect(tableRows([alike], "conformers").map((r) => r.degeneracy)).toEqual([undefined, undefined, undefined]);
  });
});

describe("A conformer's symmetry number goes with it, and with no other geometry", () => {
  const out = ok(runMeno("duplicates", conformers(PENTANE, PENTANE_KCAL), "conformers", { mirrors: "counted" }));
  const [m] = resultsOf(out, "duplicates").molecules;

  it("from Remove duplicates on, in the set it leaves, a part of it and a set chosen of its table", () => {
    expect(m).toMatchObject({ symmetryNumbers: [2, 1, 2, 1], degeneracies: [1, 2, 2, 1] });
    expect(m.countsFrom).toBeUndefined();
    const entries = setEntries([{ ...m, id: 1, at: { x: 0, y: 0 } }], "conformers");
    expect(entries.map((e) => e.symmetryNumber)).toEqual([2, 1, 2, 1]);
    const part = resultsOf(ok(runMeno("energy-window", entries, "conformers", { window: 0.8 })), "energy-window");
    expect([part.molecules[0].symmetryNumbers, part.rest[0].symmetryNumbers]).toEqual([[2, 1], [2, 1]]);
    expect(framesMolecule({ ...m, id: 1, at: { x: 0, y: 0 } }, [0, 3]).symmetryNumbers).toEqual([2, 1]);
  });

  it("and one a search counted itself is measured for none, there or after", () => {
    const own = conformers(PENTANE, PENTANE_KCAL).map((e, k) => ({ ...e, degeneracy: [1, 4, 2, 2][k], countsFrom: "search" as const }));
    const [kept] = resultsOf(ok(runMeno("duplicates", own, "conformers")), "duplicates").molecules;
    expect(kept).toMatchObject({ degeneracies: [1, 4, 2, 2], countsFrom: "search" });
    expect(kept.symmetryNumbers).toBeUndefined();
    expect(percent(sharesOf(kept))).toEqual([35.2, 51.2, 13.0, 0.6]);
    expect(framesMolecule({ ...kept, id: 1, at: { x: 0, y: 0 } }, [0, 3])).toMatchObject({ degeneracies: [1, 2], countsFrom: "search" });
  });

  it("but not where a step moved it: measured anew", () => {
    const [e] = out.kept as SetEntry[];
    const moved = [...e.xyz];
    moved[3] += 0.05;
    const job = (xyz: readonly number[]) => ({ schema: 1, program: "P", method: "M", atoms: e.atoms.map((a) => a.el), frames: [[...xyz]], energies: [-1] });
    const [still, elsewhere] = [workedOf("energy", e, job(e.xyz), ["r 1"]), workedOf("optimise", e, job(moved), ["r 1"])];
    if (isFailure(still) || isFailure(elsewhere)) throw new Error("not done");
    expect([still.symmetryNumber, elsewhere.symmetryNumber]).toEqual([2, undefined]);
  });

  it("nor on what is made of it by hand, or joined of several", () => {
    const on = { ...m, id: 1, at: { x: 0, y: 0 }, countsFrom: "search" as const };
    const both = joined([on, { ...on, id: 2 }]);
    if ("why" in both) throw new Error(String(both.why));
    for (const made of [editedCopy(on, 1, placesOf(on, 1), undefined, { x: 0, y: 0 }), both.set]) expect([made.symmetryNumbers, made.countsFrom]).toEqual([undefined, undefined]);
  });
});

it("neopentane beside pentane's straight chain, two isomers of one formula: a sixth as much, of one energy", () => {
  // (T, 12, and C2v, 2: 1/12 to 1/2)
  expect(measuredOf({ atoms: neopentane().atoms, bonds: neopentane().bonds, frames: [neopentane().xyz.flat()] }).symmetry).toEqual([12]);
  expect(formsOf([{ symmetryNumber: 12 }, { symmetryNumber: 2 }])).toEqual([1, 6]);
});
