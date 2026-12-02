import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { shuffled } from "../../layout/testdata/shuffled";
import { factsOf } from "./facts";
import type { ChemGraph } from "./graph";

// The sugar unit, the chain, its reducing end and C1 (`Facts.sugars`): known answers worked out by hand from the definition (./sugars),
// each structure written here as its SMILES.

const SMILES = {
  betaGlucose: "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O",
  alphaGlucose: "OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O",
  methylBetaGlucoside: "OC[C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@@H]1O",
  lactose: "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O",
  cellobiose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O",
  maltose: "OC[C@H]1O[C@H](O[C@H]2[C@H](O)[C@@H](O)C(O)O[C@@H]2CO)[C@H](O)[C@@H](O)[C@@H]1O",
  sucrose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@]2([C@H]([C@@H]([C@H](O2)CO)O)O)CO)O)O)O)O",
  adenosine: "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N",
  digitoxin:
    "C[C@]12CC[C@H](O[C@H]6C[C@H](O)[C@H](O[C@H]7C[C@H](O)[C@H](O[C@H]8C[C@H](O)[C@H](O)[C@@H](C)O8)[C@@H](C)O7)[C@@H](C)O6)C[C@H]1CC[C@@H]3[C@@H]2CC[C@@]4(C)[C@]3(O)CC[C@@H]4C5=CC(=O)OC5",
  vitexin: "OC[C@H]1O[C@@H](c2c(O)cc(O)c3c(=O)cc(-c4ccc(O)cc4)oc23)[C@H](O)[C@@H](O)[C@@H]1O",
  erythromycin:
    "CC[C@@H]1[C@@]([C@@H]([C@H](C(=O)[C@@H](C[C@@]([C@@H]([C@H]([C@@H]([C@H](C(=O)O1)C)O[C@H]2C[C@@]([C@H]([C@@H](O2)C)O)(C)OC)C)O[C@H]3[C@@H]([C@H](C[C@H](O3)C)N(C)C)O)(C)O)C)C)O)(C)O",
  methoxyoxane: "COC1CCCCO1",
  spiroketal: "C1CCOC2(C1)CCCCO2",
  benzylidene: "C2(c3ccccc3)OC[C@H]1O[C@H](OC)[C@H](O)[C@@H](O)[C@@H]1O2",
  glucal: "OC[C@H]1OC=C[C@@H](O)[C@@H]1O",
  levoglucosan: "O2C[C@H]1O[C@@H]2[C@H](O)[C@@H](O)[C@@H]1O",
  gluconolactone: "OC[C@H]1OC(=O)[C@H](O)[C@@H](O)[C@@H]1O",
  dimethoxyoxane: "COC1CCCC(OC)O1",
  oxane: "C1CCOCC1",
  cyclohexanol: "OC1CCCCC1",
} as const;

const sugars = (g: ChemGraph) => factsOf(g).sugars;
const of = (name: keyof typeof SMILES) => sugars(fromSmiles(SMILES[name]));

describe("the sugar unit", () => {
  it.each([
    ["betaGlucose", 1],
    ["alphaGlucose", 1],
    ["methylBetaGlucoside", 1],
    ["lactose", 2],
    ["cellobiose", 2],
    ["maltose", 2],
    ["sucrose", 2],
    ["adenosine", 1],
    ["digitoxin", 3],
    ["vitexin", 1],
    ["erythromycin", 2],
  ] as const)("%s holds %i", (name, count) => {
    expect(of(name).units).toHaveLength(count);
  });

  it("sucrose's units are a six-ring and a five-ring", () => {
    expect(of("sucrose").units.map((u) => u.atoms.length).sort()).toEqual([5, 6]);
  });

  // (e) one carbon with an O; (c) a spiro atom; (c) a ring fused on it; (b) a C=C; (c) a bridge; (b) a C=O; (d) both carbons beside the O
  // with one; (d) neither, and no carbon outside; (a)
  it.each(["methoxyoxane", "spiroketal", "benzylidene", "glucal", "levoglucosan", "gluconolactone", "dimethoxyoxane", "oxane", "cyclohexanol"] as const)(
    "%s holds none",
    (name) => {
      expect(of(name).units).toHaveLength(0);
    },
  );

  it("names C1, C5 and the numbering of glucose: from C1 away from the ring O, the ring O last", () => {
    // (atoms of the SMILES: 0 O6, 1 C6, 2 C5, 3 O5, 4 C1, 5 O1, 6 CH3, 7 C2, 8 O2, 9 C3, 10 O3, 11 C4, 12 O4)
    const [u] = of("methylBetaGlucoside").units;
    expect(u.c1).toBe(4);
    expect(u.c5).toBe(2);
    expect(u.o).toBe(3);
    expect(u.atoms).toEqual([4, 7, 9, 11, 2, 3]);
  });

  it("names C1 of a C-glycoside: the ring carbon whose carbon outside carries carbon", () => {
    // (atoms: 0 O6, 1 C6, 2 C5, 3 O5, 4 C1, 5 the aryl carbon)
    const [u] = of("vitexin").units;
    expect(u.c1).toBe(4);
    expect(u.c5).toBe(2);
  });

  it("names C1 of a nucleoside: the ring carbon bound to the base's N", () => {
    const g = fromSmiles(SMILES.adenosine);
    const [u] = sugars(g).units;
    expect(g.atoms[u.c1].el).toBe("C");
    expect(factsOf(g).around[u.c1].some((b) => g.atoms[b].el === "N")).toBe(true);
    expect(u.atoms).toHaveLength(5);
    expect(factsOf(g).around[u.c5].some((b) => !u.atoms.includes(b) && g.atoms[b].el === "C")).toBe(true);
  });
});

describe("the sugar chain", () => {
  it.each([
    ["lactose", [2], true],
    ["cellobiose", [2], true],
    ["maltose", [2], true],
    ["methylBetaGlucoside", [1], true],
    ["sucrose", [2], true],
    ["digitoxin", [3], false],
    ["erythromycin", [1, 1], false],
    ["adenosine", [1], false],
    ["vitexin", [1], false],
  ] as const)("%s: chains of %j units, free %s", (name, sizes, free) => {
    const s = of(name);
    expect(s.chains.map((c) => c.units.length).sort()).toEqual([...sizes]);
    expect(s.chains.every((c) => c.free === free)).toBe(true);
  });

  it("the reducing end of lactose and cellobiose is the glucose: its C1 joined to no unit, its C4 the one joined to", () => {
    for (const name of ["lactose", "cellobiose"] as const) {
      const s = of(name);
      const [chain] = s.chains;
      const reducing = s.units[chain.reducing];
      expect(chain.units[0]).toBe(chain.reducing);
      expect(chain.links).toHaveLength(1);
      expect(chain.links[0].to).toBe(chain.reducing);
      expect(chain.links[0].at).toBe(reducing.atoms[3]);
    }
  });

  it("the reducing end of sucrose is the glucose, its two units joined C1 to C1", () => {
    const s = of("sucrose");
    const [chain] = s.chains;
    expect(s.units[chain.reducing].atoms).toHaveLength(6);
  });

  it("a glycoside's aglycone is the atom its reducing end's C1 is bound to, where it holds a ring", () => {
    const g = fromSmiles(SMILES.adenosine);
    const [chain] = sugars(g).chains;
    expect(chain.aglycone.map((a) => g.atoms[a].el)).toEqual(["N"]);
  });
});

describe("in any order", () => {
  /** Each unit as the SMILES places of C1, C5, the ring O and its atoms in order; each chain as its units' C1s, the reducing end first. */
  const described = (smiles: string, seed: number) => {
    const g0 = fromSmiles(smiles);
    const marked = { ...g0, atoms: g0.atoms.map((a, i) => ({ ...a, place: i })) };
    const g = seed ? shuffled(marked, seed) : marked;
    const place = (i: number) => (g.atoms[i] as unknown as { place: number }).place;
    const s = factsOf(g).sugars;
    const units = s.units.map((u) => `${u.atoms.map(place).join(",")}`).sort();
    const chains = s.chains.map((c) => `${place(s.units[c.reducing].c1)}:${c.units.map((k) => place(s.units[k].c1)).sort((p, q) => p - q).join(",")}:${c.free}`).sort();
    return { units, chains };
  };
  it.each(["lactose", "cellobiose", "maltose", "sucrose", "digitoxin", "erythromycin", "vitexin", "adenosine", "methylBetaGlucoside"] as const)(
    "%s gives the same answers in thirty orders",
    (name) => {
      const own = described(SMILES[name], 0);
      for (let k = 1; k <= 30; k++) expect(described(SMILES[name], k * 7919)).toEqual(own);
    },
  );
});
