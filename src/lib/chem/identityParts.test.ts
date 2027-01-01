import { measured } from "../../testing/timeouts";
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { identity, ownPlace, unitsOf, waysAt, type GivenPlace, type IdentityInput } from "./identity";

// What a configuration given sets is asked of its own molecule alone (`ownPlace`): the answer is that of the whole, whatever stands
// beside it - a like molecule, its mirror image, a salt's ions - and takes no longer for it.

const input = (smiles: string) => smilesInput(smiles) as IdentityInput;
const places = (g: IdentityInput): GivenPlace[] => [
  ...g.atoms.flatMap((a, at) => (a.tetra ? [{ kind: "centre" as const, at }] : [])),
  ...g.bonds.flatMap((b, at) => (b.stereo ? [{ kind: "bond" as const, at }] : [])),
  ...(g.axes ?? []).map((_, at) => ({ kind: "axis" as const, at })),
  ...(g.cumulated ?? []).map((_, at) => ({ kind: "cumulated" as const, at })),
];
/** As asked of the whole: the structure written with the place turned over, and as it is. */
const ofTheWhole = (g: IdentityInput, place: GivenPlace) => {
  const [as, turned] = waysAt(g, place);
  return identity(as).text !== identity(turned).text;
};

const MOLECULES = [
  "C[C@H](O)CC",
  "C[C@@H](O)CC",
  "C[C@H](C)[C@@H](O)C",
  "C[C@@H](O)[C@@H](O)C",
  "C/C=C/C",
  "C/C=C\\C",
  "CC(/C)=C/C",
  "C[C@@H](N)C(=O)O",
  "C[C@H]([NH3+])C(=O)[O-]",
  "C1C[C@@H](C)CC[C@@H]1C",
  "[Na+]",
  "[Cl-]",
  "O[C@H](F)[C@@H](F)O",
];

describe("what a configuration sets, asked of its own molecule", () => {
  it("answers as the whole does, for each molecule beside each other and beside itself", { timeout: measured(1000) }, () => {
    let asked = 0;
    for (const a of MOLECULES)
      for (const b of MOLECULES) {
        const g = input(`${a}.${b}`);
        const unit = unitsOf(g);
        for (const place of places(g)) {
          expect([a, b, place, unit(place)]).toEqual([a, b, place, ofTheWhole(g, place)]);
          asked++;
        }
      }
    expect(asked).toBeGreaterThan(300);
  });

  it("gives each place's molecule alone, and the place in it", () => {
    const g = input("[Na+].C[C@H](O)CC.C/C=C/C.C[C@H](O)CC");
    const of = ownPlace(g);
    for (const place of places(g)) {
      const { own, place: at } = of(place)!;
      expect(own.atoms.length).toBe(place.kind === "centre" ? 5 : 4);
      const there = "at" in at ? at.at : -1;
      if (place.kind === "centre") expect(own.atoms[there].tetra?.volume).toBe(g.atoms[place.at].tetra?.volume);
      else expect(own.bonds[there].stereo?.cis).toBe(g.bonds[place.at].stereo?.cis);
    }
  });

  it("asks centres of a group of the whole: an AND group may hold centres of two molecules", () => {
    const g = input("C[C@H](O)CC.C[C@H](N)CC");
    const [p, q] = g.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
    const grouped = { ...g, groups: [{ kind: "and" as const, atoms: [p, q] }] } as unknown as IdentityInput;
    expect(ownPlace(grouped)({ kind: "centre", at: p })!.own).toBe(grouped);
  });
});
