import { describe, expect, it, vi } from "vitest";
import { ABBREVIATIONS } from "./abbreviations";
import { placedAbbreviation, unplacedAbbreviation, type WayOut } from "./abbreviationPlace";
import { countedDrawn, overBondedDrawn, writtenElements } from "./molWriter";
import { REAGENTS } from "./reagents";

// A drawing's labels counted (molWriter `countedDrawn`) without being laid out: the engine, which takes long for a large complex, is not asked.

const asked = vi.hoisted(() => ({ layouts: 0 }));
vi.mock("../layout/engine", async (actual) => {
  const engine = await actual<typeof import("../layout/engine")>();
  return { ...engine, layout2D: (...a: Parameters<typeof engine.layout2D>) => (asked.layouts++, engine.layout2D(...a)) };
});

const FORMULAS = ["PPh3", "Cp*", "cod", "K2CO3", "CuSO4", "BF3·OEt2", "Et3N", "CO2Na", "CHPh", "NBoc", "PhHC"];
/** The bonds a label is counted on: none, one on its left, on its right, a double one, two, and one to a metal. What it stands for is read on them. */
const ON: (WayOut | WayOut[] | null)[] = [
  null,
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: -1, y: 0, order: 2 },
  [{ x: -1, y: 0, order: 1 }, { x: 1, y: 0, order: 1 }],
  { x: -1, y: 0, order: 1, to: { el: "Pd" } },
];
/** What is counted of a structure's atoms and bonds: no place, nor the H the engine draws to carry a wedge. */
const chemistry = (s: NonNullable<ReturnType<typeof placedAbbreviation>>, n: number) => ({
  atoms: s.atoms.slice(0, n).map(({ x: _x, y: _y, z: _z, stereoCentre: _s, ...a }) => a),
  bonds: s.bonds.filter((b) => b.a1 < n && b.a2 < n).map(({ a1, a2, order, coordination, endpoints }) => ({ a1, a2, order, coordination, endpoints })),
  attach: s.attach,
});

describe("A label counted", () => {
  it("is the atoms and bonds it is written out as, whatever the label and the bonds it is on, and nothing where it is written out as nothing", () => {
    // (some of each kind: every one laid out here, to be told alike)
    const labels = [...ABBREVIATIONS.filter((_, i) => i % 3 === 0).map((a) => a.label), ...REAGENTS.filter((_, i) => i % 30 === 0).map((r) => r.label), ...FORMULAS];
    const read = ON.map(() => 0);
    for (const label of labels) {
      for (const [k, from] of ON.entries()) {
        const counted = unplacedAbbreviation(label, from);
        const placed = placedAbbreviation(label, from, 1);
        expect(counted == null, label).toBe(placed == null);
        if (!counted || !placed) continue;
        read[k]++;
        const n = counted.atoms.length;
        expect(placed.atoms.slice(n).every((a) => a.el === "H"), label).toBe(true);
        expect(chemistry(counted, n), label).toEqual(chemistry(placed, n));
      }
    }
    // (a reagent's name says nothing on a bond, a CHPh nothing on none)
    expect([read.every((n) => n > labels.length / 2), read[0] < labels.length]).toEqual([true, true]);
    expect(unplacedAbbreviation("Xyz", null)).toBeNull();
  }, 60_000);

  it("is not laid out: Pd(PPh3)4's 77 atoms with none of the engine's time", () => {
    asked.layouts = 0;
    const { atoms } = countedDrawn({ atoms: [{ id: 1, el: "Pd(PPh3)4", x: 0, y: 0 }], bonds: [] });
    // (Pd, and four P with eighteen C each)
    expect(atoms).toHaveLength(77);
    expect(asked.layouts).toBe(0);
    // (nor is one with too many bonds, named by the atom that has them: mesyl's S, on a double bond)
    const crowded = { atoms: [{ id: 1, el: "Ms", x: 0, y: 0 }, { id: 2, el: "C", x: 1.5, y: 0 }], bonds: [{ a: 1, b: 2, order: 2 as const }] };
    expect(overBondedDrawn(crowded).size).toBe(1);
    expect(writtenElements(crowded).get(1)).toBe("S");
    expect(asked.layouts).toBe(0);
    placedAbbreviation("PPh3", null, 1);
    expect(asked.layouts).toBe(1);
  });
});
