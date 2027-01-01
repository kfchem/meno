import { describe, expect, it } from "vitest";
import { addMolecule3d, emptyWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { countOf, setEntries } from "./entries";
import { addSet } from "./model";
import { conformersWorked, doneSaid, entryFiles, splitByFailures, hartrees, isFailure, jobEntries, notAsAsked, passedAsLone, passedSaid, passesAsLone, pluginEntry, readCollected, readKept, readNote, sameCompound, solvationAsked, UNLINKED_WHY, workedOf } from "./programs";
import { readPrepared } from "./programPrepared";
import { clock, readRefused } from "./programsKept";
import { runMeno } from "./meno";
import type { SetEntry } from "./entries";
import { resultsOf, type Worked } from "./run";
import { convergedAt } from "./convergedSaid";
import { covalentLength, holdsGraphOf3d, madeChecks, metalHolds } from "../../../../lib/chem/metalHolds";
import { COORDINATION_BOND } from "../../../../lib/chem/molecule";

const WATER: SetEntry = {
  compound: 0,
  number: 1,
  atoms: [
    { el: "O", x: 0, y: 0, z: 0, charge: -1 },
    { el: "H", x: 0, y: 0, z: 0 },
    { el: "H", x: 0, y: 0, z: 0, radical: "doublet" },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  xyz: [0, 0, 0, 0, 0.76, 0.59, 0, -0.76, 0.59],
  name: "water",
};

describe("what a plugin is given of an entry", () => {
  it("is Meno's plain data at the entry's geometry, with its charge and multiplicity as Export reads them", () => {
    const e = pluginEntry(WATER);
    expect(e.atoms[1]).toEqual({ el: "H", x: 0, y: 0.76, z: 0.59 });
    expect(e.atoms[0].charge).toBe(-1);
    expect(e.bonds).toEqual([
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ]);
    // (11 electrons with the charge, one of them unpaired, on the radical)
    expect([e.charge, e.multiplicity, e.name]).toEqual([-1, 2, "water"]);
  });

  it("is a molecule read from a calculation in the state its calculation was: its charge and multiplicity, not its atoms' (none, as an output gives them)", () => {
    // (the ammonium ion, as an output of a cation gives it: five atoms, no charge on any)
    const nh4: Omit<Molecule3D, "id"> = {
      atoms: [{ el: "N", x: 0, y: 0, z: 0 }, ...[[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map(([x, y, z]) => ({ el: "H", x: 0.6 * x, y: 0.6 * y, z: 0.6 * z }))],
      bonds: [1, 2, 3, 4].map((h) => ({ a1: 0, a2: h, order: 1 })),
      at: { x: 0, y: 0 },
      calc: { readers: ["manyread 1.9rc1"], program: "Quanta", charge: 1, multiplicity: 1 },
    };
    const [entry] = setEntries([{ ...nh4, id: 1 }], "molecules");
    expect([pluginEntry(entry).charge, pluginEntry(entry).multiplicity]).toEqual([1, 1]);
    // (drawn and made in 3D - no calculation said otherwise - it is what its atoms say: neutral NH4, a doublet)
    const [drawn] = setEntries([{ ...nh4, calc: undefined, id: 2 }], "molecules");
    expect([pluginEntry(drawn).charge, pluginEntry(drawn).multiplicity]).toEqual([0, 2]);
  });

  it("gives an isotope its mass (NIST), where one is measured - none, where none is", () => {
    const heavy = pluginEntry({ ...WATER, atoms: WATER.atoms.map((a, i) => (i === 1 ? { ...a, isotope: 2 } : i === 2 ? { ...a, isotope: 99 } : a)) });
    expect(heavy.atoms[1]).toEqual({ el: "H", x: 0, y: 0.76, z: 0.59, isotope: 2, mass: 2.01410177812 });
    expect(heavy.atoms[2].isotope).toBe(99);
    expect(heavy.atoms[2].mass).toBeUndefined();
    expect(heavy.atoms[0].mass).toBeUndefined();
  });

  it("gives the molecules its bonds make of its atoms, its fragments - one where all are joined - with the entry's version", () => {
    expect(pluginEntry(WATER).fragments).toEqual([[0, 1, 2]]);
    expect(pluginEntry(WATER).schema).toBe(2);
    // (two waters in one entry, the second's oxygen bonded last)
    const plain = WATER.atoms.map(({ el, x, y, z }) => ({ el, x, y, z }));
    const dimer = {
      ...WATER,
      atoms: [...plain, ...plain],
      bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 3, a2: 4, order: 1 }, { a1: 0, a2: 2, order: 1 }, { a1: 3, a2: 5, order: 1 }],
      xyz: [...WATER.xyz, ...WATER.xyz.map((v, i) => (i % 3 === 0 ? v + 3 : v))],
    } as SetEntry;
    expect(pluginEntry(dimer).fragments).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ]);
  });
});

describe("the jobs a plugin prepares", () => {
  const job = { entries: [0], program: "tightbind", args: ["input.xyz", "--opt"], files: [{ name: "input.xyz", text: "3\n\n" }], reads: ["tightbindopt.log"] };

  it("are taken as they are where they can be run: each entry in one, programs by name, files inside the job's folder", () => {
    expect(readPrepared({ jobs: [job, { ...job, entries: [1] }] }, 2)).toEqual([job, { ...job, entries: [1] }]);
    // (its program given one of its files to read: Orbitron's, run as `orbitron <input`)
    const read = { ...job, program: "orbitron", args: [], stdin: "input.xyz" };
    expect(readPrepared({ jobs: [read] }, 1)).toEqual([read]);
    // (programs installed beside its own, run after it: Quanta's quanta_2mkl)
    const then = { ...job, program: "quanta", then: [{ program: "quanta_2mkl", args: ["input", "-molden"] }] };
    expect(readPrepared({ jobs: [then] }, 1)).toEqual([then]);
    expect(readPrepared({ jobs: [{ ...job, then: [] }] }, 1)).toEqual([job]);
    // (the memory its plugin declares, in MiB, for the queue to count: a whole number within reason, else none said)
    expect(readPrepared({ jobs: [{ ...job, memory: 12000 }] }, 1)).toEqual([{ ...job, memory: 12000 }]);
    for (const memory of [0, -5, 1.5, "8GB", 2 ** 40]) expect(readPrepared({ jobs: [{ ...job, memory }] }, 1)).toEqual([job]);
    // (the cores it takes, where its plugin says so - Quanta with no MPI, one: a whole number, at least one, else none said)
    expect(readPrepared({ jobs: [{ ...job, cores: 1 }] }, 1)).toEqual([{ ...job, cores: 1 }]);
    for (const cores of [0, -1, 1.5, "1"]) expect(readPrepared({ jobs: [{ ...job, cores }] }, 1)).toEqual([job]);
  });

  it("are refused where they cannot", () => {
    expect(readPrepared({ jobs: [] }, 1)).toBe("It prepared no job");
    expect(readPrepared({ jobs: [job] }, 2)).toBe("It prepared no job for some of what came in");
    for (const bad of [
      { ...job, program: "/bin/sh" },
      { ...job, program: "../tightbind" },
      { ...job, entries: [3] },
      { ...job, files: [{ name: "../escape", text: "" }] },
      { ...job, files: [{ name: "/etc/passwd", text: "" }] },
      { ...job, reads: ["../../secret"] },
      { ...job, args: "--opt" },
      // (what its program reads must be a file written for it)
      { ...job, stdin: "other.xyz" },
      { ...job, stdin: "../input.xyz" },
      { ...job, stdin: 1 },
      // (a program after it by name alone, a few at most)
      { ...job, then: [{ program: "/bin/sh", args: [] }] },
      { ...job, then: [{ program: "quanta_2mkl", args: "-molden" }] },
      { ...job, then: new Array(5).fill({ program: "quanta_2mkl", args: [] }) },
      { ...job, then: "quanta_2mkl" },
    ])
      expect(readPrepared({ jobs: [bad] }, 1)).toBe("It prepared a job Meno cannot run");
  });

  it("leave out an entry the plugin refused, saying why - the others run; never a job for one refused", () => {
    const refused = [{ entry: 1, why: " Tightbind: no isotope's mass. " }];
    const raw = { jobs: [job, { ...job, entries: [2] }], refused };
    expect(readPrepared(raw, 3)).toEqual([job, { ...job, entries: [2] }]);
    // (its kind core's - `refused` where it names none, `failed` where it names one core does not know)
    expect(readRefused(raw, 3)).toEqual([{ entry: 1, kind: "refused", why: "Tightbind: no isotope's mass." }]);
    expect(readRefused({ ...raw, refused: [{ ...refused[0], kind: "out-of-memory" }] }, 3)).toEqual([{ entry: 1, kind: "failed", why: "Tightbind: no isotope's mass." }]);
    expect(readPrepared({ ...raw, jobs: [job, { ...job, entries: [1, 2] }] }, 3)).toBe("It prepared a job for what it refused");
    // (named wrongly - beyond those sent, twice, without why: none taken, and the entry is then in no job)
    for (const bad of [[{ entry: 3, why: "x" }], [refused[0], refused[0]], [{ entry: 1 }]]) {
      expect(readRefused({ ...raw, refused: bad }, 3)).toEqual([]);
      expect(readPrepared({ ...raw, refused: bad }, 3)).toBe("It prepared no job for some of what came in");
    }
  });

  it("say what the plugin says of how it prepared them, in a line of plain words - none where it says none", () => {
    expect(readNote({ jobs: [job], note: "  frequencies computed\n numerically " })).toBe("frequencies computed numerically");
    for (const raw of [{ jobs: [job] }, { jobs: [job], note: " " }, { jobs: [job], note: 3 }, null]) expect(readNote(raw)).toBeUndefined();
    expect(readNote({ jobs: [job], note: "x".repeat(400) })?.length).toBe(300);
  });
});

describe("what a plugin reads back of a job", () => {
  const out = { schema: 1, program: "tightbind", version: "6.7.1", method: "TB2", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[], [0, 0, 0.01, 0, 0.77, 0.58, 0, -0.77, 0.58]], energies: [-5.0703, -5.0705], optimised: true };

  it("is an output for each entry - or why the job gave none", () => {
    expect(readCollected({ outputs: [out] }, 1)).toEqual([out]);
    expect(readCollected({ why: "  Some atoms are very close  " }, 1)).toEqual({ why: "Some atoms are very close", kind: "program-error" });
    // (of the kind its plugin says, one of core's - an optimisation that did not converge - else, a kind core has not, failed)
    expect(readCollected({ why: "The optimisation did not converge in 50 cycles", kind: "not-converged" }, 1)).toEqual({ why: "The optimisation did not converge in 50 cycles", kind: "not-converged" });
    expect(readCollected({ why: "It stopped", kind: "exploded" }, 1)).toEqual({ why: "It stopped", kind: "failed" });
    expect(readCollected({ outputs: [] }, 1)).toEqual({ why: "It read back nothing for it" });
    // (an output Meno cannot take fails its entry alone, the job's others taken)
    expect(readCollected({ outputs: [{ ...out, schema: 2 }, out] }, 2)).toEqual([{ kind: "failed", why: "It read it back in a form this Meno does not read" }, out]);
    expect(readCollected({ outputs: [{ ...out, frames: [[1, 2]] }] }, 1)).toEqual([{ kind: "no-geometry", why: "It read back no geometry" }]);
    expect(readCollected({ outputs: [{ ...out, frames: [null, WATER.xyz] }] }, 1)).toEqual([{ kind: "no-geometry", why: "It read back a geometry Meno cannot read" }]);
    // (and an entry its plugin says failed, why and of what kind - one core knows, else failed - its words kept)
    expect(readCollected({ outputs: [out, { why: " tightbind wrote back another molecule ", kind: "wrong-molecule" }, { why: "odd", kind: "melted" }] }, 3)).toEqual([
      out,
      { kind: "wrong-molecule", why: "tightbind wrote back another molecule" },
      { kind: "failed", why: "odd" },
    ]);
  });

  it("or, for each entry, an output for Meno's readers: its kind, and a file it read back or what the program printed - by a name inside its folder", () => {
    expect(readCollected({ read: [{ kind: "orbitron", file: "input.log", name: "water.log" }] }, 1)).toEqual({ read: [{ kind: "orbitron", file: "input.log", name: "water.log" }] });
    expect(readCollected({ read: [{ kind: "quanta", log: true, name: "water.out" }] }, 1)).toEqual({ read: [{ kind: "quanta", log: true, name: "water.out" }] });
    // (a file's name goes by its own, where none is given)
    expect(readCollected({ read: [{ kind: "orbitron", file: "input.log" }] }, 1)).toEqual({ read: [{ kind: "orbitron", file: "input.log", name: "input.log" }] });
    expect(readCollected({ read: [] }, 1)).toEqual({ why: "It read back nothing for it" });
    // (with the wavefunction the job wrote besides, to keep with what is read)
    const wavefunction = { kind: "molden", file: "input.molden.input", name: "water.molden" };
    expect(readCollected({ read: [{ kind: "quanta", log: true, name: "water.out", wavefunction }] }, 1)).toEqual({ read: [{ kind: "quanta", log: true, name: "water.out", wavefunction }] });
    for (const bad of [
      { kind: "Not A Kind", log: true, name: "a.out" },
      { kind: "quanta", file: "../secret" },
      { kind: "quanta", name: "a.out" },
      { kind: "quanta", log: true, name: "/etc/a.out" },
      { kind: "quanta", log: true, name: "a.out", wavefunction: { ...wavefunction, file: "../a.molden" } },
      { kind: "quanta", log: true, name: "a.out", wavefunction: { ...wavefunction, kind: "Molden File" } },
      { kind: "quanta", log: true, name: "a.out", wavefunction: "input.molden.input" },
    ]) {
      expect(readCollected({ read: [bad] }, 1)).toEqual({ why: "It said to read what Meno cannot" });
    }
  });

  it("gives the entry worked out back with what it was made from - its lineage - at the geometry it came to, and at its own", () => {
    const made = { ...WATER, madeOf: ["a#1"] };
    const optimised = workedOf("optimise", made, out, ["tightbind 6.7.1"]);
    const energy = workedOf("energy", made, { ...out, frames: [WATER.xyz as number[]], energies: [-5.07] }, ["tightbind 6.7.1"]);
    expect([optimised, energy].map((w) => (isFailure(w) ? w.why : w.madeOf))).toEqual([["a#1"], ["a#1"]]);
  });

  it("makes the entry worked out: its last geometry and energy; an optimisation's path before it; what the calculation was", () => {
    const w = workedOf("optimise", WATER, out, ["tightbind 6.7.1"]);
    if (isFailure(w)) throw new Error(w.why);
    expect(w.xyz).toEqual(out.frames[1]);
    expect(w.energy).toBe(-5.0705);
    expect(w.path).toEqual([WATER.xyz]);
    expect(w.pathEnergies).toEqual([-5.0703]);
    expect(w.calc).toMatchObject({ readers: ["tightbind 6.7.1"], program: "tightbind", method: "TB2", optimised: true });
    // (an energy keeps no path; another molecule is refused)
    const energy = workedOf("energy", WATER, { ...out, frames: [WATER.xyz as number[]], energies: [-5.07] }, ["tightbind 6.7.1"]);
    expect(!isFailure(energy) && energy.path).toBeFalsy();
    expect(workedOf("energy", WATER, { ...out, atoms: ["O", "H", "C"] }, ["tightbind 6.7.1"])).toEqual({ kind: "wrong-molecule", why: "What came back is not the molecule that went" });
    expect(workedOf("energy", WATER, { ...out, frames: [[1, 2]] }, ["tightbind 6.7.1"])).toEqual({ kind: "no-geometry", why: "It read back no geometry" });
  });

  it("starts a failed run's entry from its geometry alone: no energy, calculation or mark of it carried on, where the program reads none", () => {
    // (a run that stopped, its entry out of Failed - with an energy on it, as a stale one would be - worked out again by a program that read no energy)
    const stopped: SetEntry = { ...WATER, energy: -76.1, calc: { readers: [], program: "Quanta", method: "B3LYP" }, failed: { kind: "program-error", why: "Quanta finished by error termination in SCF" } };
    const unread = { ...out, energies: undefined };
    const w = workedOf("optimise", stopped, unread, ["tightbind 6.7.1"]);
    if (isFailure(w)) throw new Error(w.why);
    expect(w.energy).toBeUndefined();
    expect(w.failed).toBeUndefined();
    expect(w.calc).toMatchObject({ program: "tightbind" });
    // (and where it reads one, that one alone)
    const read = workedOf("optimise", stopped, out, ["tightbind 6.7.1"]);
    expect(!isFailure(read) && read.energy).toBe(-5.0705);
  });

  it("gives back none of what the entry came with that is not so of what the program worked out: how it was made, what its energies were from, its stereo labels", () => {
    // (water made by a conformer search, its energy KF1's, optimised by Tightbind: its energy is now Tightbind's, and says so only)
    const made = { ...WATER, calc: { readers: [], program: "Sketchkit", method: "KF1" }, keep: { made: { how: [], energies: "KF1" } } };
    const w = workedOf("optimise", made, out, ["tightbind 6.7.1"]);
    if (isFailure(w)) throw new Error(w.why);
    expect(w.keep).toBeUndefined();
    expect(w.calc).toMatchObject({ program: "tightbind", method: "TB2" });
    // (made from a structure drawn: that link kept - it is still that compound - but not how it was made, nor its labels, which were of the geometry it came with)
    const drawn = { ...made, keep: { drawnFrom: [11, 12, 13], drawnAs: "drawn", stereo: { atoms: { 0: "R" }, bonds: {} }, made: { how: [], energies: "KF1" }, centres: [{ metal: 0, atoms: [1, 2] }] } };
    const linked = workedOf("optimise", drawn, out, ["tightbind 6.7.1"]);
    if (isFailure(linked)) throw new Error(linked.why);
    expect(linked.keep).toEqual({ drawnFrom: [11, 12, 13], drawnAs: "drawn", centres: [{ metal: 0, atoms: [1, 2] }] });
    // (a conformer search's conformers likewise - each with the search's calculation, none with the entry's own)
    const found = conformersWorked(made, { schema: 1, program: "Confsweep", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[], WATER.xyz as number[]], energies: [-5, -4.99] }, ["confsweep 3.0"]);
    if (isFailure(found)) throw new Error(found.why);
    expect(found.map((f) => [f.keep, f.calc?.program])).toEqual([
      [undefined, "Confsweep"],
      [undefined, "Confsweep"],
    ]);    // (and made from a structure drawn: each linked to it - but one whose bonds the search changed, not)
    const moved = conformersWorked(drawn, { schema: 1, program: "Confsweep", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[], [0, 0, 0, 0, 0.76, 0.59, 0, -3, 0.59]], energies: [-5, -4.99] }, ["confsweep 3.0"]);
    if (isFailure(moved)) throw new Error(moved.why);
    expect(moved.map((f) => f.keep)).toEqual([{ drawnFrom: [11, 12, 13], drawnAs: "drawn", centres: [{ metal: 0, atoms: [1, 2] }] }, { made: { how: [{ label: "Drawing", text: UNLINKED_WHY }] } }]);
  });

  it("drops the link to the structure drawn where the calculation broke or formed a bond, or gave another charge - and says so", () => {
    const drawn: SetEntry = { ...WATER, keep: { drawnFrom: [11, 12, 13], drawnAs: "drawn" } };
    // (one hydrogen gone off, 3 Å away: a bond broken)
    const broken = workedOf("optimise", drawn, { ...out, frames: [WATER.xyz as number[], [0, 0, 0, 0, 0.76, 0.59, 0, -3, 0.59]] }, ["tightbind 6.7.1"]);
    if (isFailure(broken)) throw new Error(broken.why);
    expect(broken.keep).toEqual({ made: { how: [{ label: "Drawing", text: UNLINKED_WHY }] } });
    // (the two hydrogens brought together: a bond formed)
    const formed = workedOf("optimise", drawn, { ...out, frames: [[0, 0, 0, 0, 0.76, 0.59, 0, 0.1, 0.9]] }, ["tightbind 6.7.1"]);
    expect(!isFailure(formed) && formed.keep?.drawnFrom).toBeFalsy();
    // (its own charge, -1 on the oxygen, the calculation said 0: another species)
    const other = workedOf("energy", drawn, { ...out, frames: [WATER.xyz as number[]], energies: [-5], charge: 0 }, ["tightbind 6.7.1"]);
    expect(!isFailure(other) && other.keep?.drawnFrom).toBeFalsy();
    const same = workedOf("energy", drawn, { ...out, frames: [WATER.xyz as number[]], energies: [-5], charge: -1 }, ["tightbind 6.7.1"]);
    expect(!isFailure(same) && same.keep).toEqual({ drawnFrom: [11, 12, 13], drawnAs: "drawn" });
    expect(sameCompound(WATER, out.frames[1])).toBe(true);
  });

  it("is the same compound where a calcium moves among its ligands' atoms, still held by the same two O of a carboxylate", () => {
    const at = (x: number) => [x, 0, 0, 2.226, 1.093, 0, 2.226, -1.093, 0, 2.832, 0, 0, 4.352, 0, 0];
    const held = { ...WATER, atoms: ["Ca", "O", "O", "C", "C"].map((el) => ({ el, x: 0, y: 0, z: 0 })), xyz: at(-0.1) };
    // (the carboxylate's carbon, 2.93 A off and then 2.98, is bonded to it in neither)
    expect(sameCompound(held, at(-0.15))).toBe(true);
    expect(sameCompound(held, at(-0.6))).toBe(false);
  });

  it("keeps conformers optimised linked to the structure drawn, through to their populations - what it was made from riding with them as properties", () => {
    // (a generated structure's provenance: a model's NLL, a descriptor, what it was made from)
    const properties = {
      nll: { value: 21.5, unit: "none" as const, status: "computed" as const },
      mw: { value: 18.02, unit: "g/mol" as const, status: "computed" as const },
      "made_from.smiles": { value: "O", unit: "none" as const, status: "computed" as const },
    };
    const drawn: SetEntry = { ...WATER, properties, keep: { drawnFrom: [11, 12, 13], drawnAs: "drawn" } };
    const searched = conformersWorked(drawn, { schema: 1, program: "Sketchkit", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[], [0, 0, 0.02, 0, 0.9, 0.4, 0, -0.75, 0.6]], energies: [-1, -0.99] }, []);
    if (isFailure(searched)) throw new Error(searched.why);
    const conformers = resultsOf({ ok: true, holds: "conformers", kept: searched.map((e) => ({ ...e, keep: drawn.keep })), aside: [], said: "" }, "conformers").molecules;
    const optimised = setEntries(conformers.map((m, i) => ({ ...m, id: i + 1, at: { x: 0, y: 0 } })), "conformers").map((e) => {
      const w = workedOf("optimise", e, { ...out, frames: [e.xyz as number[], e.xyz.map((v, k) => (k === 2 ? v + 0.01 : v))], energies: [-5.07, e.number === 1 ? -5.0705 : -5.0702] }, ["tightbind 6.7.1"]);
      if (isFailure(w)) throw new Error(w.why);
      return w;
    });
    const mols = resultsOf({ ok: true, holds: "conformers", kept: optimised, aside: [], said: "" }, "conformers").molecules;
    expect(mols.map((m) => [m.drawnFrom, m.drawnAs])).toEqual([[[11, 12, 13], "drawn"]]);
    // (each kept once first: a search's conformers have no shares while copies may be among them - workflow/copies)
    const once = runMeno("duplicates", setEntries(mols.map((m, i) => ({ ...m, id: i + 1, at: { x: 0, y: 0 } })), "conformers"), "conformers");
    if (!once.ok) throw new Error(once.said);
    const populated = runMeno("populations", once.kept as SetEntry[], "conformers");
    if (!populated.ok) throw new Error(populated.said);
    const shared = resultsOf(populated, "populations").molecules;
    expect(shared.map((m) => [m.drawnFrom, m.drawnAs, m.shares?.length])).toEqual([[[11, 12, 13], "drawn", 2]]);
    for (const e of setEntries(mols.map((m, i) => ({ ...m, id: i + 1, at: { x: 0, y: 0 } })), "conformers")) expect(e.properties).toMatchObject(properties);
    for (const e of setEntries(shared.map((m, i) => ({ ...m, id: i + 1, at: { x: 0, y: 0 } })), "conformers")) expect(e.properties).toMatchObject(properties);
  });
});

describe("surfaces a job wrote, in cube files Meno reads itself", () => {
  it("are taken, one list for each entry: each row its file, the value it is drawn at, and what colours it", () => {
    const row = { label: "Promolecular density", file: "NCI-grad.cube", iso: 0.3, colour: { file: "NCI-dens.cube", from: -7, to: 7, label: "sign(λ2)ρ × 100 (a.u.)" } };
    expect(readCollected({ surfaces: [{ name: "Non-covalent interactions", rows: [row] }] }, 1)).toEqual({ surfaces: [{ name: "Non-covalent interactions", rows: [row] }] });
  });

  it("are refused where they cannot be read: a file outside the job's folder, a scale that runs nowhere, one too few", () => {
    const one = (r: Record<string, unknown>) => readCollected({ surfaces: [{ name: "NCI", rows: [{ label: "x", file: "a.cube", ...r }] }] }, 1);
    expect(one({ file: "../a.cube" })).toHaveProperty("why");
    expect(one({ colour: { file: "b.cube", from: 1, to: 1 } })).toHaveProperty("why");
    expect(one({ colour: { file: "/b.cube", from: 0, to: 1 } })).toHaveProperty("why");
    expect(one({})).toEqual({ surfaces: [{ name: "NCI", rows: [{ label: "x", file: "a.cube" }] }] });
    expect(readCollected({ surfaces: [] }, 1)).toHaveProperty("why");
  });
});

describe("the files a step takes besides", () => {
  const held = async (sha256: string) => (sha256 === "abc" ? { name: "water.molden", text: "[Molden Format]" } : undefined);
  it("are an entry's molecule's output, where it is of a kind the step takes - and the entry its last geometry", async () => {
    const source = { name: "water.molden", sha256: "abc", kind: "molden" };
    expect(await entryFiles({ last: true }, [source], ["molden", "wfx"], held)).toEqual([{ kind: "molden", name: "water.molden", text: "[Molden Format]" }]);
    // (of no kind it takes; not its last geometry; held nowhere; read from nothing)
    expect(await entryFiles({ last: true }, [{ ...source, kind: "quanta" }], ["molden"], held)).toEqual([]);
    expect(await entryFiles({ last: false }, [source], ["molden"], held)).toEqual([]);
    expect(await entryFiles({ last: true }, [{ ...source, sha256: "def" }], ["molden"], held)).toEqual([]);
    expect(await entryFiles({ last: true }, [undefined], ["molden"], held)).toEqual([]);
    expect(await entryFiles({ last: true }, [source], [], held)).toEqual([]);
  });

  it("are the wavefunction kept with an entry's molecule, where its output is of no kind the step takes", async () => {
    // (Quanta's output read, its orbitals kept as a Molden file beside it)
    const output = { name: "water.out", sha256: "out", kind: "quanta" };
    const wavefunction = { name: "water.molden", sha256: "abc", kind: "molden" };
    expect(await entryFiles({ last: true }, [output, wavefunction], ["molden", "wfx"], held)).toEqual([{ kind: "molden", name: "water.molden", text: "[Molden Format]" }]);
    expect(await entryFiles({ last: true }, [output, undefined], ["molden"], held)).toEqual([]);
  });
});

describe("a conformer search", () => {
  it("searches each compound of a conformer set once, from its first conformer - each entry of a compound set", () => {
    const e = (compound: number, number: number) => ({ ...WATER, compound, number });
    expect(jobEntries("conformers", [e(0, 1), e(0, 2), e(1, 1)], "conformers").map((x) => [x.compound, x.number])).toEqual([
      [0, 1],
      [1, 1],
    ]);
    expect(jobEntries("conformers", [e(0, 1), e(1, 1)], "molecules")).toHaveLength(2);
    expect(jobEntries("optimise", [e(0, 1), e(0, 2)], "conformers")).toHaveLength(2);
  });

  it("makes each geometry it gave a conformer of the compound, numbered in order", () => {
    const out = { schema: 1, program: "Sketchkit", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[], [0, 0, 0.1, 0, 0.7, 0.6, 0, -0.7, 0.6]], energies: [-1, -0.99] };
    const made = conformersWorked({ ...WATER, compound: 3 }, out, ["sketchkit 2026.03.6"]);
    if (isFailure(made)) throw new Error(made.why);
    expect(made.map((w) => [w.compound, w.number, w.energy])).toEqual([
      [3, 1, -1],
      [3, 2, -0.99],
    ]);
    expect(made[0].calc).toMatchObject({ program: "Sketchkit" });
  });

  it("keeps a search's results - of its run, how it took conformers as one - with the conformer set; a job per conformer's, with none", () => {
    const rmsd = { id: "search.rmsd", on: "molecule", group: "Same conformer", label: "RMSD threshold", value: 0.125, unit: "Å" };
    const out = { schema: 1, program: "Confsweep", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[], [0, 0, 0.1, 0, 0.7, 0.6, 0, -0.7, 0.6]], energies: [-1, -0.99], results: [rmsd] };
    const made = conformersWorked(WATER, out, ["confsweep 3.0"]);
    if (isFailure(made)) throw new Error(made.why);
    const [m] = resultsOf({ ok: true, holds: "conformers", kept: made, aside: [], said: "" }, "conformers").molecules;
    expect(m.calc?.results?.map((r) => [r.id, r.on === "molecule" ? r.value : null])).toEqual([["search.rmsd", 0.125]]);
    // (the same conformers, each a job of its own: what the first's found is of it alone, not the compound's)
    expect(resultsOf({ ok: true, holds: "conformers", kept: made, aside: [], said: "" }, "frequencies").molecules[0].calc?.results).toBeUndefined();
  });

  it("sets aside what Meno's checks find, saying so in how each one kept was made - its degeneracy kept, no populations of fewer", () => {
    // (Pd at the origin, its Cl and P each at its covalent length; the second conformer with its P at 1.3 of its own: a bond lost)
    const [pdCl, pdP] = [covalentLength("Pd", "Cl", 1)!, covalentLength("Pd", "P", 1)!];
    const at = (p: number, z = 0) => [pdCl, 0, z, 0, 0, 0, 0, p * pdP, 0];
    const pd: SetEntry = {
      compound: 0,
      number: 1,
      atoms: [
        { el: "Cl", x: pdCl, y: 0, z: 0 },
        { el: "Pd", x: 0, y: 0, z: 0 },
        { el: "P", x: 0, y: pdP, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 1 },
      ],
      xyz: at(1),
    };
    const g = holdsGraphOf3d(pd.atoms, pd.bonds, COORDINATION_BOND);
    const checks = madeChecks(g.atoms, g.bonds, metalHolds(g.atoms, g.bonds));
    const out = { schema: 1, program: "Sketchkit", atoms: ["Cl", "Pd", "P"], frames: [at(1), at(1.3), at(1, 0.1)], energies: [-1, -0.9, -0.95], populations: [0.5, 0.2, 0.3], degeneracies: [1, 2, 3] };
    const made = conformersWorked(pd, out, ["sketchkit 2026.03.6"], undefined, checks);
    if (isFailure(made)) throw new Error(made.why);
    expect(made.map((w) => [w.number, w.energy, w.degeneracy, w.share])).toEqual([
      [1, -1, 1, undefined],
      [2, -0.95, 3, undefined],
    ]);
    for (const w of made) expect(w.keep?.made?.how).toEqual([{ label: "Set aside", text: expect.stringMatching(/^1 of 3: a bond to a metal far from its length \(the worst: Pd-P at /) }]);
    // (none set aside: as it came, its populations with it)
    const whole = conformersWorked(pd, { ...out, frames: [at(1), at(1, 0.2), at(1, 0.1)] }, [], undefined, checks);
    if (isFailure(whole)) throw new Error(whole.why);
    expect(whole.map((w) => w.share)).toEqual([0.5, 0.2, 0.3]);
    expect(whole[0].keep).toBeUndefined();
  });

  it("keeps the program's own populations, where it gives one for each conformer", () => {
    const out = { schema: 1, program: "Confsweep", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[], [0, 0, 0.1, 0, 0.7, 0.6, 0, -0.7, 0.6]], energies: [-1, -0.99], populations: [0.7, 0.3] };
    const made = conformersWorked(WATER, out, []);
    if (isFailure(made)) throw new Error(made.why);
    expect(made.map((w) => w.share)).toEqual([0.7, 0.3]);
    // (and each one's degeneracy, kept with the molecule for a Boltzmann weight to count in)
    const counted = conformersWorked(WATER, { ...out, degeneracies: [1, 2] }, []);
    if (isFailure(counted)) throw new Error(counted.why);
    expect(counted.map((w) => w.degeneracy)).toEqual([1, 2]);
    expect(resultsOf({ ok: true, holds: "conformers", kept: counted, aside: [], said: "" }, "conformers").molecules[0]).toMatchObject({ degeneracies: [1, 2], countsFrom: "search" });
    // (what the molecule searched counted before, or whose symmetry it said, is none of what the search made)
    const anew = conformersWorked({ ...WATER, degeneracy: 2, mirror: [0, 2, 1], countsFrom: "search", symmetryNumber: 2 }, out, []);
    if (isFailure(anew)) throw new Error(anew.why);
    expect(anew.map((w) => [w.degeneracy, w.mirror, w.countsFrom, w.symmetryNumber])).toEqual([[undefined, undefined, undefined, undefined], [undefined, undefined, undefined, undefined]]);
    // (all one, or not a whole number for each: none kept)
    expect(resultsOf({ ok: true, holds: "conformers", kept: made, aside: [], said: "" }, "conformers").molecules[0].degeneracies).toBeUndefined();
    const odd = conformersWorked(WATER, { ...out, degeneracies: [1, 1.5] }, []);
    if (isFailure(odd)) throw new Error(odd.why);
    expect(odd.map((w) => w.degeneracy)).toEqual([undefined, undefined]);
    const without = conformersWorked(WATER, { ...out, populations: [0.7] }, []);
    if (isFailure(without)) throw new Error(without.why);
    expect(without.map((w) => w.share)).toEqual([undefined, undefined]);
    // (as the molecule's own shares, in its conformer set)
    expect(resultsOf({ ok: true, holds: "conformers", kept: made, aside: [], said: "" }, "conformers").molecules[0].shares).toEqual([0.7, 0.3]);
  });

  it("keeps each conformer's imaginary frequencies, as its frequency job judged them, with that conformer - not with the compound", () => {
    // (Confsweep's conformers, then each one's frequencies by tightbind: the second a saddle point)
    const conformers: SetEntry[] = [WATER, { ...WATER, number: 2 }];
    const out = (imaginary: number[]) => ({ schema: 1, program: "tightbind", atoms: ["O", "H", "H"], frames: [WATER.xyz as number[]], energies: [-1], imaginary });
    const done = conformers.map((e, i) => workedOf("frequencies", e, out(i === 1 ? [-391.27] : []), ["tightbind 6.7.1"]));
    if (done.some(isFailure)) throw new Error("not done");
    const [m] = resultsOf({ ok: true, holds: "conformers", kept: done as Worked[], aside: [], said: "" }, "frequencies").molecules;
    // (the first judged none: none, apart from not judged)
    expect(m.imaginary).toEqual([[], [-391.27]]);
    expect(m.calc?.imaginary).toBeUndefined();
    // (taken on: the second named as no minimum)
    expect(setEntries([{ ...m, id: 2, at: { x: 0, y: 0 } }], "conformers").map((e) => e.imaginary)).toEqual([[], [-391.27]]);
    expect(setEntries([{ ...m, id: 2, at: { x: 0, y: 0 } }], "conformers").map((e) => e.calc?.imaginary)).toEqual([undefined, undefined]);
  });

  it("takes what a plugin kept at once by place - never one it was not given", () => {
    expect(readKept({ kept: [2, 0, 2] }, 3)).toEqual([0, 2]);
    expect(readKept({ kept: [3] }, 3)).toBe("It said nothing Meno can take");
    expect(readKept({}, 3)).toBe("It said nothing Meno can take");
  });
});

describe("a lone atom its plugin's program takes none of", () => {
  const SODIUM: SetEntry = { compound: 2, number: 3, atoms: [{ el: "Na", x: 1, y: 2, z: 3, charge: 1 }], bonds: [], xyz: [1, 2, 3], charge: 1, multiplicity: 1, energy: -0.2, partOf: true, calc: { program: "tightbind", method: "TB2" } as SetEntry["calc"] };

  it("passes through Conformers and Optimise alone, where the plugin says so - never a molecule of more atoms", () => {
    expect(passesAsLone("conformers", true, SODIUM)).toBe(true);
    expect(passesAsLone("optimise", true, SODIUM)).toBe(true);
    expect(passesAsLone("energy", true, SODIUM)).toBe(false);
    expect(passesAsLone("optimise", undefined, SODIUM)).toBe(false);
    expect(passesAsLone("optimise", true, WATER)).toBe(false);
  });

  it("comes as it was - its charge and spin kept, no energy or calculation, none having been run - said so on it", () => {
    const optimised = passedAsLone("optimise", SODIUM);
    expect(optimised).toMatchObject({ compound: 2, number: 3, xyz: [1, 2, 3], charge: 1, multiplicity: 1, partOf: true });
    expect(optimised.energy).toBeUndefined();
    expect(optimised.calc).toBeUndefined();
    expect(optimised.keep?.made?.how).toEqual([{ label: "Optimise", text: "one atom: nothing to optimise, no energy" }]);
    // (through Conformers: its compound's only conformer, whole)
    const found = passedAsLone("conformers", SODIUM);
    expect(found).toMatchObject({ compound: 2, number: 1 });
    expect(found.partOf).toBeUndefined();
    expect(found.keep?.made?.how).toEqual([{ label: "Conformers", text: "one atom: its only conformer" }]);
  });

  it("is said on the step's line in what it is", () => {
    expect(passedSaid("conformers", 1)).toBe("one atom: its only conformer");
    expect(passedSaid("conformers", 2)).toBe("2 lone atoms: each its only conformer");
    expect(passedSaid("optimise", 3)).toBe("3 lone atoms: nothing to optimise, no energy");
    expect(passedSaid("optimise", 0)).toBeNull();
    expect(passedSaid("energy", 1)).toBeNull();
  });
});

describe("the solvation a step asked for", () => {
  const ALPB = { says: "ALPB({solvent})", none: { id: "solvent", is: "none" } };

  it("is its manifest's words, each option's value put in - none where they ask for none, unsaid where it says no solvation", () => {
    expect(solvationAsked(ALPB, { method: "TB2", solvent: "water" })).toBe("ALPB(water)");
    expect(solvationAsked(ALPB, { solvent: "none" })).toBe("none");
    expect(solvationAsked({ says: "{solvation}({solvent})", none: { id: "solvation", is: "none" } }, { solvation: "SMD", solvent: "chloroform" })).toBe("SMD(chloroform)");
    expect(solvationAsked(undefined, { solvent: "water" })).toBeUndefined();
    // (an option it names with no value: nothing asked, never "ALPB()")
    expect(solvationAsked(ALPB, { method: "TB2" })).toBeUndefined();
    expect(solvationAsked({ says: "{solvation}({solvent})", none: { id: "solvation", is: "none" } }, { solvation: "SMD" })).toBeUndefined();
  });

  it("holds what an output says it ran in to it: the same words in any case, or those with more after a comma - else refused, saying both", () => {
    expect(notAsAsked("ALPB(water)", "ALPB(water)")).toBeNull();
    expect(notAsAsked("ALPB(water)", "alpb(Water)")).toBeNull();
    expect(notAsAsked("ALPB(water)", "ALPB(water), reference state gsolv [1 M gas/solution]")).toBeNull();
    expect(notAsAsked("none", "none")).toBeNull();
    expect(notAsAsked("ALPB(water)", "ALPB(acetone)")).toEqual({ kind: "refused", why: "It ran in ALPB(acetone), not in ALPB(water) as asked" });
    expect(notAsAsked("ALPB(water)", "none")).toEqual({ kind: "refused", why: "It ran in the gas phase, not in ALPB(water) as asked" });
    expect(notAsAsked("none", "ALPB(thf)")).toEqual({ kind: "refused", why: "It ran in ALPB(thf), not in the gas phase as asked" });
    // (more words without a comma: another name going on, not as asked; the gas phase takes nothing after it)
    expect(notAsAsked("ALPB(water)", "ALPB(water) reference")?.kind).toBe("refused");
    expect(notAsAsked("ALPB(water)", "ALPB(water)x")?.kind).toBe("refused");
    expect(notAsAsked("none", "none, something")?.kind).toBe("refused");
    // (another model, the same solvent: not as asked)
    expect(notAsAsked("ALPB(water)", "GBSA(water)")?.kind).toBe("refused");
    // (not said: not held to it - nor where the step asks nothing)
    expect(notAsAsked("ALPB(water)", undefined)).toBeNull();
    expect(notAsAsked(undefined, "ALPB(water)")).toBeNull();
  });
});

describe("what a step that ran jobs says", () => {
  it("says how long, and its energy - or how many of how many", () => {
    expect(clock(42_000)).toBe("0:42");
    expect(clock(723_000)).toBe("12:03");
    expect(clock(3_723_000)).toBe("1:02:03");
    expect(hartrees(-42.108712)).toBe("−42.108712 Eh");
    expect(hartrees(-0.0000001)).toBe("0.000000 Eh");
    expect(doneSaid([{ ...WATER, energy: -5.07054 }], 1, 12_000)).toBe("0:12 · E −5.070540 Eh");
    expect(doneSaid([WATER, WATER], 3, 65_000)).toBe("1:05 · 2 of 3");
  });

  it("says where it held anything as it converged - restraints held exactly before atoms held alone, as the entries' converged says it", () => {
    const row = { kind: "dihedral" as const, atoms: [2, 0, 1, 3], value: -60, exact: true as const };
    const free = { ...WATER, energy: -5.07, converged: convergedAt("optimisation", WATER.xyz) };
    const atoms = { ...WATER, energy: -5.07, converged: convergedAt("optimisation with atoms held", WATER.xyz, [0]) };
    const rows = { ...WATER, energy: -5.07, converged: convergedAt("saddle point optimisation with restraints held", WATER.xyz, [], [row]) };
    expect(doneSaid([rows] as Worked[], 1, 12_000)).toBe("0:12 · E −5.070000 Eh · with restraints held");
    expect(doneSaid([atoms] as Worked[], 1, 12_000)).toBe("0:12 · E −5.070000 Eh · with atoms held");
    expect(doneSaid([free] as Worked[], 1, 12_000)).toBe("0:12 · E −5.070000 Eh");
    // (of several: restraints where any held them, else atoms where any held them)
    expect(doneSaid([free, atoms, rows] as Worked[], 3, 65_000)).toBe("1:05 · 3 of 3 · with restraints held");
    expect(doneSaid([free, atoms] as Worked[], 3, 65_000)).toBe("1:05 · 2 of 3 · with atoms held");
  });
});

describe("a molecule whose frames are a path", () => {
  it("is one entry in a set - its last geometry, with its energy - not one for each frame", () => {
    const path: Omit<Molecule3D, "id"> = {
      atoms: WATER.atoms.map((a) => ({ ...a })),
      bonds: WATER.bonds.map((b) => ({ ...b })),
      frames: [[0, 0, 0, 0, 0.7, 0.6, 0, -0.7, 0.6], [0, 0, 0, 0, 0.77, 0.58, 0, -0.77, 0.58]],
      energies: [-5.0, -5.06, -5.07],
      path: true,
      at: { x: 0, y: 0 },
    };
    let doc = addMolecule3d(emptyWorkspaceDocument(), path);
    doc = addSet(doc, { x0: -3, y0: -3, x1: 3, y1: 3 });
    expect(countOf(doc, doc.sets![0])).toMatchObject({ holds: "molecules", entries: 1 });
    const [entry, ...more] = setEntries(doc.molecules3d!, "molecules");
    expect(more).toEqual([]);
    expect(entry.xyz).toEqual(path.frames![1]);
    expect(entry.energy).toBe(-5.07);
  });
});

describe("a compound split by failures", () => {
  // (three compounds of a conformer set, each conformer optimised: a's first two done and its third failed; b's all
  //  done; c's all failed)
  const water = (compound: number, number: number, failed?: boolean): Worked => ({
    compound,
    number,
    atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93 + 0.01 * number, z: 0 }],
    bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }],
    xyz: [0, 0, 0, 0.96, 0, 0, -0.24, 0.93 + 0.01 * number, 0],
    energy: -76 - 0.001 * number,
    ...(failed ? { failed: { kind: "not-converged" as const, why: "not converged" } } : {}),
  });
  const done = [water(0, 1), water(0, 2), water(1, 1), water(1, 2)];
  const failed = [water(0, 3, true), water(2, 1, true), water(2, 2, true)];

  it("marks what was done of it, and what failed, each a part of it - a compound all done, or all failed, as it came", () => {
    const out = splitByFailures("optimise", "conformers", done, failed);
    expect(out.worked.map((e) => [e.compound, e.number, !!e.partOf])).toEqual([[0, 1, true], [0, 2, true], [1, 1, false], [1, 2, false]]);
    expect(out.failed.map((e) => [e.compound, e.number, !!e.partOf])).toEqual([[0, 3, true], [2, 1, false], [2, 2, false]]);
    // (so its molecule is a part, and its chip shows no shares over the two done as if they were the compound's)
    const { molecules } = resultsOf({ ok: true, holds: "conformers", kept: out.worked, aside: [], said: "" }, "optimise");
    expect(molecules.map((m) => !!m.partOf)).toEqual([true, false]);
  });

  it("marks none of a search's conformers, found anew and whole, nor of a set of molecules, of no search", () => {
    expect(splitByFailures("conformers", "conformers", done, failed).worked.some((e) => e.partOf)).toBe(false);
    expect(splitByFailures("optimise", "molecules", done, failed).worked.some((e) => e.partOf)).toBe(false);
  });
});
