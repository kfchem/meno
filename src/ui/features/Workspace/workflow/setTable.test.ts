import { describe, expect, it } from "vitest";
import type { Molecule3D } from "../store/types";
import { geometryKey, type Property } from "../../../../lib/entry";
import { convergedAt } from "./convergedSaid";
import { entryOfSet, frameXyz, setEntries } from "./entries";
import { foundOf } from "./entriesMade";
import { aboveSaid, chooseRows, chosenMolecules, foundColumns, MARKS_NOT_READ, rowMolecule, sortedBy, sortRows, tableRows } from "./setTable";
import { headOf } from "./tableText";
import { sharesOf } from "../utils/molecule3d";

/** A water, its oxygen at `x`, with `frames` more geometries - each its oxygen further along - and energies where given. */
function water(id: number, x: number, more = 0, energies?: number[], extra: Partial<Molecule3D> = {}): Molecule3D {
  const atoms = [
    { el: "O", x, y: 0, z: 0 },
    { el: "H", x: x + 0.76, y: 0.59, z: 0 },
    { el: "H", x: x - 0.76, y: 0.59, z: 0 },
  ];
  return {
    id,
    at: { x: 0, y: 0 },
    atoms,
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
    ...(more ? { frames: Array.from({ length: more }, (_, k) => atoms.flatMap((a, i) => [a.x + (i === 0 ? (k + 1) / 10 : 0), a.y, a.z])) } : {}),
    ...(energies ? { energies } : {}),
    ...extra,
  };
}

describe("a set as a table", () => {
  it("marks a row that did not finish, in words, and works its energy above out over those that finished alone - never from one that failed", () => {
    // (three conformers, the third - not converged - the lowest: before, every other was above it)
    const stopped = { kind: "not-converged" as const, why: "stopped at 200 cycles" };
    const rows = tableRows([water(1, 0, 2, [-76, -76.0015936014, -77], { made: { how: [], energies: "Field X" }, failed: [null, null, stopped] })], "conformers");
    expect(rows.map((r) => r.failed)).toEqual([undefined, undefined, "not converged"]);
    expect(rows[0].above).toBeCloseTo(1.0, 6);
    expect(rows[1].above).toBe(0);
    expect(rows[2].above).toBeUndefined();
    expect(aboveSaid(rows)).toBe("above the lowest of 2 that finished; 1 not counted");
    // (marks not read: none finished - no row above any, each said)
    const unread = tableRows([water(1, 0, 1, [-76, -77], { made: { how: [], energies: "Field X" }, marksUnread: true })], "conformers");
    expect(unread.map((r) => [r.failed, r.above])).toEqual([
      [MARKS_NOT_READ, undefined],
      [MARKS_NOT_READ, undefined],
    ]);
    expect(MARKS_NOT_READ).toBe("not known if finished");
    // (all finished: nothing said)
    expect(aboveSaid(tableRows([water(1, 0, 1, [-76, -77], { made: { how: [], energies: "Field X" } })], "conformers"))).toBeNull();
  });

  it("names each entry by the name given with its compound, carried among its properties - its own, a title's or a file's before it - and none where none was given", () => {
    const given = (name: string): Record<string, Property> => ({ name: { value: name, unit: "none", status: "computed" } });
    const aspirin = water(1, 0, 1, [-76, -75.9], { conformerSet: true, properties: [given("aspirin"), given("aspirin")] });
    const caffeine = water(2, 5, 0, [-80], { conformerSet: true, properties: [given("caffeine")] });
    const rows = tableRows([aspirin, caffeine, water(3, 9, 0, [-81], { conformerSet: true })], "conformers");
    // (the letters as they are: a compound without a name has none)
    expect(rows.map((r) => [r.compound, r.name])).toEqual([
      ["a", "aspirin"],
      ["a", "aspirin"],
      ["b", "caffeine"],
      ["c", undefined],
    ]);
    // (said once: no column of its own beside the names)
    expect(foundColumns(rows).columns.map((c) => c.key)).toEqual([]);
    expect(tableRows([{ ...caffeine, title: "its title" }, { ...caffeine, frameNames: ["its own"] }], "conformers").map((r) => r.name)).toEqual(["its title", "its own"]);
    // (one a step marked as another structure's is not its name)
    expect(tableRows([water(4, 0, 0, undefined, { properties: [{ name: { value: "aspirin", unit: "none", status: { notApplicable: "of the structure it was made from" } } }] })], "molecules")[0].name).toBeUndefined();
    // (put on the page from the table: named there too, in its set's table)
    expect(tableRows([{ id: 9, at: { x: 0, y: 0 }, ...chosenMolecules(rows, new Set([1]))[0] }], "conformers").map((r) => r.name)).toEqual(["aspirin"]);
  });

  it("is a row for each entry - each conformer of each compound - in the step's order, with its energy above its compound's lowest", () => {
    // (1 Eh = 627.5094740631 kcal/mol, CODATA 2018: 0.0015936014 Eh above is 1.000000 kcal/mol)
    const rows = tableRows([water(1, 0, 1, [-76, -76.0015936014], { made: { how: [], energies: "Field X" } }), water(2, 5, 0, [-80])], "conformers");
    expect(rows.map((r) => [r.compound, r.number, r.energy])).toEqual([
      ["a", 1, -76],
      ["a", 2, -76.0015936014],
      ["b", 1, -80],
    ]);
    expect(rows[0].above).toBeCloseTo(1.0, 6);
    expect(rows[1].above).toBe(0);
    expect(rows[2].above).toBe(0);
    // (each energy says what worked it out)
    expect(rows[0].from).toBe("Field X");
    expect(rows[2].from).toBe("");
    // (a calculation's: its program, its version and its level - as the summary's chart counts them alike - not its job or its state)
    const calc = { readers: ["prog"], program: "prog", version: "6.7", method: "TB2", job: { number: 2, of: 3 }, charge: -1 };
    expect(tableRows([water(3, 0, 0, [-76], { calc })], "molecules")[0].from).toBe("prog 6.7 \u00b7 TB2");
  });

  it("in a set of molecules: no compound, no energy above another's - they are of different compounds", () => {
    const rows = tableRows([water(1, 0, 0, [-76]), water(2, 5, 0, [-75])], "molecules");
    expect(rows.map((r) => [r.compound, r.above])).toEqual([
      [undefined, undefined],
      [undefined, undefined],
    ]);
  });

  it("sorts by any column, up or down, those with none last and ties in the set's order", () => {
    const rows = tableRows([water(1, 0, 2, [-76.001, -76.003, -76.002]), water(2, 5, 0)], "conformers");
    expect(sortRows(rows, "energy").map((r) => r.at)).toEqual([1, 2, 0, 3]);
    expect(sortRows(rows, "energy", true).map((r) => r.at)).toEqual([0, 2, 1, 3]);
    expect(sortRows(rows, "compound", true).map((r) => r.at)).toEqual([3, 0, 1, 2]);
  });

  it("puts an entry on the page as a molecule of its own: its frame's geometry and energy - of a conformer set, a part of one, with no shares", () => {
    const m = water(1, 0, 2, [-76.001, -76.003, -76.002], { conformerSet: true, made: { how: [], energies: "Field X" } });
    const one = rowMolecule(tableRows([m], "conformers")[2]);
    expect(one.atoms[0].x).toBeCloseTo(0.2, 12);
    expect(one.atoms[1].x).toBeCloseTo(0.76, 12);
    expect(one.energies).toEqual([-76.002]);
    expect(one.frames).toBeUndefined();
    expect([one.conformerSet, one.partOf, one.shares]).toEqual([true, true, undefined]);
    expect(one.made?.energies).toBe("Field X");
    // (of a molecule that is no conformer set, none)
    const plain = rowMolecule(tableRows([water(2, 0, 0, [-76])], "molecules")[0]);
    expect([plain.conformerSet, plain.partOf]).toEqual([undefined, undefined]);
  });

  it("takes of the calculation only what is of that frame: its own frame's values; what is of the end only with the last", () => {
    const calc = {
      readers: [],
      program: "P",
      results: [
        { id: "e", group: "Energies", label: "E", on: "frames" as const, values: [1, 2, 3] },
        { id: "d", group: "Properties", label: "Dipole", on: "molecule" as const, value: 1.8 },
      ],
    };
    const rows = tableRows([water(1, 0, 2, undefined, { calc })], "molecules");
    // (a file's frames: each an entry of its own)
    expect(rows).toHaveLength(3);
    const first = rowMolecule(rows[0]).calc!;
    expect(first.results).toEqual([{ ...calc.results[0], values: [1] }]);
    const last = rowMolecule(rows[2]).calc!;
    expect(last.results).toEqual([{ ...calc.results[0], values: [3] }, calc.results[1]]);
  });

  it("chooses rows as a list does: one; one added or taken with ⌘ or Ctrl; those between with Shift, as sorted", () => {
    const sorted = [3, 0, 2, 1, 4].map((at) => ({ at }));
    let c = chooseRows(sorted, new Set(), null, 0);
    expect([[...c.chosen], c.anchor]).toEqual([[0], 0]);
    c = chooseRows(sorted, c.chosen, c.anchor, 1, { range: true });
    expect([...c.chosen].sort()).toEqual([0, 1, 2]);
    expect(c.anchor).toBe(0);
    c = chooseRows(sorted, c.chosen, c.anchor, 2, { add: true });
    expect([...c.chosen].sort()).toEqual([0, 1]);
    // (from the one clicked last, 2, to 4 as sorted - 2, 1, 4 - added to those chosen)
    c = chooseRows(sorted, c.chosen, c.anchor, 4, { add: true, range: true });
    expect([...c.chosen].sort()).toEqual([0, 1, 2, 4]);
    // (Shift with none clicked before: it alone)
    expect([...chooseRows(sorted, new Set(), null, 4, { range: true }).chosen]).toEqual([4]);
  });

  it("puts those chosen on the page in the set's order, however it is sorted - a compound's conformers together, one compound still", () => {
    const a = water(1, 0, 3, [-76.001, -76.003, -76.002, -76.004], { conformerSet: true, numbers: [2, 5, 7, 9], degeneracies: [1, 2, 1, 3], shares: [0.1, 0.4, 0.2, 0.3] });
    const b = water(2, 5, 1, [-80.1, -80.2], { conformerSet: true });
    const rows = tableRows([a, b], "conformers");
    const ms = chosenMolecules(sortRows(rows, "energy"), new Set([0, 2, 3, 5]));
    // (two compounds, as they were: a's frames 1 and 3 and 4 - its 2, 7 and 9 - and b's second)
    expect(ms).toHaveLength(2);
    expect(ms[0].energies).toEqual([-76.001, -76.002, -76.004]);
    expect(ms[0].numbers).toEqual([2, 7, 9]);
    expect(ms[0].degeneracies).toEqual([1, 1, 3]);
    expect(ms[0].atoms[0].x).toBeCloseTo(0, 12);
    expect(ms[0].frames!.map((f) => f[0])).toEqual([0.2, 0.3]);
    // (a conformer set still, but a part of one: its shares, of all four, not kept, nor worked out of these three)
    expect([ms[0].conformerSet, ms[0].partOf, ms[0].shares]).toEqual([true, true, undefined]);
    expect([ms[1].energies, ms[1].numbers, ms[1].frames, ms[1].partOf]).toEqual([[-80.2], [2], undefined, true]);
    // (all of a compound's conformers chosen: the whole set, its shares with it)
    const whole = chosenMolecules(rows, new Set([0, 1, 2, 3]))[0];
    expect([whole.conformerSet, whole.partOf, whole.shares]).toEqual([true, undefined, [0.1, 0.4, 0.2, 0.3]]);
    // (and a part of a part, a part still - its energies above told from the lowest of the four, by hand: 0.003 and 0.002 Eh above #9, at
    //  627.5095 kcal/mol each; one that does not say the lowest it was chosen beside tells none)
    const part = { ...water(3, 0, 1, [-76.2, -76.1]), ...ms[0], id: 3, at: { x: 0, y: 0 } };
    expect(chosenMolecules(tableRows([part], "conformers"), new Set([0, 1, 2]))[0].partOf).toBe(true);
    expect(tableRows([part], "conformers").map((r) => r.above?.toFixed(2))).toEqual(["1.88", "1.26", "0.00"]);
    const { zero, ...unsaid } = part;
    expect(zero).toMatchObject({ energy: -76.004, number: 9 });
    expect(tableRows([unsaid], "conformers").map((r) => r.above)).toEqual([undefined, undefined, undefined]);
  });
});

/** The columns found of a set's molecules: each one's head, and its values. */
const foundIn = (ms: Molecule3D[], holds: "molecules" | "conformers" = "molecules") => {
  const found = foundColumns(tableRows(ms, holds));
  return { columns: found.columns.map((c): [string, ...unknown[]] => [headOf(c.column), ...c.values]), left: found.left };
};
const value = (v: Property["value"], unit: Property["unit"] = "none", more: Partial<Property> = {}): Property => ({ value: v, unit, status: "computed", ...more });

describe("what a set's table shows of its entries' properties", () => {
  it("is a column for each property any of them has, with its unit - none for one no entry has, a cell with none where an entry has none", () => {
    const { columns, left } = foundIn([
      water(1, 0, 0, undefined, { properties: [{ rmsd: value(0.25, "\u00c5"), tag: value("lead") }] }),
      water(2, 5),
      water(3, 9, 0, undefined, { properties: [{ rmsd: value(1.5, "\u00c5"), charges: value({ list: [0, 0, 0], per: "atom" }) }] }),
    ]);
    expect(columns).toEqual([
      ["rmsd (\u00c5)", 0.25, null, 1.5],
      ["tag", "lead", null, null],
    ]);
    // (a list for each atom is no column: said, never dropped unsaid)
    expect(left).toEqual([{ column: "charges", why: "a list, not a column" }]);
    expect(foundIn([water(1, 0), water(2, 5)])).toEqual({ columns: [], left: [] });
  });

  it("heads a property a program keys under the name a chemist writes, its key still the column's own", () => {
    const { columns } = foundIn([
      water(1, 0, 0, undefined, { properties: [{ mw: value(206.28, "g/mol"), logp: value(3.97), tpsa: value(37.3, "\u00c52"), hbd: value(1), hba: value(2), rotatable: value(4), nonesuch: value(1) }] }),
    ]);
    expect(columns.map(([head]) => head)).toEqual(["MW (g/mol)", "logP", "TPSA (\u00c5\u00b2)", "H-bond donors", "H-bond acceptors", "rotatable bonds", "nonesuch"]);
    // (the key is the column's own, as a file keeps it and a step reads it)
    expect(foundColumns(tableRows([water(1, 0, 0, undefined, { properties: [{ logp: value(3.97) }] })], "molecules")).columns.map((c) => c.key)).toEqual(["logp"]);
  });

  it("says how a run converged and what it held - of the geometry it ended at alone, and of none that failed", () => {
    const at = (m: Molecule3D) => frameXyz(m, 0);
    const [a, b, c, d] = [water(1, 0), water(2, 5), water(3, 9), water(4, 12)];
    const held = convergedAt("optimisation with restraints held", at(a), [2], [{ kind: "distance", atoms: [0, 1], value: 1.5, exact: true }]);
    const { columns } = foundIn([
      { ...a, converged: [held] },
      { ...b, converged: [convergedAt("optimisation", at(b))] },
      // (its record of another geometry; and one whose run failed)
      { ...c, converged: [convergedAt("optimisation", at(a))] },
      { ...d, converged: [convergedAt("optimisation", at(d))], failed: [{ kind: "not-converged", why: "stopped" }] },
    ]);
    expect(columns).toEqual([
      ["Converged", "optimisation with restraints held", "optimisation", null, null],
      ["Held", "distance 1-2 at 1.5 \u00c5; atom 3", null, null, null],
    ]);
  });

  it("says the restraints an entry carries, in words, its atoms from 1 - that a minimisation held some where it left none with it, and that they are of another numbering where they are", () => {
    const rows = [
      { kind: "distance" as const, atoms: [0, 1], value: 2.1, strength: 10 },
      { kind: "dihedral" as const, atoms: [0, 1, 2, 3], value: -60, strength: 5 },
      { kind: "fixed" as const, atoms: [0, 2] },
    ];
    const restraints = (r: typeof rows, more = {}) => [{ restraints: value({ restraints: r, ...more }) }];
    const { columns, left } = foundIn([
      water(1, 0, 0, undefined, { properties: restraints(rows, { numbering: "its own (k1)" }) }),
      water(2, 5, 0, undefined, { properties: restraints([], { start: [0, 0, 0] }) }),
      water(3, 9, 0, undefined, { properties: restraints(rows, { numbering: "mapped (k2)" }) }),
      water(4, 12, 0, undefined, { properties: restraints([]) }),
    ]);
    expect(columns).toEqual([["Restraints", "distance 1-2 at 2.1 \u00c5; torsion 1-2-3-4 at \u221260\u00b0; atoms fixed 1, 3", "minimised with restraints", "made before Atom map numbered it anew", null]]);
    expect(left).toEqual([]);
  });

  it("names Meno's own as chemists do, before any other - a free energy of its temperature apart from one of another", () => {
    const key = (m: Molecule3D) => geometryKey(frameXyz(m, 0));
    const [a, b] = [water(1, 0), water(2, 5)];
    const G = (m: Molecule3D, v: number, kelvin: number) => value(v, "Eh", { at: { geometry: key(m), kelvin } });
    const one = foundIn([
      { ...a, properties: [{ score: value(2), "thermo.free-energy": G(a, -76.1, 298.15) }] },
      { ...b, properties: [{ "thermo.free-energy": G(b, -76.2, 298.15) }] },
    ]);
    expect(one.columns).toEqual([
      ["G (Eh)", -76.1, -76.2],
      ["score", 2, null],
    ]);
    const two = foundIn([
      { ...a, properties: [{ "thermo.free-energy": G(a, -76.1, 298.15) }] },
      { ...b, properties: [{ "thermo.free-energy": G(b, -76.2, 350) }] },
    ]);
    expect(two.columns).toEqual([
      ["G \u00b7 298.15 K (Eh)", -76.1, null],
      ["G \u00b7 350 K (Eh)", null, -76.2],
    ]);
  });

  it("reads of an entry what its entry record holds: the same properties, with the same values, but for what the table's own columns say", () => {
    const results = [
      { id: "thermo.free-energy", group: "Thermochemistry", label: "G", on: "molecule" as const, value: -76.35, quantity: "energy" as const },
      { id: "thermo.temperature", group: "Thermochemistry", label: "T", on: "molecule" as const, value: 298.15 },
      { id: "vibrations", group: "Vibrations", label: "Vibrations", on: "list" as const, columns: [{ label: "Frequency", quantity: "wavenumber" as const }], rows: [{ cells: [-412.5] }, { cells: [1600] }] },
    ];
    const m = water(1, 0, 0, [-76.4], { calc: { readers: ["reader 1"], program: "P", method: "M", imaginary: [-412.5], results } as never, properties: [{ rmsd: value(0.5, "\u00c5"), number: value(7), state: value("as it was") }] });
    // (a name of Meno's own a file gave: what Meno found of the entry, never the file's - the table's own columns say it)
    const record = entryOfSet(setEntries([m], "molecules")[0], "x").properties;
    const found = foundOf(m, 0, () => geometryKey(frameXyz(m, 0)));
    expect(Object.keys(found).sort()).toEqual(["imaginary", "imaginary.first", "rmsd", "thermo.free-energy"]);
    for (const k of Object.keys(found)) expect(found[k]).toEqual(record[k]);
    expect(foundIn([m]).columns).toEqual([
      ["G (Eh)", -76.35],
      ["Imaginary", 1],
      ["Largest imaginary (cm\u207b\u00b9)", 412.5],
      ["rmsd (\u00c5)", 0.5],
    ]);
  });

  it("gives a share where the molecule's chip does: the one given, else at room temperature; none of a part of a search, of one that is no minimum, or while copies may be among them", () => {
    const energies = [-76, -76.001];
    const given = water(1, 0, 1, energies, { conformerSet: true, shares: [0.25, 0.75] });
    expect(tableRows([given], "conformers").map((r) => r.share)).toEqual([0.25, 0.75]);
    // (by hand: 0.001 Eh over RT at 298.15 K, 0.00094419 Eh, is 1.0591; e to the minus that 0.3468 - and the first, its O-H bonds alike,
    //  lies on itself in two ways, the second, its oxygen off to one side, in one: 0.1734 to 1, of 1.1734)
    const found = water(1, 0, 1, energies, { conformerSet: true, symmetryNumbers: [2, 1] });
    const shares = tableRows([found], "conformers").map((r) => r.share!);
    expect(shares.map((s) => s.toFixed(4))).toEqual(["0.1478", "0.8522"]);
    expect(shares).toEqual(sharesOf(found));
    expect(tableRows([{ ...found, partOf: true }], "conformers").map((r) => r.share)).toEqual([undefined, undefined]);
    expect(tableRows([{ ...found, conformerSet: undefined }], "molecules").map((r) => r.share)).toEqual([undefined, undefined]);
    for (const mayHoldCopies of [true, "ask"] as const) expect(tableRows([{ ...found, mayHoldCopies }], "conformers").map((r) => [r.share, r.copies])).toEqual([[undefined, mayHoldCopies], [undefined, mayHoldCopies]]);
    // (nor while in how many ways each lies on itself is still being measured)
    expect(tableRows([{ ...found, symmetryNumbers: undefined }], "conformers").map((r) => [r.share, r.copies])).toEqual([[undefined, "ask"], [undefined, "ask"]]);
    expect(tableRows([{ ...given, imaginary: [null, [-200]] }], "conformers").map((r) => r.share)).toEqual([undefined, undefined]);
  });

  it("sorts by any value - numbers as numbers, text as a reader does, those with none last either way", () => {
    const rows = [{ v: "b10" }, { v: null }, { v: "b9" }, { v: "a" }].map((r, at) => ({ ...r, at }));
    expect(sortedBy(rows, (r) => r.v).map((r) => r.at)).toEqual([3, 2, 0, 1]);
    expect(sortedBy(rows, (r) => r.v, true).map((r) => r.at)).toEqual([0, 2, 3, 1]);
    const numbers = [10, 9, null, -1].map((v, at) => ({ v, at }));
    expect(sortedBy(numbers, (r) => r.v).map((r) => r.v)).toEqual([-1, 9, 10, null]);
  });
});
