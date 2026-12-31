/** What holds of every field alike, each asked through ./field's own type: what a caller may count on whichever is chosen. */
import { describe, expect, it } from "vitest";
import type { FieldMolecule, ForceField, Refused } from "./field";
import { mmff } from "./mmff";
import { angleAt, between, built, made, moleculeOf, scattered } from "./places.fixtures";
import { settled } from "./settle";
import { uff } from "./uff";

const FIELDS: readonly (readonly [string, (m: FieldMolecule) => ForceField | Refused])[] = [
  ["MMFF94", (m) => mmff(m)],
  ["MMFF94s", (m) => mmff(m, { variant: "MMFF94s" })],
  ["UFF", (m) => uff(m)],
];

describe.each(FIELDS)("%s", (name, field) => {
  it("gives its name, and an energy that is the sum of its parts", () => {
    for (const smiles of ["CC(=O)NC", "c1ccsc1", "OCC(F)Cl"]) {
      const molecule = moleculeOf(smiles);
      const [f, x] = [made(field(molecule)), scattered(molecule.atoms.length, 3)];
      expect(f.name).toBe(name);
      const sum = Object.values(f.parts(x)).reduce((s, e) => s + e, 0);
      expect(sum / f.energy(x, new Float64Array(x.length))).toBeCloseTo(1, 12);
    }
  });

  it("is brought to rest by the one minimiser, methanol with a length and an angle a chemist knows it by", () => {
    const { molecule, x } = built([["C"], ["O", 0, 1.5], ["H", 1, 1.1, 0, 120], ["H", 0, 1.2, 1, 109, 2, 40], ["H", 0, 1.2, 1, 109, 2, 160], ["H", 0, 1.2, 1, 109, 2, 280]]);
    const end = settled(made(field(molecule)).energy, x);
    if ("refused" in end) throw new Error(end.refused.join(" "));
    expect(end.why).toBe("arrived");
    expect(Math.abs(between(end.places, 0, 1) - 1.42)).toBeLessThan(0.03);
    expect(Math.abs(angleAt(end.places, 0, 1, 2) - 108)).toBeLessThan(4);
  });

  it("refuses in words, with the atoms they are for", () => {
    const refused = field({ atoms: [...moleculeOf("CB(C)C").atoms, { el: "He" }], bonds: moleculeOf("CB(C)C").bonds });
    if (!("refused" in refused)) throw new Error("made");
    expect(refused.refused.join(" ")).toContain(name.slice(0, 3));
    expect(refused.atoms).toContain(1);
  });
});
