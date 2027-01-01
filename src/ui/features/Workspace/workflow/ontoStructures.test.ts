import { describe, expect, it } from "vitest";
import { COPIES_WHY } from "./copies";
import { geometryKey, type Property } from "../../../../lib/entry";
import { boltzmann } from "../../../../lib/boltzmann";
import { factor } from "../../../../lib/units";
import type { Model } from "../store/types";
import { setMembers, type DrawnEntry, type SetEntry } from "./entries";
import { structureLineage } from "./entriesMade";
import { addMolecule3d, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { resultOf } from "./flow";
import { addSet, addStep, connect } from "./model";
import { runStep, type RunWith } from "./run";
import { IN_3D, NO_3D, ontoStructures } from "./ontoStructures";
import { convergedAt } from "./convergedSaid";
import { namedDrawn } from "../utils/quickAddSmiles";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { alkane, neopentane, type Shape } from "./shapes.fixtures";
import "../../../../testing/runsThere";

// 3D results onto structures (docs/WORKFLOWS.md, *3D results onto structures*): each structure drawn given what the 3D set
// holds made of it, by its lasting id alone.

const KCAL = factor("Eh", "kcal/mol");
const EMPTY: Model = { atoms: [], bonds: [] };

/** A structure drawn, at `place`, its lasting id `id` (none where not given). */
const row = (place: number, id?: string, drawn: Model = EMPTY): DrawnEntry => ({ place, drawn, ...(id ? { record: { id, of: `of-${id}` } } : {}) });
/** A structure drawn as a chain of `els`, each the next's neighbour by a single bond, its hydrogens left to its valence. */
const chain = (els: string[]): Model => ({
  atoms: els.map((el, i) => ({ id: i + 1, el, x: i * 1.3, y: i % 2 ? 0.75 : 0, r: 0.9 })) as Model["atoms"],
  bonds: els.slice(1).map((_, i) => ({ id: 100 + i, a: i + 1, b: i + 2, order: 1 as const })),
});
const PROPANOL = ["C", "C", "C", "O"];
const ETHANOL = ["C", "C", "O"];

/** A conformer `number` of compound `compound`, made of the structure `of`, its elements `els`, `kcal` above -100 Eh. */
function conformer(of: string, compound: number, number: number, els: string[], kcal: number, extra: Partial<SetEntry> = {}): SetEntry {
  // (a free energy given: at this conformer's own geometry)
  const xyz = els.flatMap((_, i) => [i, number, 0]);
  const free = extra.properties?.["thermo.free-energy"];
  const properties = free ? { properties: { "thermo.free-energy": { ...free, at: { ...free.at!, geometry: geometryKey(xyz) } } } } : {};
  return {
    compound,
    number,
    atoms: els.map((el, i) => ({ el, x: i, y: number, z: 0 })) as SetEntry["atoms"],
    bonds: [],
    xyz: els.flatMap((_, i) => [i, number, 0]),
    energy: -100 + kcal / KCAL,
    madeOf: [structureLineage(of)],
    calc: { readers: [], program: "tightbind", method: "TB2" } as SetEntry["calc"],
    ...extra,
    ...properties,
  };
}
/** A free energy, as a Frequencies step gives one. */
const g = (kcal: number, kelvin = 298.15): { properties: Record<string, Property> } => ({
  properties: { "thermo.free-energy": { value: -100 + kcal / KCAL, unit: "Eh", status: "computed", at: { geometry: "", kelvin }, by: { program: "tightbind", method: "TB2" } } },
});

const C3H8O = ["C", "C", "C", "O", "H", "H", "H", "H", "H", "H", "H", "H"];
const C2H6O = ["C", "C", "O", "H", "H", "H", "H", "H", "H"];

const valueOf = (out: ReturnType<typeof ontoStructures>, k: number, name: string) => (out.ok ? out.kept[k].record?.properties?.[name] : undefined);

describe("3D results onto structures", () => {
  it("gives each structure its conformers in the set, by its lasting id - how many, its lowest E, and its state - the structures as they came", () => {
    const rows = [row(0, "a"), row(1, "b")];
    const out = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 1), conformer("a", 0, 2, C3H8O, 0), conformer("b", 1, 1, C3H8O, 0.5)], 298.15);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.kept.map((r) => r.place)).toEqual([0, 1]);
    expect(out.aside).toEqual([]);
    expect([valueOf(out, 0, IN_3D.conformers)?.value, valueOf(out, 1, IN_3D.conformers)?.value]).toEqual([2, 1]);
    expect(valueOf(out, 0, IN_3D.state)?.value).toBe("finished");
    // (its lowest, as that conformer's energy is: in hartrees, by what worked it out)
    expect(valueOf(out, 0, IN_3D.eMin)).toMatchObject({ value: -100, unit: "Eh", status: "computed", by: { program: "tightbind", method: "TB2" } });
    // (what the record said before is kept)
    expect(out.kept[0].record).toMatchObject({ id: "a", of: "of-a" });
  });

  it("shares among the structures of one formula and charge alone, each conformer weighed as Populations weighs it - never across formulas", () => {
    // (two isomers, C3H8O, and ethanol, C2H6O: each formula's shares its own)
    const rows = [row(0, "a"), row(1, "b"), row(2, "c")];
    const entries = [conformer("a", 0, 1, C3H8O, 0), conformer("a", 0, 2, C3H8O, 1), conformer("b", 1, 1, C3H8O, 0.5), conformer("c", 2, 1, C2H6O, 30)];
    const out = ontoStructures(rows, entries, 298.15);
    const w = boltzmann([0, 1, 0.5].map((k) => -100 + k / KCAL), 298.15);
    expect(valueOf(out, 0, IN_3D.share)?.value).toBeCloseTo(w[0] + w[1], 12);
    expect(valueOf(out, 1, IN_3D.share)?.value).toBeCloseTo(w[2], 12);
    // (ethanol, alone in its formula, all of its own: never weighed against the others, 30 kcal/mol up or not)
    expect(valueOf(out, 2, IN_3D.share)?.value).toBe(1);
    // (a value of its conformers together: at its lowest one's geometry and the temperature, by what worked out its energies, over its own two)
    expect(valueOf(out, 0, IN_3D.share)).toMatchObject({ unit: "none", status: "computed", at: { geometry: geometryKey(entries[0].xyz), kelvin: 298.15 }, by: { program: "tightbind", method: "TB2" }, ensemble: { of: 2 } });
    expect(out.ok && out.said).toMatch(/shares at 298.15 K among the isomers of each formula \(2 formulas\), from electronic energies/);
  });

  it("shares only where the isomers' energies come from one calculation, and weighs their free energies only where all were worked out alike", () => {
    const rows = [row(0, "a"), row(1, "b")];
    const quanta = { calc: { readers: [], program: "quanta", method: "TB1" } as SetEntry["calc"] };
    // (each structure's conformers of one calculation, but not the two structures': no share, for either, saying why)
    // (copies of one conformer among one's: no share of either isomer, saying why)
    const copied = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0), { ...conformer("b", 1, 1, C3H8O, 0), mayHoldCopies: true }], 298.15);
    if (!copied.ok) throw new Error(copied.said);
    expect(JSON.stringify(copied.kept.map((r) => r.record?.properties?.["share among isomers"]))).toContain(COPIES_WHY);
    const mixed = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0), conformer("b", 1, 1, C3H8O, 0, quanta)], 298.15);
    for (const k of [0, 1]) expect(valueOf(mixed, k, IN_3D.share)?.status).toMatchObject({ failed: expect.stringMatching(/^its isomers' energies come from different calculations/) });
    // (their free energies of two methods: weighed by their electronic energies, of one calculation, said so)
    const otherG = { properties: { "thermo.free-energy": { ...g(0).properties["thermo.free-energy"], by: { program: "quanta", method: "TB1" } } } };
    const byE = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0, g(5)), conformer("b", 1, 1, C3H8O, 1, otherG)], 298.15);
    const w = boltzmann([0, 1].map((k) => -100 + k / KCAL), 298.15);
    expect(valueOf(byE, 0, IN_3D.share)?.value).toBeCloseTo(w[0], 12);
    expect(byE.ok && byE.said).toMatch(/from electronic energies \(not free energies: its isomers' differ in /);
  });

  it("writes its values first on each record, the share first of them, then what the record said before", () => {
    const rows = [{ ...row(0, "a"), record: { id: "a", of: "of-a", properties: { nll: { value: 12, unit: "none", status: "computed" } as Property } } }];
    const out = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0)], 298.15);
    expect(Object.keys(out.ok ? out.kept[0].record!.properties! : {})).toEqual([IN_3D.share, IN_3D.conformers, IN_3D.eMin, IN_3D.gMin, IN_3D.state, "nll"]);
  });

  it("weighs each conformer by its degeneracy, where each has one, and by G where each has one alike", () => {
    const rows = [row(0, "a"), row(1, "b")];
    const deg = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0, { degeneracy: 1 }), conformer("b", 1, 1, C3H8O, 0, { degeneracy: 3 })], 298.15);
    expect(valueOf(deg, 1, IN_3D.share)?.value).toBeCloseTo(0.75, 12);
    // (two isomers of one energy: neopentane, which lies on itself in 12 ways, and pentane's straight chain, in 2 - 1/12 to 1/2, 1 to 6)
    const of = (s: Shape): Partial<SetEntry> => ({ atoms: s.atoms.map((a, i) => ({ ...a, x: s.xyz[i][0], y: s.xyz[i][1], z: s.xyz[i][2] })), bonds: s.bonds, xyz: s.xyz.flat() });
    const turned = ontoStructures(rows, [conformer("a", 0, 1, [], 0, of(neopentane())), conformer("b", 1, 1, [], 0, of(alkane(180, 180)))], 298.15);
    expect([valueOf(turned, 0, IN_3D.share)?.value, valueOf(turned, 1, IN_3D.share)?.value].map((x) => +(x as number).toFixed(6))).toEqual([0.142857, 0.857143]);
    // (one a search counted, one counted by hands: two counts that are not of one kind, neither taken)
    const mixed = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0, { degeneracy: 1 }), conformer("b", 1, 1, C3H8O, 0, { degeneracy: 3, countsFrom: "search" })], 298.15);
    expect(valueOf(mixed, 1, IN_3D.share)?.value).toBeCloseTo(0.5, 12);
    // (by G: the electronic energies one way, the free energies the other)
    const free = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0, g(2)), conformer("b", 1, 1, C3H8O, 2, g(0))], 298.15);
    expect(valueOf(free, 1, IN_3D.share)?.value).toBeGreaterThan(0.9);
    expect(free.ok && free.said).toMatch(/from free energies/);
    // (weighed by free energies of another program than the energies': its share by that one's)
    const quantaG = (kcal: number) => ({ properties: { "thermo.free-energy": { ...g(kcal).properties["thermo.free-energy"], by: { program: "quanta", method: "TB1" } } } });
    const byG = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0, quantaG(2)), conformer("b", 1, 1, C3H8O, 2, quantaG(0))], 298.15);
    expect(valueOf(byG, 0, IN_3D.share)).toMatchObject({ by: { program: "quanta", method: "TB1" } });
  });

  it("gives G min where each finished conformer has a G worked out alike - else why not, never a number", () => {
    const rows = [row(0, "a"), row(1, "b"), row(2, "c")];
    const out = ontoStructures(
      rows,
      [
        conformer("a", 0, 1, C3H8O, 0, g(3)),
        conformer("a", 0, 2, C3H8O, 1, g(2)),
        conformer("b", 1, 1, C3H8O, 0, g(1)),
        conformer("b", 1, 2, C3H8O, 1),
        conformer("c", 2, 1, C2H6O, 0, g(1)),
        conformer("c", 2, 2, C2H6O, 1, g(1, 400)),
      ],
      298.15,
    );
    expect(valueOf(out, 0, IN_3D.gMin)).toMatchObject({ value: -100 + 2 / KCAL, unit: "Eh", status: "computed" });
    expect(valueOf(out, 1, IN_3D.gMin)).toMatchObject({ status: { failed: "its conformer #2 has no free energy" } });
    expect(valueOf(out, 2, IN_3D.gMin)?.status).toMatchObject({ failed: expect.stringMatching(/^its conformers' free energies differ in /) });
  });

  it("gives E min of the finished alone, where they come from one calculation; and says how many did not finish", () => {
    const rows = [row(0, "a"), row(1, "b"), row(2, "c")];
    const out = ontoStructures(
      rows,
      [
        conformer("a", 0, 1, C3H8O, -5, { failed: { kind: "not-converged", why: "SCF did not converge" } }),
        conformer("a", 0, 2, C3H8O, 0),
        conformer("b", 1, 1, C3H8O, 0, { failed: { kind: "failed", why: "x" } }),
        conformer("c", 2, 1, C2H6O, 0),
        conformer("c", 2, 2, C2H6O, 1, { calc: { readers: [], program: "quanta", method: "TB1" } as SetEntry["calc"] }),
      ],
      298.15,
    );
    expect(valueOf(out, 0, IN_3D.state)?.value).toBe("1 of 2 conformers not finished");
    expect(valueOf(out, 0, IN_3D.eMin)?.value).toBe(-100);
    // (none finished: no E, no share - said in its place)
    expect(valueOf(out, 1, IN_3D.state)?.value).toMatch(/^none of its 1 conformer finished: /);
    expect(valueOf(out, 1, IN_3D.eMin)).toMatchObject({ value: "", unit: "Eh", status: { notApplicable: "none of its conformers finished" } });
    expect(valueOf(out, 1, IN_3D.gMin)).toMatchObject({ status: { notApplicable: "none of its conformers finished" } });
    expect(valueOf(out, 1, IN_3D.share)).toMatchObject({ status: { notApplicable: "none of its conformers finished" } });
    expect(valueOf(out, 2, IN_3D.eMin)?.status).toMatchObject({ failed: expect.stringMatching(/^its conformers' energies come from different calculations/) });
  });

  it("refuses shares where a conformer of the isomers is no minimum, naming it", () => {
    const out = ontoStructures([row(0, "a"), row(1, "b")], [conformer("a", 0, 1, C3H8O, 0), conformer("b", 1, 1, C3H8O, 0, { imaginary: [-120] })], 298.15);
    expect(valueOf(out, 0, IN_3D.share)?.status).toMatchObject({ failed: expect.stringMatching(/no minimum/) });
    expect(valueOf(out, 1, IN_3D.share)?.status).toMatchObject({ failed: expect.stringMatching(/no minimum/) });
  });

  it("leaves one optimised with atoms held out of E min and G min, counted - every one held, why in their place - and refuses the shares, as Populations does", () => {
    const held = (e: SetEntry): SetEntry => ({ ...e, converged: convergedAt("optimisation with atoms held", e.xyz, [0]) });
    const free = (e: SetEntry): SetEntry => ({ ...e, converged: convergedAt("optimisation", e.xyz) });
    const rows = [row(0, "a"), row(1, "b"), row(2, "c")];
    const out = ontoStructures(
      rows,
      [
        free(conformer("a", 0, 1, C3H8O, 1, g(1))),
        // (held, lower in E than #1, with no G)
        held(conformer("a", 0, 2, C3H8O, -3)),
        held(conformer("b", 1, 1, C3H8O, 0, g(0))),
        held(conformer("c", 2, 1, C3H8O, 2)),
        held(conformer("c", 2, 2, C3H8O, 3)),
      ],
      298.15,
    );
    // (a's E min and G min its free conformer's - never the held one's lower E, nor "no free energy" for the held one)
    expect(valueOf(out, 0, IN_3D.eMin)).toMatchObject({ value: -100 + 1 / KCAL, status: "computed" });
    expect(valueOf(out, 0, IN_3D.gMin)).toMatchObject({ value: -100 + 1 / KCAL, status: "computed" });
    // (counted and finished as they are)
    expect(valueOf(out, 0, IN_3D.conformers)?.value).toBe(2);
    expect(valueOf(out, 0, IN_3D.state)?.value).toBe("finished");
    // (every one held: why, in their place - its G too)
    const one = "its one finished conformer, #1, was optimised with atoms held where they stood: no stationary point - optimise it free first";
    expect(valueOf(out, 1, IN_3D.eMin)).toMatchObject({ value: "", unit: "Eh", status: { failed: one } });
    expect(valueOf(out, 1, IN_3D.gMin)).toMatchObject({ value: "", unit: "Eh", status: { failed: one } });
    expect(valueOf(out, 2, IN_3D.eMin)?.status).toEqual({ failed: "its finished conformers, #1, #2, were all optimised with atoms held where they stood: no stationary point - optimise them free first" });
    // (the isomers' shares refused, the held ones named)
    for (const k of [0, 1, 2]) expect(valueOf(out, k, IN_3D.share)?.status).toMatchObject({ failed: expect.stringMatching(/^a #2: optimised with atom 1 held where it stood: .*; c #2: /) });
    expect(out.ok && out.said).toContain("4 conformers optimised with atoms held left out of E min and G min");
  });

  it("refuses the shares of a formula where a structure drawn of it has no conformer finished, naming it - one worked out alone never stands at all of it", () => {
    // (1-propanol worked out, 2-propanol - its isomer, drawn - with none in the set, then with none finished; ethanol alone in its formula)
    const rows = [row(0, "a", chain(PROPANOL)), row(1, "b", chain(["C", "C", "O", "C"])), row(2, "c", chain(ETHANOL))];
    const one = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0), conformer("c", 2, 1, C2H6O, 0)], 298.15);
    const why = "structure 2, of its formula and charge, has no conformer finished: a share among them would leave it out";
    expect(valueOf(one, 0, IN_3D.share)).toMatchObject({ value: "", status: { failed: why } });
    expect(valueOf(one, 2, IN_3D.share)?.value).toBe(1);
    // (its own values stand: its E min, its state)
    expect(valueOf(one, 0, IN_3D.eMin)?.value).toBe(-100);
    const unfinished = ontoStructures(rows, [conformer("a", 0, 1, C3H8O, 0), conformer("b", 1, 1, C3H8O, 0, { failed: { kind: "failed", why: "x" } })], 298.15);
    expect(valueOf(unfinished, 0, IN_3D.share)?.status).toEqual({ failed: why });
    // (two missing, both named)
    const three = [...rows.slice(0, 2), row(2, "d", chain(["C", "O", "C", "C"]))];
    expect(valueOf(ontoStructures(three, [conformer("a", 0, 1, C3H8O, 0)], 298.15), 0, IN_3D.share)?.status).toEqual({
      failed: "structure 2, structure 3, of its formula and charge, have no conformer finished: a share among them would leave them out",
    });
    // (each finished: shared as before)
    expect(valueOf(ontoStructures(rows.slice(0, 2), [conformer("a", 0, 1, C3H8O, 0), conformer("b", 1, 1, C3H8O, 0)], 298.15), 0, IN_3D.share)?.value).toBeCloseTo(0.5, 12);
  });

  it("finds an isomer drawn whose ligands are bound to a metal by the middle of a ring or a C=C, or typed as such: a middle is no atom", () => {
    const share = (one: Model, other: Model) =>
      valueOf(ontoStructures([row(0, "a", one), row(1, "b", other)], [conformer("a", 0, 1, ["Fe", "C"], 0)], 298.15), 0, IN_3D.share)?.status;
    const refused = { failed: expect.stringMatching(/^structure 2, of its formula and charge/) };
    // (diallylnickel to its two middles, and an isomer by plain bonds alone, C6H10Ni too)
    const diallyl = namedDrawn("Ni(allyl)2");
    expect(diallyl.atoms.filter((a) => a.el === "*")).toHaveLength(2);
    const plain = drawnFromSmiles("[Ni]=C1CCCCC1");
    expect(share(diallyl, plain)).toMatchObject(refused);
    expect(share(plain, diallyl)).toMatchObject(refused);
    // (each typed on its metal, and an isomer of it by plain bonds: C10H15, C5H5, C3H5 and C8H12)
    const typed = (el: string, label: string): Model => ({ atoms: [{ id: 1, el, x: 0, y: 0, r: 0.9 }, { id: 2, el: label, x: 1.8, y: 0, r: 0.9 }] as Model["atoms"], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] });
    for (const [el, label, isomer] of [["Fe", "Cp*", "[Fe]CC1=C(C)C(C)C(C)=C1C"], ["Fe", "Cp", "[Fe]C#CCC=C"], ["Pd", "allyl", "[Pd]C1CC1"], ["Ni", "cod", "[Ni]=C1CCCC=CCC1"]] as const)
      expect([label, share(typed(el, label), drawnFromSmiles(isomer))]).toMatchObject([label, refused]);
    // (an atom said to be any, "*", is no bond's middle: another formula)
    const nickel = plain.atoms.find((a) => a.el === "Ni")!;
    const open: Model = { atoms: [...plain.atoms, { ...nickel, id: 900, el: "*", x: nickel.x - 1.5 }], bonds: [...plain.bonds, { id: 901, a: nickel.id, b: 900, order: 1 }] };
    expect(share(plain, open)).toBe("computed");
  });

  it("reads a structure drawn's formula and charge for it: its hydrogens, its labels drawn out, its charge", () => {
    const share = (drawn: Model, extra: SetEntry[] = []) =>
      valueOf(ontoStructures([row(0, "a", chain(PROPANOL)), row(1, "b", drawn)], [conformer("a", 0, 1, C3H8O, 0), ...extra], 298.15), 0, IN_3D.share)?.status;
    // (propanal, C3H6O: the same heavy atoms, two hydrogens fewer - no isomer of propanol's, so its share stands)
    const propanal = chain(PROPANOL);
    propanal.bonds[2] = { ...propanal.bonds[2], order: 2 };
    expect(share(propanal)).toBe("computed");
    // (ethyl methyl ether drawn with its OMe written as a label: propanol's isomer, so its share is refused)
    const ether: Model = { atoms: [...chain(["C", "C"]).atoms, { id: 3, el: "OMe", x: 2.6, y: 0, r: 0.9 }] as Model["atoms"], bonds: [...chain(["C", "C"]).bonds, { id: 101, a: 2, b: 3, order: 1 }] };
    expect(share(ether)).toMatchObject({ failed: expect.stringMatching(/^structure 2, of its formula and charge/) });
    // (an ethyl cation worked out, an ethyl anion - the same atoms, drawn - with none: no isomer of it, by its charge)
    const ethyl = (charge: number): Model => ({ ...chain(["C", "C"]), atoms: chain(["C", "C"]).atoms.map((a, i) => (i === 1 ? { ...a, charge } : a)) });
    const C2H5 = ["C", "C", "H", "H", "H", "H", "H"];
    const out = ontoStructures([row(0, "a", ethyl(1)), row(1, "b", ethyl(-1))], [conformer("a", 0, 1, C2H5, 0, { charge: 1 })], 298.15);
    expect(valueOf(out, 0, IN_3D.share)?.value).toBe(1);
  });

  it("weighs a cation and a neutral of one formula apart: by formula and charge", () => {
    const out = ontoStructures([row(0, "a"), row(1, "b")], [conformer("a", 0, 1, C3H8O, 0), conformer("b", 1, 1, C3H8O, 5, { charge: 1 })], 298.15);
    expect([valueOf(out, 0, IN_3D.share)?.value, valueOf(out, 1, IN_3D.share)?.value]).toEqual([1, 1]);
    expect(out.ok && out.said).toMatch(/\(2 formulas\)/);
  });

  it("says, where the 3D set names none of the structures, to make it again from them", () => {
    const out = ontoStructures([row(0, "a"), row(1, "b")], [conformer("x", 0, 1, C3H8O, 0)], 298.15);
    expect(out.ok && out.said).toBe("0 of 2 structures with 3D results · 1 conformer made of none of them · the 3D set names none of these structures - make it again from them");
  });

  it("gives nothing to a structure with no lasting id, nor to two that share one - and counts the conformers made of none of them", () => {
    const rows = [row(0), row(1, "d"), row(2, "d"), row(3, "e")];
    const out = ontoStructures(rows, [conformer("d", 0, 1, C3H8O, 0), conformer("x", 1, 1, C3H8O, 0)], 298.15);
    expect(valueOf(out, 0, IN_3D.state)).toMatchObject({ status: { notApplicable: "it has no lasting id to be found by" } });
    expect(valueOf(out, 1, IN_3D.state)).toMatchObject({ status: { notApplicable: "its lasting id is another structure's here too (structure 3)" } });
    expect(valueOf(out, 1, IN_3D.conformers)).toBeUndefined();
    // (one with none in the set: none, said so - its share not 0, but not applicable)
    expect(valueOf(out, 3, IN_3D.state)?.value).toBe(NO_3D);
    expect(valueOf(out, 3, IN_3D.conformers)?.value).toBe(0);
    expect(valueOf(out, 3, IN_3D.share)).toMatchObject({ status: { notApplicable: NO_3D } });
    for (const n of [IN_3D.eMin, IN_3D.gMin]) expect(valueOf(out, 3, n)).toMatchObject({ unit: "Eh", status: { notApplicable: NO_3D } });
    expect(out.ok && out.said).toMatch(/0 of 4 structures with 3D results · 2 conformers made of none of them · 2 structures sharing a lasting id given nothing$/);
  });

  it("refuses a temperature at or below 0 K, and nothing come in", () => {
    expect(ontoStructures([row(0, "a")], [], 0)).toEqual({ ok: false, said: "The temperature must be above 0 K" });
    expect(ontoStructures([], [], 298.15)).toEqual({ ok: false, said: "Nothing comes into Structures" });
  });

  it("runs on the structures wired into Structures and the 3D set wired into 3D results, each structure found by its set's lasting id", () => {
    // (two chains the chemist drew, in a set; and a molecule in 3D made of the first, in a set of its own)
    let doc: WorkspaceDocument = {
      ...emptyWorkspaceDocument(),
      model: {
        atoms: [0, 4].flatMap((y, k) => [
          { id: 1 + 2 * k, x: 0, y, r: 0.9, el: "C" },
          { id: 2 + 2 * k, x: 1.3, y, r: 0.9, el: k ? "N" : "O" },
        ]),
        bonds: [0, 1].map((k) => ({ id: 10 + k, a: 1 + 2 * k, b: 2 + 2 * k, order: 1 as const })),
      },
      nextId: 100,
    };
    doc = addSet(doc, { x0: -2, y0: -2, x1: 4, y1: 6 });
    const structures = doc.sets![0];
    const [first] = setMembers(doc, structures).records.map((r) => r!.id!);
    const molecule: Omit<Molecule3D, "id"> = {
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "O", x: 1.4, y: 0, z: 0 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      at: { x: 40, y: 0 },
      energies: [-115.1],
      madeOf: [structureLineage(first)],
    };
    doc = addMolecule3d(doc, molecule);
    doc = addSet(doc, { x0: 30, y0: -10, x1: 50, y1: 10 });
    const results = doc.sets![1];
    doc = addStep(doc, "onto-structures", 10, 20);
    const step = doc.steps![0].id;
    doc = connect(doc, { set: structures.id }, step, "structures");
    doc = connect(doc, { set: results.id }, step, "results");
    const w: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };
    doc = runStep(doc, step, w);
    expect(doc.steps![0].ran).toMatchObject({ ok: true, said: expect.stringMatching(/^1 of 2 structures with 3D results/) });
    const out = setMembers(doc, resultOf(doc, step)!).records;
    expect(out.map((r) => r?.properties?.[IN_3D.state]?.value)).toEqual(["finished", NO_3D]);
    expect(out[0]?.properties?.[IN_3D.eMin]?.value).toBe(-115.1);
    expect(out[0]?.properties?.[IN_3D.share]?.value).toBe(1);
  });
});
