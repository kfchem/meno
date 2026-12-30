/**
 * A step a plugin does at once that works values out of each entry in 3D
 * (docs/PLUGINS.md, *Values worked out of each entry*; workflow/kinds
 * `givesValues`): *Descriptors* on molecules in 3D and on conformers, as it
 * works on structures drawn. Every entry comes back as it came, with the
 * values its plugin worked out of it among its properties; one it set aside,
 * and one whose bond orders are not known, go out of *Set aside* saying why
 * on themselves. Nothing is taken in part.
 */
import type { Catalogue } from "../../../../lib/plugins/catalogue";
import { CONTRACTS } from "../../../../lib/plugins/declared";
import { useOnline } from "../../../../lib/plugins/online";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** What the plugin was asked - the step, the entries, the options, what the set holds - and what it answers, by the test. */
type Sent = { name?: string; atoms: { el: string; isotope?: number; mass?: number }[]; bonds: { a1: number; a2: number; order: number }[] };
const asked: { step: string; entries: Sent[]; options: Record<string, unknown>; holds: string }[] = [];
let answer: (entries: { atoms: unknown[] }[]) => unknown = (entries) => ({ entries: entries.map(() => ({ properties: { mw: { value: 18.015, unit: "g/mol", method: "its weight" } } })) });

vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  pluginClient: async () => ({
    run: async (step: string, entries: Sent[], options: Record<string, unknown>, holds: string) => {
      asked.push({ step, entries, options, holds });
      return answer(entries);
    },
  }),
}));

/** An entry of this name cannot be made ready for a plugin, for a reason Meno has no rule for. */
const UNREADY = "unready";
vi.mock("../workflow/programs", async (actual) => {
  const real = await actual<typeof import("../workflow/programs")>();
  return {
    ...real,
    pluginEntry: (...given: Parameters<typeof real.pluginEntry>) => {
      if (given[0].name === UNREADY) throw new Error("its bonds name an atom it does not have");
      return real.pluginEntry(...given);
    },
  };
});

import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D } from "./types";
import { useReaders } from "../../../../lib/calc/workers";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { resultOf } from "../workflow/flow";
import { setMembers } from "../workflow/entries";
import { kindInfo } from "../workflow/kinds";
import { readStructures } from "../../../../lib/io/structures";
import type { Component } from "../../../../lib/chem/ccd";
import type { ChemClient } from "../../../../lib/roles/client";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { perceiveOrders } from "../chem/bondOrders";
import { withComponents } from "../utils/completeness";
import "../../../../testing/runsThere";

useReaders.setState({ state: Object.fromEntries(PLUGINS.map((p) => [p.id, "added" as const])), problem: {} });

/** A water in 3D at `x`, as its file left its bond orders where it says so; a conformer set of two frames where `frames` says. */
const water = (id: number, x: number, bondOrders?: Molecule3D["bondOrders"], frames = false): Molecule3D => ({
  id,
  atoms: [
    { el: "O", x, y: 0, z: 0 },
    { el: "H", x, y: 0.76, z: 0.59 },
    { el: "H", x, y: -0.76, z: 0.59 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  at: { x, y: 0 },
  ...(bondOrders ? { bondOrders } : {}),
  ...(frames ? { conformerSet: true as const, frames: [[x, 0, 0.01, x, 0.77, 0.6, x, -0.75, 0.58]], energies: [-76.4, -76.3] } : {}),
});

/** Methylamine's heavy atoms alone at `x`, their bond single, as a MOL file without hydrogens gives them. */
const bare = (id: number, x: number, more: Partial<Molecule3D> = {}): Molecule3D => ({
  id,
  atoms: [
    { el: "C", x, y: 0, z: 0 },
    { el: "N", x: x + 1.47, y: 0, z: 0 },
  ],
  bonds: [{ a1: 0, a2: 1, order: 1 }],
  at: { x, y: 0 },
  ...more,
});

/** A molecule at `x` of these atoms - each its element, or an isotope's mass number before it - and bonds, laid on a ring: where they stand says nothing here. */
const labelled = (id: number, x: number, atoms: string[], bonds: [number, number, number][]): Molecule3D => ({
  id,
  atoms: atoms.map((a, i) => {
    const [, isotope, el] = /^(\d*)([A-Z][a-z]?)$/.exec(a)!;
    const turn = (2 * Math.PI * i) / atoms.length;
    return { el, x: x + 3 * Math.cos(turn), y: 3 * Math.sin(turn), z: 0, ...(isotope ? { isotope: Number(isotope) } : {}) };
  }),
  bonds: bonds.map(([a1, a2, order]) => ({ a1, a2, order })),
  at: { x, y: 0 },
});

/**
 * A PDB entry of a glycylglycine with its hydrogens and a formaldehyde beside
 * it, laid out by hand - a zigzag of 1.5 A bonds - and read as Meno reads a
 * file: every bond single, no order known.
 */
const PEPTIDE: [record: string, name: string, residue: string, seq: number, x: number, y: number, z: number][] = [
  ["ATOM", "N", "GLY", 1, 0, 0, 0],
  ["ATOM", "CA", "GLY", 1, 1.3, 0.75, 0],
  ["ATOM", "C", "GLY", 1, 2.6, 0, 0],
  ["ATOM", "O", "GLY", 1, 2.6, -1.2, 0],
  ["ATOM", "H", "GLY", 1, -0.9, 0.4, 0],
  ["ATOM", "H2", "GLY", 1, -0.3, -0.95, 0],
  ["ATOM", "HA2", "GLY", 1, 1.3, 1.3, 0.95],
  ["ATOM", "HA3", "GLY", 1, 1.3, 1.3, -0.95],
  ["ATOM", "N", "GLY", 2, 3.9, 0.75, 0],
  ["ATOM", "CA", "GLY", 2, 5.2, 0, 0],
  ["ATOM", "C", "GLY", 2, 6.5, 0.75, 0],
  ["ATOM", "O", "GLY", 2, 6.5, 1.95, 0],
  ["ATOM", "OXT", "GLY", 2, 7.8, 0, 0],
  ["ATOM", "H", "GLY", 2, 3.9, 1.75, 0],
  ["ATOM", "HA2", "GLY", 2, 5.2, -0.55, 0.95],
  ["ATOM", "HA3", "GLY", 2, 5.2, -0.55, -0.95],
  ["ATOM", "HXT", "GLY", 2, 8.6, 0.5, 0],
  ["HETATM", "C1", "LIG", 101, 0, 9, 0],
  ["HETATM", "O1", "LIG", 101, 1.2, 9, 0],
  ["HETATM", "H1", "LIG", 101, -0.6, 9.93, 0],
  ["HETATM", "H2", "LIG", 101, -0.6, 8.07, 0],
];
function peptide(id: number, x: number): Molecule3D {
  const lines = PEPTIDE.map(([record, name, residue, seq, ax, ay, az], i) => {
    const line = Array(80).fill(" ");
    const put = (from: number, s: string) => [...s].forEach((c, k) => (line[from - 1 + k] = c));
    put(1, record);
    put(7, String(i + 1).padStart(5));
    put(14, name);
    put(18, residue);
    put(22, "A");
    put(23, String(seq).padStart(4));
    for (const [from, v] of [[31, ax], [39, ay], [47, az]]) put(from, v.toFixed(3).padStart(8));
    put(77, name[0].padStart(2));
    return line.join("");
  });
  const read = readStructures("pdb", "peptide.pdb", [...lines, "END"].join("\n")).molecules3d![0];
  return { ...read, id, at: { x, y: 0 } } as Molecule3D;
}

/** What the dictionary holds of a residue: its atoms by name, and its bonds with their orders. */
const component = (id: string, bonds: [string, string, 1 | 2][]): Component => ({
  id,
  atoms: [...new Set(bonds.flatMap(([a, b]) => [a, b]))].map((name) => ({ name, element: name[0], charge: 0 })),
  bonds: bonds.map(([a, b, order]) => ({ a, b, order })),
});
const GLY = component("GLY", [["N", "CA", 1], ["CA", "C", 1], ["C", "O", 2], ["C", "OXT", 1], ["N", "H", 1], ["N", "H2", 1], ["CA", "HA2", 1], ["CA", "HA3", 1], ["OXT", "HXT", 1]]);
const LIG = component("LIG", [["C1", "O1", 2], ["C1", "H1", 1], ["C1", "H2", 1]]);

/** The entry once its ligand's bond orders are found from its shape, as the app finds them where a plugin that can is added: the plugin's own answer given. */
async function ligandPerceived(m: Molecule3D): Promise<Molecule3D> {
  const doc = createWorkspaceDocument();
  doc.edit("entry", (d) => ({ ...d, molecules3d: [m], nextMolecule3dId: m.id + 1 }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const heavy = writeMolfile3d([{ el: "C", x: 0, y: 9, z: 0 }, { el: "O", x: 1.2, y: 9, z: 0 }], [{ a1: 0, a2: 1, order: 2 }]);
  await perceiveOrders(store, m, { request: async () => ({ perceived: true, molblock: heavy }) } as unknown as ChemClient);
  return store.getState().molecules3d[0];
}

/** A page of waters in 3D, a *Descriptors* step of the plugin's wired to the set that holds them all, run. */
async function ran(molecules: Molecule3D[]) {
  const doc = createWorkspaceDocument();
  doc.edit("waters", (d) => ({ ...d, molecules3d: molecules, nextMolecule3dId: molecules.length + 1 }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const step = st().addStep("descriptors", "sketchkit", 200, 0);
  st().connect({ set: st().addSet({ x0: -5, y0: -5, x1: 5 + 20 * molecules.length, y1: 5 }) }, step);
  await st().runStep(step);
  const of = (exit: string) => {
    const set = resultOf(st(), step, exit);
    return set ? setMembers(st(), set).molecules.map((id) => st().molecules3d.find((m) => m.id === id)!) : [];
  };
  return { step: st().steps.find((s) => s.id === step)!, out: of("out"), rest: of("rest") };
}

/** A molecule called `name`: what comes out is told by it, wherever it was laid. */
const called = (name: string, m: Molecule3D): Molecule3D => ({ ...m, name });
/** Those set aside, each by its name, and why. */
const whys = (rest: Molecule3D[]) => rest.map((m) => [m.name, m.properties?.[0]?.set_aside?.value]);

/** A molecule's properties of its first frame, each value with its unit, and what worked it out. */
const valuesOf = (m: Molecule3D) => Object.fromEntries(Object.entries(m.properties?.[0] ?? {}).map(([name, p]) => [name, [p.value, p.unit, p.status, p.status === "computed" ? p.by : undefined]]));

describe("Descriptors on molecules in 3D", () => {
  beforeEach(() => {
    asked.length = 0;
    answer = (entries) => ({ entries: entries.map(() => ({ properties: { mw: { value: 18.015, unit: "g/mol", method: "its weight" } } })) });
  });

  it("takes molecules in 3D and conformers as well as structures drawn, and gives back what it took", () => {
    const info = kindInfo("descriptors");
    expect([...info.takes]).toEqual(["structures", "molecules", "conformers"]);
    expect([info.gives, info.givesValues, info.others?.[0].gives]).toEqual(["same", true, "same"]);
  });

  it("asks its plugin once, with every entry and what the set holds, and gives each molecule back with the values among its properties", async () => {
    const { step, out, rest } = await ran([water(1, 0), water(2, 20)]);
    expect(asked.map((a) => [a.step, a.holds, a.entries.length, a.entries[0].atoms.length, a.entries[0].bonds.length])).toEqual([["descriptors", "molecules", 2, 3, 2]]);
    expect(out.length).toBe(2);
    expect(rest).toEqual([]);
    // (each value as its plugin said it, computed by that plugin, its version, the program it runs and how)
    expect(valuesOf(out[0])).toEqual({ mw: [18.015, "g/mol", "computed", { plugin: "sketchkit", version: "0.3.0", program: "Sketchkit 2.1", method: "its weight" }] });
    expect(step.ran).toMatchObject({ ok: true, said: "2 of 2 with values" });
    // (the molecules themselves as they came: nothing of their atoms or bonds changed)
    expect(out.map((m) => m.atoms.map((a) => a.el))).toEqual([["O", "H", "H"], ["O", "H", "H"]]);
  });

  it("gives every conformer of a set its own values, the set still a conformer set", async () => {
    const { step, out } = await ran([water(1, 0, undefined, true)]);
    expect(asked[0].holds).toBe("conformers");
    // (a conformer set of two frames: two entries, each given the values of its own)
    expect(asked[0].entries.length).toBe(2);
    expect(out[0].conformerSet).toBe(true);
    expect(out[0].properties?.map((p) => p.mw?.value)).toEqual([18.015, 18.015]);
    expect(step.ran).toMatchObject({ said: "2 of 2 with values" });
  });

  it("gives its plugin how many equal forms of each conformer there are, beside its count as it stands - and of molecules, none", async () => {
    // (water as it is, of two turns, and one O-H drawn out to 1.2 A, of one, its mirror image counted in: 1/2 to 2/1, 1 and 4)
    const m = water(1, 0, undefined, true);
    await ran([{ ...m, frames: [[0, 0, 0, 0, 0.95, 0.73, 0, -0.76, 0.59]], degeneracies: [1, 2] }]);
    const said = (asked[0].entries as unknown as { degeneracy?: number; forms?: number }[]).map((e) => [e.degeneracy, e.forms]);
    expect(said).toEqual([[1, 1], [2, 4]]);
    await ran([water(1, 0)]);
    expect(asked[asked.length - 1]).toMatchObject({ holds: "molecules" });
    expect(asked[asked.length - 1].entries[0]).not.toHaveProperty("forms");
  });

  it("sets aside, by name and before anything is sent, an entry whose bond orders are not known or are estimated", async () => {
    const { step, out, rest } = await ran([water(1, 0), water(2, 20, "unknown"), water(3, 40, "estimated"), water(4, 60, "perceived")]);
    // (two sent, two never sent)
    expect(asked[0].entries.length).toBe(2);
    expect(out.map((m) => m.atoms[0].x)).toEqual([0, 60]);
    expect(rest.map((m) => [m.atoms[0].x, m.properties?.[0]?.set_aside?.value])).toEqual([
      [20, "its bond orders are not known"],
      [40, "its bond orders are estimated from where its atoms stand"],
    ]);
    expect(step.ran).toMatchObject({ said: "2 of 4 with values \u00b7 2 set aside (1: its bond orders are not known; 1: its bond orders are estimated from where its atoms stand)" });
    // (and nothing was worked out of them)
    expect(rest.every((m) => m.properties?.[0]?.mw === undefined)).toBe(true);
  });

  it("sets aside an entry whose hydrogens are not in its file, by name, and gives the others their values", async () => {
    // (one molecule of heavy atoms alone among whole ones: it alone is not described - its hydrogens and so its weight are not known)
    const { step, out, rest } = await ran([called("one", water(1, 0)), called("bare", bare(2, 20)), called("two", water(3, 40)), called("coordinates alone", bare(4, 60, { bondOrders: "unknown" })), called("whole", bare(5, 80, { wholeWithoutH: true }))]);
    expect(asked.map((a) => a.entries.length)).toEqual([3]);
    // (one the chemist has said is whole without any is described as it stands)
    expect(out.map((m) => m.name)).toEqual(["one", "two", "whole"]);
    expect(whys(rest)).toEqual([
      ["bare", "its hydrogens are not in its file"],
      ["coordinates alone", "its bond orders are not known and its hydrogens are not in its file"],
    ]);
    expect(step.ran).toMatchObject({ ok: true, said: "3 of 5 with values \u00b7 2 set aside (1: its hydrogens are not in its file; 1: its bond orders are not known and its hydrogens are not in its file)" });
  });

  it("gives an entry whose hydrogens can go on in one way only its hydrogens, says so, and works its values out with them", async () => {
    // (methanol's two heavy atoms among waters; methylamine's, which may be protonated, set aside as before)
    const methanol = { ...bare(2, 20), atoms: [{ el: "C", x: 20, y: 0, z: 0 }, { el: "O", x: 21.43, y: 0, z: 0 }] };
    const { step, out, rest } = await ran([water(1, 0), methanol, bare(3, 40)]);
    expect((asked[0].entries as { atoms: { el: string }[] }[]).map((e) => e.atoms.map((a) => a.el).join(""))).toEqual(["OHH", "COHHHH"]);
    expect([out.map((m) => m.atoms.length), whys(rest).map(([, why]) => why)]).toEqual([[3, 6], ["its hydrogens are not in its file"]]);
    expect(step.ran).toMatchObject({ ok: true, said: "2 of 3 with values \u00b7 1 set aside (1: its hydrogens are not in its file) \u00b7 Hydrogens added: CH4O" });
  });

  it("sets aside an entry that cannot be made ready for any other reason, with that reason, and never stops for it", async () => {
    const { step, out, rest } = await ran([called("one", water(1, 0)), called(UNREADY, water(2, 20)), called("two", water(3, 40))]);
    expect(asked.map((a) => a.entries.length)).toEqual([2]);
    expect(out.map((m) => m.name)).toEqual(["one", "two"]);
    expect(whys(rest)).toEqual([[UNREADY, "its bonds name an atom it does not have"]]);
    expect(step.ran).toMatchObject({ ok: true, said: "2 of 3 with values \u00b7 1 set aside (1: it could not be made ready)" });
    // (it alone: nothing asked, and the step says which and why)
    asked.length = 0;
    const alone = await ran([called(UNREADY, water(1, 0))]);
    expect(asked).toEqual([]);
    expect(alone.step.ran).toMatchObject({ ok: false, said: "a #1: its bonds name an atom it does not have" });
  });

  it("sets aside a PDB entry whose chains' bond orders are not known, though its ligand's are, and describes it once the dictionary has given them", async () => {
    const read = peptide(2, 20);
    // (read as laid out: the chain's sixteen bonds and the ligand's three, all single)
    expect([read.bonds.length, read.bonds.every((b) => b.order === 1), read.bondOrders]).toEqual([19, true, "unknown"]);
    const perceived = await ligandPerceived(read);
    expect([perceived.bondOrders, perceived.chainOrders]).toEqual(["perceived", undefined]);
    const { molecule: known } = withComponents(read, new Map([["GLY", GLY], ["LIG", LIG]]))!;
    expect([known.bondOrders, known.chainOrders]).toEqual(["dictionary", "dictionary"]);
    const ligandLeft = withComponents(read, new Map([["GLY", GLY]]))!.molecule;
    const ligandOnly = withComponents(read, new Map([["LIG", LIG]]))!.molecule;
    // (the chain from the dictionary; its ligand's estimated from where its atoms stand, whatever was given of it after)
    const guessed: Molecule3D = { ...known, ligandOrders: { 2: "estimated" } };
    // (the chain's given with its hydrogens, as the chemist chose them: known as well)
    const chosen: Molecule3D = { ...known, chainOrders: "chosen" };
    const states = { perceived, known, ligandLeft, ligandOnly, guessed, read, chosen };
    const { step, out, rest } = await ran([called("water", water(1, 0)), ...Object.entries(states).map(([name, m], i) => called(name, { ...m, id: i + 2, at: { x: 20 * (i + 1), y: 0 } }))]);
    expect(out.map((m) => m.name)).toEqual(["water", "known", "chosen"]);
    // (sent with its double bonds: the peptide's carbonyl, the acid's and formaldehyde's)
    expect(asked[0].entries.map((e) => e.bonds.filter((b) => b.order === 2).length)).toEqual([0, 3, 3]);
    expect(whys(rest)).toEqual([
      ["perceived", "the bond orders of its chains are not known"],
      ["ligandLeft", "its bond orders are not known"],
      ["ligandOnly", "the bond orders of its chains are not known"],
      ["guessed", "its bond orders are estimated from where its atoms stand"],
      ["read", "its bond orders are not known"],
    ]);
    expect(step.ran).toMatchObject({ ok: true });
  });

  it("sends each isotope as the atom it is, so that a labelled molecule is weighed as labelled", async () => {
    // (a plugin that sums what it is given: an isotope by its mass, any other atom by its standard atomic weight - so the four known
    //  molar masses, from the masses of 2H (2.014102) and 13C (13.003355) and the standard atomic weights)
    const WEIGHT: Record<string, number> = { H: 1.008, C: 12.011, N: 14.007, O: 15.999, Cl: 35.453 };
    answer = (entries) => ({ entries: (entries as Sent[]).map((e) => ({ properties: { mw: { value: e.atoms.reduce((sum, a) => sum + (a.isotope ? a.mass! : WEIGHT[a.el]), 0), unit: "g/mol" } } })) });
    const ring = [0, 1, 2, 3, 4, 5];
    const { out } = await ran([
      labelled(1, 0, ["2H", "O", "2H"], [[0, 1, 1], [1, 2, 1]]),
      labelled(2, 20, [...ring.map(() => "C"), ...ring.map(() => "2H")], [...ring.map((i): [number, number, number] => [i, (i + 1) % 6, i % 2 ? 1 : 2]), ...ring.map((i): [number, number, number] => [i, i + 6, 1])]),
      labelled(3, 40, ["N", "13C", "O", "N", "H", "H", "H", "H"], [[0, 1, 1], [1, 2, 2], [1, 3, 1], [0, 4, 1], [0, 5, 1], [3, 6, 1], [3, 7, 1]]),
      labelled(4, 60, ["2H", "C", "Cl", "Cl", "Cl"], [[0, 1, 1], [1, 2, 1], [1, 3, 1], [1, 4, 1]]),
    ]);
    const weights = out.map((m) => m.properties?.[0]?.mw?.value as number);
    [20.027, 84.151, 61.048, 120.384].forEach((known, i) => expect(weights[i]).toBeCloseTo(known, 3));
    // (and each comes back labelled as it went)
    expect(out.map((m) => m.atoms.filter((a) => a.isotope).length)).toEqual([2, 6, 1, 1]);
  });

  it("does not run at all where every entry's bond orders are not known, naming the first and counting the rest", async () => {
    const { step, out, rest } = await ran([water(1, 0, "unknown"), water(2, 20, "unknown")]);
    expect(asked).toEqual([]);
    expect([out, rest]).toEqual([[], []]);
    expect(step.ran).toMatchObject({ ok: false, said: "a #1: its bond orders are not known; and 1 more" });
    // (and where none has its hydrogens)
    const none = await ran([bare(1, 0), bare(2, 20)]);
    expect(asked).toEqual([]);
    expect(none.step.ran).toMatchObject({ ok: false, said: "a #1: its hydrogens are not in its file; and 1 more" });
  });

  it("sets aside what its plugin set aside, in its words, and keeps the rest", async () => {
    answer = (entries) => ({ entries: entries.map((_, i) => (i === 1 ? { aside: "it could not be read", kind: "unreadable" } : { properties: { mw: { value: 18.015, unit: "g/mol" } } })) });
    const { step, out, rest } = await ran([water(1, 0), water(2, 20), water(3, 40)]);
    expect(out.map((m) => m.atoms[0].x)).toEqual([0, 40]);
    expect(rest.map((m) => [m.atoms[0].x, m.properties?.[0]?.set_aside?.value])).toEqual([[20, "it could not be read"]]);
    expect(step.ran).toMatchObject({ said: "2 of 3 with values \u00b7 1 set aside (1: unreadable)" });
  });

  it("takes nothing in part: an answer that is not one for each entry, or a value of no unit Meno knows, is none", async () => {
    const none = "It said nothing Meno can take";
    const older = "Sketchkit 0.3.0 does not give what this step asks for: look for a newer version in Settings, Plugins";
    for (const [said, why] of [
      [(entries: { atoms: unknown[] }[]) => ({ entries: entries.slice(1).map(() => ({ properties: { mw: { value: 1, unit: "g/mol" } } })) }), older],
      [() => ({ entries: [{ properties: { mw: { value: 1, unit: "furlongs" } } }, { properties: { mw: { value: 2, unit: "g/mol" } } }] }), none],
      [() => ({ entries: [{ properties: {} }, { properties: { mw: { value: 2, unit: "g/mol" } } }] }), none],
      [() => ({ structures: [{ as: "drawn" }, { as: "drawn" }] }), older],
      [() => ({}), older],
    ] as const) {
      answer = said as typeof answer;
      const { step, out, rest } = await ran([water(1, 0), water(2, 20)]);
      expect(step.ran).toMatchObject({ ok: false, said: why });
      expect([out, rest]).toEqual([[], []]);
    }
  });

  it("names the version to update its plugin to, where the plugins online are listed, and says nothing of its age where none is newer", async () => {
    const listed = (version: string) => useOnline.setState({ state: "listed", catalogue: { plugins: [{ id: "sketchkit", name: "Sketchkit", version, contract: CONTRACTS[0], systems: [] }] } as unknown as Catalogue });
    answer = () => ({ structures: [{ as: "drawn" }] });
    try {
      listed("0.4.0");
      expect((await ran([water(1, 0)])).step.ran).toMatchObject({ ok: false, said: "Sketchkit 0.3.0 does not give what this step asks for: update it to 0.4.0 in Settings, Plugins" });
      listed("0.3.0");
      expect((await ran([water(1, 0)])).step.ran).toMatchObject({ ok: false, said: "It said nothing Meno can take" });
    } finally {
      useOnline.setState({ state: "unlisted", catalogue: undefined });
    }
  });
});
