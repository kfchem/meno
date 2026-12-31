/** A property is found by the name a chemist types, in every step that reads one by its name (lib/nodes/names). */
import { describe, expect, it } from "vitest";
import { boundGroups } from "../../../../lib/boundOptions";
import type { Property } from "../../../../lib/entry";
import type { OptionValues } from "../../../../lib/options";
import { restraintsTable } from "../../../../lib/steps/restraints";
import { OWN_NUMBERING } from "../../../../lib/steps/numbering";
import type { Unit } from "../../../../lib/units";
import { ATOMS_FROM_1, type Table } from "../../../../lib/table";
import type { Molecule3D } from "../store/types";
import { addedSet } from "./addStep";
import type { ConvergedHow } from "./converged";
import { convergedAt } from "./convergedSaid";
import { setEntries, type SetEntry } from "./entries";
import { heldRows } from "./heldRows";
import { runMeno, runMenoDrawn, runMenoPair, type Outcome } from "./meno";
import { PATH_PAIR, pairEntries } from "./pairs";
import { SET_ASIDE } from "./setAside";
import { measuredSet, modeOnAtomsSet, torsionsSet } from "./structureSteps";
import "../../../../testing/runsThere";

const text = (value: string): Property => ({ value, unit: "none", status: "computed" });
const num = (value: number, unit: Unit | "none" = "none"): Property => ({ value, unit, status: "computed" });

/** Hydrogen peroxide in 3D - a torsion of its own, 0-1-2-3 -, molecule `id`, with `properties`. */
const peroxide = (id: number, properties: Record<string, Property>): Molecule3D => ({
  id,
  at: { x: 0, y: 0 },
  atoms: [
    { el: "H", x: -0.3, y: 0.9, z: 0 },
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "O", x: 1.45, y: 0, z: 0 },
    { el: "H", x: 1.75, y: -0.3, z: 0.85 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 2, a2: 3, order: 1 },
  ],
  properties: [properties],
});
/** One entry for each set of properties. */
const set = (...each: Record<string, Property>[]): SetEntry[] => setEntries(each.map((p, i) => peroxide(i + 1, p)), "molecules");

/** Which of its entries a step kept, by their molecules, and why the others were not; and its line. */
function came(out: Outcome): { kept: unknown[]; aside: string[]; said: string } {
  if (!out.ok || out.holds === "structures") throw new Error(out.said);
  return { kept: out.kept.map((e) => e.from), aside: out.aside.map((e) => String(e.properties?.[SET_ASIDE]?.value ?? e.failed?.why ?? "")), said: out.said };
}
const line = (out: Outcome) => (out.ok ? "ran" : out.said);
const pair = (kind: Parameters<typeof runMenoPair>[0], a: SetEntry[], b: SetEntry[], o: OptionValues) => runMenoPair(kind, { entries: a, holds: "molecules" }, { entries: b, holds: "molecules" }, o);

const LIKE_TWO = '"Mw" may be mw or MW: write it as one of them is';

describe("Rank", () => {
  const three = () => set({ mw: num(300) }, { mw: num(100) }, { mw: num(200) });
  const by = (property: string, entries = three()) => runMeno("rank", entries, "molecules", { property, keep: 1, within: "all" });
  it("by MW behind Descriptors, which keep it as mw: ranked by it, each place said by the name the entries hold, and what was read on its line", () => {
    const out = came(by("MW"));
    expect(out.kept).toEqual([2]);
    expect(out.aside.sort()).toEqual(["ranked 2 of 3 by mw, lowest first; the first 1 kept", "ranked 3 of 3 by mw, lowest first; the first 1 kept"]);
    expect(out.said).toBe("1 of 3 entries kept \u00b7 rest 2 \u00b7 MW read as mw");
  });
  it("by the name as it stands: as before, nothing said of it", () => {
    expect(came(by("mw")).said).toBe("1 of 3 entries kept \u00b7 rest 2");
  });
  it("by a head of several words, and a name of the entries' own whatever its capitals", () => {
    expect(came(by("h-bond donors", set({ hbd: num(2) }, { hbd: num(1) }))).kept).toEqual([2]);
    expect(came(by("yield", set({ Yield: num(2) }, { Yield: num(1) }))).kept).toEqual([2]);
  });
  it("asks which, in a Filter's words, where a name fits two alike - and takes the one written as it is", () => {
    const two = set({ mw: num(2), MW: num(1) }, { mw: num(1), MW: num(2) });
    expect(line(by("Mw", two))).toBe(LIKE_TWO);
    expect(line(runMeno("filter", two, "molecules", { conditions: "Mw < 2" }))).toBe(LIKE_TWO);
    expect([came(by("mw", two)).kept, came(by("MW", two)).kept]).toEqual([[2], [1]]);
  });
  it("sets aside an entry that lacks it where others have it, by the entries' name", () => {
    const out = came(by("MW", set({ mw: num(3) }, {}, { mw: num(1) })));
    expect(out.kept).toEqual([3]);
    expect(out.aside).toContain("it has no mw");
  });
  it("says of a name none has what it said before", () => {
    expect(came(by("MW", set({}, {}))).aside).toEqual(["it has no MW", "it has no MW"]);
  });
});

describe("the groups of a step, each value of a property", () => {
  const paths = () => set({ path: text("a") }, { path: text("b") }, { path: text("a") });
  const O = { within: "each value", groupBy: "Path" };
  it("Rank", () => {
    const es = set({ path: text("a"), k: num(2) }, { path: text("b"), k: num(3) }, { path: text("a"), k: num(1) });
    const out = came(runMeno("rank", es, "molecules", { ...O, property: "K", keep: 1 }));
    expect(out.kept.sort()).toEqual([2, 3]);
    expect(out.said).toContain("K read as k, Path read as path");
  });
  it("Duplicates, of molecules in 3D and of structures drawn", () => {
    const out = came(runMeno("duplicates", paths(), "molecules", O));
    expect(out.kept).toEqual([1, 2]);
    expect(out.said).toContain("Path read as path");
    const drawn = [0, 1].map((place) => ({ place, drawn: { atoms: [{ id: 1, x: 0, y: 0, el: "C" }], bonds: [] }, record: { properties: { path: text("a") } } }));
    const flat = runMenoDrawn("duplicates", drawn as unknown as Parameters<typeof runMenoDrawn>[1], O);
    expect(flat.ok && [flat.kept.length, flat.aside.length]).toEqual([1, 1]);
  });
  it("Energy window", () => {
    const es = setEntries([1, 2].map((id) => ({ ...peroxide(id, { path: text("a") }), energies: [id === 1 ? -1 : -0.5] })), "molecules");
    const out = came(runMeno("energy-window", es, "molecules", { ...O, window: 3 }));
    expect(out.kept).toEqual([1]);
    expect(out.said).toContain("Path read as path");
  });
  it("Ensemble energy, and the value it is of", () => {
    const es = setEntries([1, 2].map((id) => peroxide(id, { path: text("a") })), "molecules");
    const g = (e: SetEntry, v: number): SetEntry => ({ ...e, properties: { ...e.properties, "g-dft": { ...num(v, "kcal/mol"), at: { geometry: "x", kelvin: 298.15 }, by: { method: "m" } } } });
    const o = { ...O, as: "G-ens" };
    const [typed, exact] = ["G-DFT", "g-dft"].map((property) => runMeno("ensemble", [g(es[0], 0), g(es[1], 1)], "molecules", { ...o, property }));
    expect(came(typed).kept).toEqual([1]);
    expect(came(typed).said).toContain("G-DFT read as g-dft");
    if (typed.ok && exact.ok && typed.holds !== "structures" && exact.holds !== "structures") expect(typed.kept[0].properties).toEqual(exact.kept[0].properties);
  });
});

describe("two inputs matched on a property", () => {
  const a = () => set({ species: text("s1") }, { species: text("s2") });
  const b = () => set({ species: text("s2") }, { species: text("s1") });
  it.each([
    ["rebond", { pairs: "property" }],
    ["compare-bonding", { reference: "property" }],
    ["compare-torsions", { reference: "property" }],
    ["atom-map", { reference: "property", moleculesAre: "each", referenceIs: "each", bonds: "same" }],
  ] as const)("%s finds it, and gives what it gives by the name as it stands", (kind, o) => {
    const [typed, exact] = ["Species", "species"].map((property) => pair(kind, a(), b(), { ...o, property }));
    expect(typed).toEqual({ ...exact, said: `${exact.said} \u00b7 Species read as species` });
    expect(came(exact).kept.length + came(exact).aside.length).toBeGreaterThan(0);
    expect(line(pair(kind, set({ mw: text("1"), MW: text("2") }), b(), { ...o, property: "Mw" }))).toBe(LIKE_TWO);
  });
  it("Merge keeps one of each", () => {
    const out = came(pair("merge", a(), b(), { keep: "one", property: "Species" }));
    expect(out.kept).toEqual([1, 2]);
    expect(out.aside[0]).toContain("the same species as");
  });
  it("Compare bonding writes its reference's value of it", () => {
    const out = pair("compare-bonding", a().slice(0, 1), b(), { reference: "each", writes: "is", from: "Species" });
    expect(out.ok && out.holds !== "structures" && out.kept[0].properties?.is?.value).toBe("s2");
  });
  it("Path search pairs its ends, how each was paired by the entries' name", () => {
    const [typed, exact] = ["Species", "species"].map((name) => pairEntries(a(), b(), "property", name, PATH_PAIR));
    expect(typed).toEqual(exact);
    expect(JSON.stringify(typed)).toContain("matched on species");
    expect(pairEntries(set({ mw: text("1"), MW: text("2") }), b(), "property", "Mw", PATH_PAIR)).toEqual({ why: LIKE_TWO });
  });
  it("Barrier, and the free energy it is of", () => {
    // (as Frequencies leaves a saddle point and a minimum: how each converged, and its imaginary frequencies)
    const at = (v: number, how: ConvergedHow, imaginary: number[]): SetEntry[] =>
      set({ species: text("s1"), "g-dft": { ...num(v, "kcal/mol"), by: { method: "m", symmetryNumber: 1 } } }).map((e) => ({ ...e, imaginary, converged: convergedAt(how, e.xyz) }));
    const of = (free: string, property: string) => pair("barrier", at(20, "saddle point optimisation", [-500]), at(5, "optimisation", []), { energy: "G", free, pairs: "property", property });
    const [typed, exact] = [of("G-DFT", "Species"), of("g-dft", "species")];
    expect(came(exact)).toMatchObject({ kept: [1], aside: [] });
    expect(typed).toEqual({ ...exact, said: `${exact.said} \u00b7 G-DFT read as g-dft, Species read as species` });
  });
});

describe("Join", () => {
  const onto = () => set({ path: text("p1") });
  const from = () => set({ path: text("p1"), mw: num(34) });
  const put = (carry: string) => pair("join", onto(), from(), { on: "Path", carry });
  it("puts a value on under the name the entries hold, never a second one beside it", () => {
    const out = put("MW");
    expect(out.ok && out.holds !== "structures" && Object.keys(out.kept[0].properties ?? {}).sort()).toEqual(["mw", "path"]);
    expect(out.said).toContain("Path read as path, MW read as mw");
  });
  it("puts it on under another name where one is given", () => {
    const out = put("MW as weight");
    expect(out.ok && out.holds !== "structures" && out.kept[0].properties?.weight?.value).toBe(34);
  });
  it("refuses one put on twice, however each is written", () => {
    expect(line(put("MW; mw"))).toBe('"mw" is put on twice');
  });
});

describe("the other steps", () => {
  it("Add sums a value by the name typed", () => {
    const e = set({})[0];
    const geometry = { at: { geometry: "x" } };
    const es = [{ ...e, properties: { a1: { ...num(1, "kcal/mol"), ...geometry }, b1: { ...num(2, "kcal/mol"), ...geometry } } }];
    const [typed, exact] = ["A1; B1", "a1; b1"].map((parts) => addedSet(es, "molecules", { parts, as: "sum" }));
    expect(typed).toEqual({ ...exact, said: `${exact.said} \u00b7 A1 read as a1, B1 read as b1` });
  });
  it("Restraints names each row by the entries' own", () => {
    const out = runMeno("restraints", set({ species: text("s1") }), "molecules", { on: "Species", coordination: false, fixed: "1, 2" });
    expect(out.said).toContain("Species read as species");
    expect(out.ok && out.holds !== "structures" && JSON.stringify(out.tables)).toMatch(/"species"/);
  });
  it("Torsion restraints: whose rows, its reference, and the strength taken from a property", () => {
    const es = () => set({ species: text("s1"), k: num(5, "kcal/mol/rad2") });
    const v = (on: string, property: string) => ({ on, torsions: "reference", reference: "property", property, at: "own" });
    const [typed, exact] = [torsionsSet(es(), es(), "molecules", v("Species", "Species"), { strength: "K" }), torsionsSet(es(), es(), "molecules", v("species", "species"), { strength: "k" })];
    expect(exact.ok).toBe(true);
    expect(typed).toEqual({ ...exact, said: `${exact.said} \u00b7 Species read as species, K read as k` });
  });
  it("a table of restraints read from a file holds the molecules its rows name", () => {
    const rows = restraintsTable([{ for: "s1", on: "Species", numbering: OWN_NUMBERING, why: "typed", restraint: { kind: "distance", atoms: [0, 1], value: 1, strength: 10 } }] as unknown as Parameters<typeof restraintsTable>[0], []);
    const doc = { sets: [{ id: 1, table: rows }], steps: [], wires: [{ from: { set: 1 }, to: { step: 2, port: "restraints" } }], molecules3d: [] } as unknown as Parameters<typeof heldRows>[0];
    const held = heldRows(doc, 2, set({ species: text("s1") }), ["distance"], "Meno");
    expect(held && "each" in held && held.each[0]).toMatchObject({ rows: [{ atoms: [0, 1] }] });
  });
  it("an option taken from a property", () => {
    const o = [{ id: "charge", label: "Charge", type: "number", default: 0 }] as const;
    const props = [{ q: num(1) }, { q: num(2) }, {}] as Record<string, Property>[];
    const out = boundGroups(o, { charge: 0 }, { charge: "Q" }, (i) => props[i], [0, 1, 2]);
    expect(out.groups.map((g) => g.values.charge)).toEqual([1, 2]);
    expect(out.refused).toEqual([{ entry: 2, why: "It has no q to take its charge from" }]);
    expect(boundGroups(o, { charge: 0 }, { charge: "Mw" }, () => ({ mw: num(1), MW: num(2) }), [0]).refused).toEqual([{ entry: 0, why: LIKE_TWO }]);
  });
  it("Measure and Mode on atoms find the entry's value a table's rows are matched on", () => {
    const table: Table = { columns: [{ name: "Species", kind: "text" }, { name: "atom 1", kind: "number", atoms: ATOMS_FROM_1 }, { name: "atom 2", kind: "number", atoms: ATOMS_FROM_1 }], rows: [["s1", 1, 2], ["s2", 2, 3]] } as unknown as Table;
    const out = measuredSet(set({ species: text("s1") }), "molecules", "", { table, rows: "Species" });
    expect(out.ok && Object.keys(out.kept[0].properties ?? {}).filter((n) => n !== "species")).toHaveLength(1);
    expect(modeOnAtomsSet(set({ mw: text("1"), MW: text("1") }), "molecules", { reach: 1, table, which: "every", rows: "Species" }).ok).toBe(true);
  });
});
