import { describe, expect, it } from "vitest";
import type { Molecule3D } from "../store/types";
import { bareOf } from "./hydrogensOneWay.fixtures";
import { hydrogensAddedSaid, withHydrogensOneWay } from "./hydrogensOneWay";
import { protonationOf } from "./protonate";

const added = (m: Molecule3D) => {
  const whole = withHydrogensOneWay(m);
  return whole && hydrogensAddedSaid([whole])!.replace("Hydrogens added: ", "");
};

describe("a molecule without its hydrogens that can take them in one way only", () => {
  // (each formula counted by hand)
  it.each([
    ["toluene", "Cc1ccccc1", "C7H8"],
    ["cyclohexane", "C1CCCCC1", "C6H12"],
    ["isobutane", "CC(C)C", "C4H10"],
    ["propyne", "CC#C", "C3H4"],
    ["ethanol", "CCO", "C2H6O"],
    ["2-propanol", "CC(C)O", "C3H8O"],
    ["2,2,2-trifluoroethanol", "OCC(F)(F)F", "C2H3F3O"],
    ["acetone", "CC(=O)C", "C3H6O"],
    ["benzaldehyde", "O=Cc1ccccc1", "C7H6O"],
    ["anisole", "COc1ccccc1", "C7H8O"],
    ["1,3-benzodioxole", "C1Oc2ccccc2O1", "C7H6O2"],
    ["acetonitrile", "CC#N", "C2H3N"],
    ["ethyl acetate", "CCOC(C)=O", "C4H8O2"],
    ["acetamide", "CC(N)=O", "C2H5NO"],
    ["N,N-dimethylformamide", "CN(C)C=O", "C3H7NO"],
    ["acetanilide", "CC(=O)Nc1ccccc1", "C8H9NO"],
    ["indole", "c1ccc2[nH]ccc2c1", "C8H7N"],
    ["1-methylpyrrole", "Cn1cccc1", "C5H7N"],
    ["thiophene", "c1ccsc1", "C4H4S"],
    ["dimethyl sulfoxide", "CS(C)=O", "C2H6OS"],
    ["chloroform", "ClC(Cl)Cl", "CHCl3", 1.76],
    ["triphenylphosphine", "c1ccccc1P(c1ccccc1)c1ccccc1", "C18H15P"],
    ["triphenylphosphine oxide", "O=P(c1ccccc1)(c1ccccc1)c1ccccc1", "C18H15OP"],
    ["trimethylsilane", "C[SiH](C)C", "C3H10Si", 1.87],
    ["nitrobenzene, its charges given", "O=[N+]([O-])c1ccccc1", "C6H5NO2"],
    ["pyridine N-oxide", "[O-][n+]1ccccc1", "C5H5NO"],
    ["phenyl azide", "[N-]=[N+]=Nc1ccccc1", "C6H5N3"],
    ["methyl isocyanide", "C[N+]#[C-]", "C2H3N"],
    ["urea", "NC(N)=O", "CH4N2O"],
    ["glucose", "OCC1OC(O)C(O)C(O)C1O", "C6H12O6"],
    ["tetramethylammonium", "C[N+](C)(C)C", "C4H12N"],
  ] as [string, string, string, number?][])("%s", async (_name, smiles, formula, length) => {
    const m = await bareOf(1, smiles, { length });
    const before = structuredClone(m);
    expect(added(m)).toBe(formula);
    const whole = withHydrogensOneWay(m)!;
    // (nothing else of it changed: its atoms where they were, its bonds as they came, and it itself as it was)
    expect([whole.atoms.slice(0, m.atoms.length), whole.bonds.slice(0, m.bonds.length), m, whole.hydrogensAdded]).toEqual([before.atoms, before.bonds, before, undefined]);
  });

  it("each hydrogen on the atom that has room for it: toluene's three on its methyl, one on each CH, none on the carbon between", async () => {
    const m = await bareOf(1, "Cc1ccccc1");
    const whole = withHydrogensOneWay(m)!;
    expect(m.atoms.map((_, i) => whole.bonds.filter((b) => b.a1 === i && whole.atoms[b.a2].el === "H").length)).toEqual([3, 0, 1, 1, 1, 1, 1]);
  });

  it("toluene whose file gives its ring's bonds as aromatic, which stay so", async () => {
    const m = await bareOf(1, "Cc1ccccc1");
    const aromatic = { ...m, bonds: m.bonds.map((b) => (b.a1 && b.a2 ? { ...b, order: 4 } : b)) };
    expect(added(aromatic)).toBe("C7H8");
    expect(withHydrogensOneWay(aromatic)!.bonds.map((b) => b.order).sort()).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 4, 4, 4, 4, 4, 4]);
  });
});

describe("a molecule that may take them in two ways or more is given none", () => {
  /** Those with a site, which a step asks about; those with none, refused as they were. */
  it.each([
    ["acetic acid", "CC(=O)O", true],
    ["triethylamine", "CCN(CC)CC", true],
    ["phenol", "Oc1ccccc1", true],
    ["imidazole", "c1c[nH]cn1", true],
    ["pyridine", "c1ccncc1", true],
    ["2-pyridone", "O=c1cccc[nH]1", true],
    ["2-quinolone", "O=C1C=Cc2ccccc2N1", true],
    ["ethanethiol", "CCS", true],
    ["phenyl isocyanate", "O=C=Nc1ccccc1", true],
    ["hydrogen cyanide", "C#N", false],
    ["water", "O", false],
    ["ammonia", "N", true],
    ["formaldehyde, or carbon monoxide", "C=O", false],
    ["succinimide", "O=C1CCC(=O)N1", false],
    ["isatin", "O=C1Nc2ccccc2C1=O", true],
    ["methanesulfinic acid", "CS(=O)O", false],
    ["acetylacetone", "CC(=O)CC(C)=O", false],
    ["malononitrile", "N#CCC#N", false],
    ["nitromethane", "C[N+](=O)[O-]", false],
    ["azobenzene", "c1ccccc1N=Nc1ccccc1", false],
    ["N-vinylacetamide", "CC(=O)NC=C", false],
    ["N-methylmethanesulfonamide", "CS(=O)(=O)NC", false],
    ["phenylboronic acid", "OB(O)c1ccccc1", false],
    ["acetone oxime", "CC(C)=NO", false],
    ["trimethylphosphine", "CP(C)C", false],
    ["benzeneselenol", "[SeH]c1ccccc1", false],
    ["benzyl hydroperoxide", "OOCc1ccccc1", false],
    ["perfluoro-tert-butanol", "OC(C(F)(F)F)(C(F)(F)F)C(F)(F)F", false],
    ["acetone cyanohydrin", "CC(C)(O)C#N", false],
    ["acetylacetone's enol", "CC(O)=CC(C)=O", false],
    ["acetone oxime as a nitrone, its charges given", "CC(C)=[NH+][O-]", false],
    ["N-(methylthio)acetamide", "CC(=O)NSC", false],
    ["1,3-diacetylimidazol-2-ylidene, or its dihydro compound", "CC(=O)N1C=CN(C(C)=O)C1", false],
    ["1,3-dimethylimidazol-2-ylidene", "CN1C=CN(C)[C]1", false],
    ["2-nitropyrrole", "O=[N+]([O-])c1ccc[nH]1", false],
    ["toluene beside a water", "Cc1ccccc1.O", false],
    ["ethoxide", "CC[O-]", false],
    ["tropylium", "c1ccc[cH+]cc1", false],
    ["methyllithium", "[Li]C", false],
  ])("%s", async (_name, smiles, asked) => {
    const m = await bareOf(1, smiles);
    expect([added(m), !!protonationOf(m, null)?.sites.length]).toEqual([null, asked]);
  });

  it("the trityl drawn flat, its middle carbon a cation's or a radical's; out of its plane, triphenylmethane", async () => {
    const trityl = "c1ccccc1C(c1ccccc1)c1ccccc1";
    expect([added(await bareOf(1, trityl, { flat: true })), added(await bareOf(1, trityl))]).toEqual([null, "C19H16"]);
  });

  it("toluene whose bonds' orders are not known, or estimated; with an unpaired electron; whose file calls every bond of its ring single", async () => {
    const m = await bareOf(1, "Cc1ccccc1");
    expect((["unknown", "estimated"] as const).map((bondOrders) => added({ ...m, bondOrders }))).toEqual([null, null]);
    expect(added({ ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, radical: "doublet" as const })) } as Molecule3D)).toBeNull();
    const short = 1.39 / 1.45;
    expect(added({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * short, y: a.y * short })), bonds: m.bonds.map((b) => ({ ...b, order: 1 })) })).toBeNull();
    // (a ring of six alone, as long as cyclohexane's bonds and as short as benzene's)
    expect([added(await bareOf(1, "C1CCCCC1", { length: 1.5 })), added(await bareOf(1, "C1CCCCC1", { length: 1.39 }))]).toEqual(["C6H12", null]);
  });

  it("pyrrole whose file gives its ring's bonds as aromatic: which atom has the hydrogen is not said", async () => {
    const m = await bareOf(1, "c1cc[nH]c1");
    expect([added(m), added({ ...m, bonds: m.bonds.map((b) => ({ ...b, order: 4 })) })]).toEqual(["C4H5N", null]);
  });

  it("one with a carbon of five bonds; one that has its hydrogens, or is marked whole without any; one of several frames", async () => {
    const m = await bareOf(1, "CC(C)(C)C");
    const n = m.atoms.length;
    expect(added({ ...m, atoms: [...m.atoms, { el: "C", x: 0, y: 0, z: 1.5 }], bonds: [...m.bonds, { a1: 1, a2: n, order: 1 }] })).toBeNull();
    expect([added(m), added(withHydrogensOneWay(m)!), added({ ...m, wholeWithoutH: true }), added({ ...m, frames: [m.atoms.flatMap((a) => [a.x, a.y, a.z])] })]).toEqual(["C5H12", null, null, null]);
  });
});

describe("what was added, in one short line", () => {
  it("each formula once, the first three named; nothing, where nothing was", async () => {
    const given = await Promise.all(["Cc1ccccc1", "CCO", "Cc1ccccc1", "CC#N", "CC(C)=O", "C1CCCCC1"].map(async (s, i) => withHydrogensOneWay(await bareOf(i, s))!));
    expect(hydrogensAddedSaid(given.slice(0, 1))).toBe("Hydrogens added: C7H8");
    expect(hydrogensAddedSaid(given.slice(0, 4))).toBe("Hydrogens added: C7H8, C2H6O, C2H3N");
    expect(hydrogensAddedSaid(given)).toBe("Hydrogens added: C7H8, C2H6O, C2H3N and 2 more");
    expect(hydrogensAddedSaid([])).toBeUndefined();
  });
});
