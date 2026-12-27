import { describe, expect, it } from "vitest";
import { propertyIn, type Property } from "../entry";
import { add } from "./add";
import { ensemble } from "./ensemble";
import { rank } from "./rank";
import { entry, quantity } from "./testEntries";

const by = { program: "Orbitron", method: "wB97X-D", basis: "6-31G(d)", treatment: "quasi-RRHO" };
const g = (v: number, kelvin: number | null = 298.15) => quantity(v, "kcal/mol", by, kelvin == null ? {} : { kelvin, atm: 1 });
const degeneracy = (n: number): Property => ({ value: n, unit: "none", status: "computed" });
const aside = (es: { id: string; status: unknown }[]) => es.map((x) => [x.id, (x.status as { aside: string }).aside]);

describe("Ensemble energy", () => {
  it("is G_min - RT ln Σ g exp(-(G - G_min)/RT) over each group, standing on its lowest - by hand", () => {
    // (298.15 K: RT = 8.314462618 × 298.15 / 4184 = 0.5924849 kcal/mol. G 0 and 1: Σ = 1 + e^(-1/0.5924849) = 1.1849247;
    //  -RT ln 1.1849247 = -0.1005324 kcal/mol. The second twice degenerate: Σ = 1.3698494, -0.1864555)
    const out = ensemble([entry("a1", { g: g(1) }, "a"), entry("a2", { g: g(0) }, "a"), entry("b1", { g: g(0) }, "b"), entry("b2", { g: g(1), degeneracy: degeneracy(2) }, "b")], { property: "g", within: "each group", as: "g-ens" });
    if (!out.ok) throw new Error(out.said);
    expect(out.exits.done.map((e) => e.id)).toEqual(["a2", "b1"]);
    expect(out.exits.done[0].properties["g-ens"].value as number).toBeCloseTo(-0.1005324, 6);
    expect(out.exits.done[1].properties["g-ens"].value as number).toBeCloseTo(-0.1864555, 6);
    expect(aside(out.exits.rest)).toEqual([
      ["a1", "in the ensemble of a2"],
      ["b2", "in the ensemble of b1"],
    ]);
    expect(out.said).toBe("2 ensembles of 4 entries · rest 2 (1: in the ensemble of a2; 1: in the ensemble of b1)");
  });

  it("says what it is: over how many, at what temperature, each member's value as it was", () => {
    const out = ensemble([entry("x", { g: g(0) }), entry("y", { g: g(0.5) })], { property: "g", within: "all", as: "G" });
    if (!out.ok) throw new Error(out.said);
    const p = out.exits.done[0].properties.G;
    expect(p.ensemble).toEqual({ of: 2 });
    expect(p.at).toMatchObject({ kelvin: 298.15, atm: 1 });
    expect(p.by).toEqual({ program: "Orbitron", method: "wB97X-D", basis: "6-31G(d)", treatment: "ensemble, -R T ln Σ g exp(-g/R T), of quasi-RRHO" });
    expect(p.parts).toEqual([
      { property: "g", value: 0, unit: "kcal/mol", at: g(0).at, by },
      { property: "g", value: 0.5, unit: "kcal/mol", at: g(0.5).at, by },
    ]);
  });

  it("keeps an Add's own parts in each member's, one level down", () => {
    const sum: Property = { ...g(0), parts: [{ property: "energy", value: -1, unit: "Eh" }, { property: "thermo.g-correction", value: 0.1, unit: "Eh" }] };
    const out = ensemble([entry("x", { G: sum })], { property: "G", within: "all", as: "G-ens" });
    expect(out.ok && out.exits.done[0].properties["G-ens"].parts?.[0].parts).toEqual(sum.parts);
  });

  it("counts the forms of an ensemble's members once: an ensemble of ensembles is the ensemble of all their members - by hand", () => {
    // (RT = 0.5924849 kcal/mol. a: 0, of two forms, and 1: sum 2 + 0.1849247, G -0.4630752; b: 0.3 alone. The three as one: 2 + 0.1849247 +
    //  0.6026962 = 2.7876209, G -0.6074088. Were a's two forms counted again as it stands for its group, -0.9503055)
    const members = [entry("a1", { g: g(0), degeneracy: degeneracy(2) }, "a"), entry("a2", { g: g(1), degeneracy: degeneracy(1) }, "a"), entry("b1", { g: g(0.3), degeneracy: degeneracy(1) }, "b")];
    const each = ensemble(members, { property: "g", within: "each group", as: "G" });
    if (!each.ok) throw new Error(each.said);
    expect(each.exits.done.map((e) => +(e.properties.G.value as number).toFixed(6))).toEqual([-0.463075, 0.3]);
    const whole = (es: typeof members, property: string) => {
      const out = ensemble(es, { property, within: "all", as: "all" });
      if (!out.ok || !out.exits.done.length) throw new Error(out.said);
      return out.exits.done[0].properties.all.value as number;
    };
    expect(whole(members, "g")).toBeCloseTo(-0.6074088, 6);
    expect(whole(each.exits.done, "G")).toBeCloseTo(-0.6074088, 6);
    // (nor its symmetry: a1 of two turns by a G worked out with 1, its two forms then one, 1 + 0.1849247 + 0.6026962 = 1.7876209)
    const turning = members.map((e, i) => ({ ...e, properties: { ...e.properties, g: { ...e.properties.g, by: { ...by, symmetryNumber: 1 } }, "symmetry-number": degeneracy(i ? 1 : 2) } }));
    const symmetric = ensemble(turning, { property: "g", within: "each group", as: "G" });
    if (!symmetric.ok) throw new Error(symmetric.said);
    expect(whole(turning, "g")).toBeCloseTo(-0.3441660, 6);
    expect(whole(symmetric.exits.done, "G")).toBeCloseTo(-0.3441660, 6);
    // (nor of a sum with an ensemble's value in it, one number added to each: as far up as that)
    const summed = add(each.exits.done, { parts: ["G"], as: "Gs", given: [{ name: "number", value: 1, unit: "kcal/mol" }] });
    if (!summed.ok) throw new Error(summed.said);
    expect(whole(summed.exits.done, "Gs")).toBeCloseTo(1 - 0.6074088, 6);
    // (as a file holds it, too)
    const kept = summed.exits.done.map((e) => ({ ...e, properties: { ...e.properties, Gs: propertyIn(JSON.parse(JSON.stringify(e.properties.Gs)))! } }));
    expect(whole(kept, "Gs")).toBeCloseTo(1 - 0.6074088, 6);
  });

  it("assumes no temperature: a group whose values say none, or differ in it, is set aside whole, saying so", () => {
    const none = ensemble([entry("x", { g: g(0, null) }), entry("y", { g: g(1, null) })], { property: "g", within: "all", as: "G" });
    expect(none.ok && aside(none.exits.rest)).toEqual([
      ["x", "its group's g values do not all say their temperature"],
      ["y", "its group's g values do not all say their temperature"],
    ]);
    const two = ensemble([entry("x", { g: g(0, 298.15) }), entry("y", { g: g(1, 310) })], { property: "g", within: "all", as: "G" });
    expect(two.ok && aside(two.exits.rest)[0][1]).toBe("its group's g values differ in temperature: 298.15 K (x) and 310 K (y), and are not taken together");
    const one = ensemble([entry("x", { g: g(0, null) }), entry("y", { g: g(1) })], { property: "g", within: "all", as: "G" });
    expect(one.ok && aside(one.exits.rest)[0][1]).toBe("its group's g values differ in temperature: not stated (x) and 298.15 K (y), and are not taken together");
  });

  it("never takes together values worked out differently", () => {
    const other = quantity(1, "kcal/mol", { ...by, method: "B3LYP" }, { kelvin: 298.15, atm: 1 });
    const out = ensemble([entry("x", { g: g(0) }), entry("y", { g: other })], { property: "g", within: "all", as: "G" });
    expect(out.ok && aside(out.exits.rest)[0][1]).toBe("its group's g values differ in method: wB97X-D (x) and B3LYP (y), and are not taken together");
  });

  it("carries the members' level, not their count: ensembles of 3 and of 2 at one level are ranked together", () => {
    const out = ensemble(
      [entry("a1", { g: g(0) }, "a"), entry("a2", { g: g(0.4) }, "a"), entry("a3", { g: g(0.9) }, "a"), entry("b1", { g: g(0.2) }, "b"), entry("b2", { g: g(0.3) }, "b")],
      { property: "g", within: "each group", as: "G" },
    );
    if (!out.ok) throw new Error(out.said);
    expect(out.exits.done.map((e) => e.properties.G.ensemble)).toEqual([{ of: 3 }, { of: 2 }]);
    const ranked = rank(out.exits.done, { property: "G", order: "lowest first", keep: 2, within: "all" });
    if (!ranked.ok) throw new Error(ranked.said);
    expect(ranked.exits.kept.map((e) => e.id)).toEqual(["a1", "b1"]);
    expect(ranked.exits.rest).toEqual([]);
  });

  it("and ensembles at two levels are not ranked together, saying how they differ", () => {
    const b3 = (v: number) => quantity(v, "kcal/mol", { ...by, method: "B3LYP" }, { kelvin: 298.15, atm: 1 });
    const out = ensemble([entry("a1", { g: g(0) }, "a"), entry("a2", { g: g(0.4) }, "a"), entry("b1", { g: b3(0.2) }, "b"), entry("b2", { g: b3(0.3) }, "b")], {
      property: "g",
      within: "each group",
      as: "G",
    });
    if (!out.ok) throw new Error(out.said);
    const ranked = rank(out.exits.done, { property: "G", order: "lowest first", keep: 2, within: "all" });
    if (!ranked.ok) throw new Error(ranked.said);
    expect(ranked.exits.kept).toEqual([]);
    expect(aside(ranked.exits.rest)[0][1]).toContain("differ in method: wB97X-D (a1) and B3LYP (b1)");
  });

  it("refuses a degeneracy that is no count - 0, below 0, not a number, not worked out - setting its group aside, never reading it as 1", () => {
    const failed: Property = { value: 2, unit: "none", status: { failed: "not counted" } };
    for (const d of [degeneracy(0), degeneracy(-1), degeneracy(Number.NaN), degeneracy(Number.POSITIVE_INFINITY), failed]) {
      const out = ensemble([entry("x", { g: g(0) }), entry("y", { g: g(0.5), degeneracy: d })], { property: "g", within: "all", as: "G" });
      if (!out.ok) throw new Error(out.said);
      expect(out.exits.done).toEqual([]);
      expect(aside(out.exits.rest)).toEqual([
        ["x", "its group's y has a degeneracy that is not a number above 0"],
        ["y", "its group's y has a degeneracy that is not a number above 0"],
      ]);
    }
  });
});
