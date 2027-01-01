import { describe, expect, it } from "vitest";
import type { Restraint } from "../../../../lib/entry";
import { restraintsTable } from "../../../../lib/steps/restraints";
import { OWN_NUMBERING } from "../../../../lib/steps/numbering";
import { factor } from "../../../../lib/units";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { RESTRAINTS_INPUT } from "../workflow/kinds";
import { holdTable } from "../workflow/model";
import { offeredSteps } from "../workflow/offered";
import { entryOfSet, setEntries, setMolecules, unlikeMade } from "../workflow/entries";
import { tableRows } from "../workflow/setTable";
import { chipDetails, MADE_GROUP } from "../utils/chipSaid";
import { propertyColumns } from "../../../../lib/table";
import { connectStoreToDocument, createEditorStore } from ".";
import "../parts/all";

/** *Minimise with restraints* done by Meno itself, through the step: known shapes and energies, which force field did what, what is held, what goes out of *Failed* and why. */

const RADIAN = Math.PI / 180;
type P = [number, number, number];
/** A molecule as the store holds one: `centres`, the rings bound to a metal at their middles, whose bonds are no bonds of its own; `frames`, its other conformers. */
type Mol = { atoms: { el: string; at: P; charge?: number; radical?: "doublet" }[]; bonds: [number, number, number][]; centres?: { metal: number; atoms: number[] }[]; frames?: P[][] };
const add = (a: P, b: P, k = 1): P => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const less = (a: P, b: P): P => add(a, b, -1);
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P): P => add([0, 0, 0], a, 1 / Math.hypot(...a));

/** The atom `r` from c, at `angle` to b, `turn` degrees about b-c from a. */
function next(a: P, b: P, c: P, r: number, angle: number, turn: number): P {
  const along = unit(less(c, b));
  const n = unit(cross(less(b, a), along));
  const m = cross(n, along);
  const [t, u] = [angle * RADIAN, turn * RADIAN];
  return add(add(add(c, along, -r * Math.cos(t)), m, r * Math.sin(t) * Math.cos(u)), n, r * Math.sin(t) * Math.sin(u));
}
/** `m` with each carbon's missing hydrogens put on, four bonds each: about its bonds already there. */
function withHydrogens(m: Mol): Mol {
  const out: Mol = { ...m, atoms: [...m.atoms], bonds: [...m.bonds] };
  m.atoms.forEach(({ el, at }, i) => {
    if (el !== "C") return;
    const to = m.bonds.flatMap(([a, b, order]) => (a === i ? [{ j: b, order }] : b === i ? [{ j: a, order }] : []));
    const free = 4 - to.reduce((s, x) => s + x.order, 0);
    const put = (p: P) => out.bonds.push([i, out.atoms.push({ el: "H", at: p }) - 1, 1]);
    const [u, v] = to.map(({ j }) => unit(less(m.atoms[j].at, at)));
    if (free === 2) for (const s of [1, -1]) put(add(add(at, unit(add(u, v)), -0.63), unit(cross(u, v)), 0.89 * s));
    else if (free === 1) put(add(at, unit(add(u, v)), -1.09));
    else if (free === 3) {
      const [{ j }] = to;
      const beyond = m.bonds.flatMap(([a, b]) => (a === j && b !== i ? [b] : b === j && a !== i ? [a] : []))[0];
      const from = beyond == null ? add(m.atoms[j].at, [0.3, 1, 0.2]) : m.atoms[beyond].at;
      for (const turn of [60, 180, 300]) put(next(from, m.atoms[j].at, at, 1.09, 110, turn));
    }
  });
  return out;
}
const chain = (turn: number, middle: number): Mol => {
  const [a, b, c]: P[] = [[-0.5, 1.4, 0], [0, 0, 0], [middle === 2 ? 1.34 : 1.53, 0, 0]];
  return withHydrogens({ atoms: [a, b, c, next(a, b, c, 1.5, middle === 2 ? 125 : 112, turn)].map((at) => ({ el: "C", at })), bonds: [[0, 1, 1], [1, 2, middle], [2, 3, 1]] });
};
const ring = (heights: readonly number[]): Mol =>
  withHydrogens({ atoms: heights.map((z, i) => ({ el: "C", at: [1.45 * Math.cos((i * Math.PI) / 3), 1.45 * Math.sin((i * Math.PI) / 3), z] })), bonds: heights.map((_, i) => [i, (i + 1) % 6, 1]) });
const ethane = (): Mol => {
  const m = withHydrogens({ atoms: [{ el: "C", at: [0, 0, 0] }, { el: "C", at: [1.53, 0, 0] }], bonds: [[0, 1, 1]] });
  // (its far methyl turned to stand eclipsed)
  const near = m.atoms.slice(2, 5).map((h) => h.at);
  return { ...m, atoms: m.atoms.map((x, i) => (i < 5 ? x : { ...x, at: [1.53 - near[i - 5][0], near[i - 5][1], near[i - 5][2]] })) };
};
const water = (x: number): Mol => ({ atoms: [{ el: "O", at: [x, 0, 0] }, { el: "H", at: [x, 0.76, 0.59] }, { el: "H", at: [x, -0.76, 0.59] }], bonds: [[0, 1, 1], [0, 2, 1]] });
/** `n` atoms on one, by the places and the elements given, each by a single bond. */
const around = (el: string, others: readonly [string, P][], charge = 0): Mol => ({ atoms: [{ el, at: [0, 0, 0], charge }, ...others.map(([x, at]) => ({ el: x, at }))], bonds: others.map((_, k) => [0, k + 1, 1]) });
const borane = (): Mol => around("B", [["F", [1.4, 0, 0.1]], ["F", [-0.65, 1.13, 0]], ["F", [-0.65, -1.13, 0]]]);
/** Ferrocene as its drawing's 3D form is held: iron(II) and two rings with a charge each, bound at their middles, too far off and turned by 20 degrees. */
function ferrocene(): Mol {
  const m: Mol = { atoms: [{ el: "Fe", at: [0, 0, 0], charge: 2 }], bonds: [], centres: [] };
  for (const side of [1, -1]) {
    const c = m.atoms.length;
    for (const [el, r] of [["C", 1.25], ["H", 2.33]] as const)
      for (let k = 0; k < 5; k++) m.atoms.push({ el, at: [r * Math.cos((72 * k + 10 * side) * RADIAN), r * Math.sin((72 * k + 10 * side) * RADIAN), 1.8 * side], ...(el === "C" && k === 4 ? { charge: -1 } : {}) });
    for (let k = 0; k < 5; k++) m.bonds.push([c + k, c + ((k + 1) % 5), k === 0 || k === 2 ? 2 : 1], [c + k, c + 5 + k, 1]);
    m.centres!.push({ metal: 0, atoms: [0, 1, 2, 3, 4].map((k) => c + k) });
  }
  return m;
}
/** A propyltrihydroborate: butane's shape, boron with a charge in its first carbon's place, turned by `turn` about its middle bond. */
const borate = (turn: number): Mol => {
  const m = chain(turn, 1);
  return { ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, el: "B", charge: -1 })) };
};
const together = (a: Mol, b: Mol): Mol => ({ atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds.map(([x, y, o]): [number, number, number] => [x + a.atoms.length, y + a.atoms.length, o])] });

/** A page with `mols` in one set, each tagged by its place, a step of Meno's wired to it, holding `rows` for the first. */
function page(mols: readonly Mol[], rows: readonly Restraint[] = [], options: Record<string, string | number> = {}) {
  const doc = createWorkspaceDocument();
  mols.forEach((m, k) =>
    doc.edit("put", (d) =>
      addMolecule3d(d, {
        atoms: m.atoms.map(({ el, at: [x, y, z], charge, radical }) => ({ el, x, y, z, ...(charge ? { charge } : {}), ...(radical ? { radical } : {}) })),
        bonds: m.bonds.map(([a1, a2, order]) => ({ a1, a2, order })),
        ...(m.centres ? { centres: m.centres, drawnAs: `drawing ${k}` } : {}),
        ...(m.frames ? { frames: m.frames.map((f) => f.flat()), conformerSet: true } : {}),
        properties: [m.atoms, ...(m.frames ?? [])].map(() => ({ start: { value: `p${k}`, unit: "none", status: "computed" } })),
        at: { x: 3 * k, y: 0 },
      } as never),
    ),
  );
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const set = st().addSet({ x0: -3, y0: -3, x1: 3 * mols.length, y1: 3 });
  const step = st().addStep("minimise", "meno", 2000, 0);
  st().updateStep(step, { options });
  st().connect({ set }, step);
  if (rows.length) {
    const table = restraintsTable(rows.map((restraint) => ({ restraint, why: "asked", for: "p0", on: "start", numbering: OWN_NUMBERING })), mols.slice(1).map((_, k) => ({ for: `p${k + 1}`, on: "start", numbering: OWN_NUMBERING, why: "none" })));
    doc.edit("table", (d) => holdTable({ ...d, sets: [...(d.sets ?? []), { id: 900, x0: 0, y0: 50, x1: 5, y1: 55 }] } as typeof d, 900, table));
    st().connect({ set: 900 }, step, RESTRAINTS_INPUT.id);
  }
  const given = (exit: string) => {
    const s = st().sets.find((x) => x.made?.step === step && x.made.exit === exit);
    return s ? setMolecules(st(), s) : [];
  };
  return { st, doc, step, given, ran: () => st().steps.find((s) => s.id === step)!.ran! };
}
const at = (m: { atoms: readonly { x: number; y: number; z: number }[] }, i: number): P => [m.atoms[i].x, m.atoms[i].y, m.atoms[i].z];
const apart = (m: Parameters<typeof at>[0], i: number, j: number) => Math.hypot(...less(at(m, i), at(m, j)));
function dihedral(m: Parameters<typeof at>[0], [i, j, k, l]: readonly number[]): number {
  const [f, b, h] = [less(at(m, j), at(m, i)), less(at(m, k), at(m, j)), less(at(m, l), at(m, k))];
  const [p, q] = [cross(f, b), cross(b, h)];
  return Math.atan2(Math.hypot(...b) * dot(f, q), dot(p, q)) / RADIAN;
}
const kcal = (m: { energies?: readonly (number | null)[]; calc?: unknown }) => m.energies![0]! * factor("Eh", "kcal/mol");

describe("Minimise with restraints, done by Meno", () => {
  it("is offered by Meno with no plugin added", () => {
    const { st } = page([ethane()]);
    expect(offeredSteps(st()).find((g) => g.by === "meno")!.steps.map((s) => s.kind)).toContain("minimise");
  });

  it("turns ethane from eclipsed to staggered, and says what it did", async () => {
    const { st, step, given, ran } = page([ethane()]);
    await st().runStep(step);
    // (its energy the one the force field's own known answers give it: -4.734 kcal/mol)
    expect(ran()).toMatchObject({ ok: true, said: expect.stringContaining("E \u22120.007545 Eh") });
    const [m] = given("out");
    expect(Math.abs(Math.abs(dihedral(m, [2, 0, 1, 5])) - 60) % 120).toBeCloseTo(0, 2);
    expect(m.calc).toMatchObject({ program: "Meno", method: "MMFF94", optimised: true });
    expect(given("failed")).toEqual([]);
  });

  it("brings cyclohexane's boat to the twist-boat, some 6 kcal/mol over the chair, each its own entry in the order given", async () => {
    const { st, step, given } = page([ring([0.5, 0, 0, 0.5, 0, 0]), ring([0.25, -0.25, 0.25, -0.25, 0.25, -0.25])]);
    await st().runStep(step);
    const [boat, chair] = given("out");
    const turns = (m: typeof boat) => [0, 1, 2, 3, 4, 5].map((i) => Math.abs(dihedral(m, [0, 1, 2, 3].map((k) => (i + k) % 6)))).sort((a, b) => a - b);
    for (const t of turns(chair)) expect(Math.abs(t - 55)).toBeLessThan(2);
    // (two torsions of some 60 degrees, four of some 30: the twist-boat's)
    expect(turns(boat).map((t) => Math.round(t / 30))).toEqual([1, 1, 1, 1, 2, 2]);
    expect(kcal(boat) - kcal(chair)).toBeGreaterThan(5);
    expect(kcal(boat) - kcal(chair)).toBeLessThan(7);
  });

  it("holds butane at 60 degrees and says by how much it missed; its energy the field's, above its own gauche's by little", async () => {
    const hold: Restraint = { kind: "dihedral", atoms: [0, 1, 2, 3], value: 60, strength: 1000 };
    const { st, step, given } = page([chain(180, 1), chain(65, 1)], [hold]);
    await st().runStep(step);
    const [held, free] = given("out");
    expect(dihedral(held, [0, 1, 2, 3])).toBeCloseTo(60, 0);
    expect(Math.abs(dihedral(free, [0, 1, 2, 3]))).toBeGreaterThan(61);
    expect(held.calc).toMatchObject({ method: "MMFF94, restrained", results: [expect.objectContaining({ label: "Largest torsion miss" })] });
    expect(free.calc).toMatchObject({ method: "MMFF94" });
    expect(kcal(held) - kcal(free)).toBeGreaterThan(0);
    expect(kcal(held) - kcal(free)).toBeLessThan(0.5);
    // (where it was first held, for a later step to start from)
    expect(held.properties![0]!.restraints!.value).toMatchObject({ restraints: [], start: expect.any(Array) });
  });

  it("holds two molecules at a distance", async () => {
    const { st, step, given } = page([together(water(0), water(6))], [{ kind: "distance", atoms: [0, 3], value: 4, strength: 500 }]);
    await st().runStep(step);
    expect(apart(given("out")[0], 0, 3)).toBeCloseTo(4, 1);
  });

  it("leaves a fixed atom where it was to the last digit, the others coming to rest about it", async () => {
    const m = ring([0.5, 0, 0, 0.5, 0, 0]);
    const { st, step, given } = page([m], [{ kind: "fixed", atoms: [0, 7] }]);
    await st().runStep(step);
    const [out] = given("out");
    for (const i of [0, 7]) expect(at(out, i)).toEqual(m.atoms[i].at);
    expect(at(out, 1)).not.toEqual(m.atoms[1].at);
  });

  it("goes by the field chosen, and says so on the molecule alone", async () => {
    for (const field of ["MMFF94", "MMFF94s", "UFF"]) {
      const { st, step, given, ran } = page([ethane()], [], { field });
      await st().runStep(step);
      expect(given("out")[0].calc).toMatchObject({ method: field, optimised: true });
      expect(given("out")[0].made).toBeUndefined();
      expect(ran().said).toMatch(/Eh$/);
    }
  });

  it("does a molecule MMFF94 has no numbers for by UFF, the others by MMFF94, and says which and why", async () => {
    const { st, step, given, ran } = page([borane(), ethane()]);
    await st().runStep(step);
    expect(given("failed")).toEqual([]);
    expect(ran()).toMatchObject({ ok: true, said: expect.stringMatching(/ \u00b7 2 of 2 \u00b7 1 by UFF$/) });
    const [b, c] = given("out");
    // (measured: 1.31 A, flat)
    for (const i of [1, 2, 3]) expect(Math.abs(apart(b, 0, i) - 1.31)).toBeLessThan(0.01);
    expect(dot(less(at(b, 1), at(b, 0)), cross(less(at(b, 2), at(b, 0)), less(at(b, 3), at(b, 0))))).toBeCloseTo(0, 2);
    expect([b.calc!.method, c.calc!.method]).toEqual(["UFF", "MMFF94"]);
    // (why, in what the molecule says of how it was made; nothing of one done as asked)
    const row = { label: "Force field", text: "UFF: MMFF94 has no atom type for boron with a bond (B1)" };
    expect([b.made, c.made]).toEqual([{ how: [row] }, undefined]);
    expect(chipDetails({ count: 1, made: b.made } as never, 0)).toEqual([{ group: MADE_GROUP, rows: [row], folded: true }]);
    // (and in its set's table, what each energy is from)
    expect(tableRows(given("out"), "molecules").map((r) => r.from)).toEqual(["Meno \u00b7 UFF", "Meno \u00b7 MMFF94"]);
  });

  it("never sets the energies of two fields against one another", async () => {
    const { st, step, given } = page([borane(), ethane(), chain(65, 1)]);
    await st().runStep(step);
    // (a table's columns: one for each field)
    const columns = propertyColumns(setEntries(given("out"), "molecules").map((e, i) => ({ own: () => "", properties: entryOfSet(e, String(i)).properties }))).columns;
    expect(columns.filter((c) => c.name.startsWith("energy")).map((c) => (c.kind === "number" ? c.by?.method : null))).toEqual(["UFF", "MMFF94"]);
    // (ranked together: none of them)
    const rank = st().addStep("rank", "meno", 4000, 0);
    st().updateStep(rank, { options: { property: "energy", order: "lowest first", keep: "1", within: "all" } });
    st().connect({ set: st().sets.find((s) => s.made?.step === step && s.made.exit === "out")!.id }, rank);
    await st().runStep(rank);
    expect(st().steps.find((s) => s.id === rank)!.ran!.said).toMatch(/^0 of 3 entries kept/);
    const rest = st().sets.find((s) => s.made?.step === rank && s.made.exit !== "out")!;
    expect(JSON.stringify(setMolecules(st(), rest).map((m) => m.properties))).toContain("differ in method: UFF");
  });

  it("has one field for all the conformers of a molecule, whose energies stay one list", async () => {
    const { st, step, given, ran } = page([{ ...borate(180), frames: [65, -65].map((t) => borate(t).atoms.map((a) => a.at)) }, { ...chain(180, 1), frames: [chain(65, 1).atoms.map((a) => a.at)] }]);
    await st().runStep(step);
    expect(ran().said).toMatch(/ 5 of 5 \u00b7 3 by UFF$/);
    const [b, c] = given("out");
    expect([b.calc!.method, b.energies!.length, c.calc!.method, c.energies!.length]).toEqual(["UFF", 3, "MMFF94", 2]);
    expect(b.energies!.every(Number.isFinite)).toBe(true);
    expect(b.made!.how[0].text).toMatch(/^UFF: MMFF94 .* \(B1\)$/);
    expect(unlikeMade(setEntries([b], "conformers"))).toBeNull();
  });

  it("brings ferrocene to its known shape from its rings bound at their middles, as its drawing's 3D form is held", async () => {
    const { st, step, given, ran } = page([ferrocene()]);
    await st().runStep(step);
    expect(ran()).toMatchObject({ ok: true, said: expect.stringMatching(/ Eh \u00b7 by UFF$/) });
    const [m] = given("out");
    // (Fe-C 2.05 to 2.06 A in crystals and the gas; each ring flat, and still bound at its middle)
    for (const { atoms } of ferrocene().centres!) {
      for (const i of atoms) expect(Math.abs(apart(m, 0, i) - 2.06)).toBeLessThan(0.02);
      expect(dihedral(m, atoms.slice(0, 4))).toBeCloseTo(0, 0);
    }
    expect(m.centres).toEqual(ferrocene().centres);
    expect(m.made!.how).toEqual([{ label: "Force field", text: "UFF: MMFF94 has nothing for a ring or chain bound through all its atoms (Fe1)" }]);
  });

  it("says why once where one step's results go into another", async () => {
    const { st, step, given } = page([borate(60)]);
    await st().runStep(step);
    const next = st().addStep("minimise", "meno", 4000, 0);
    st().connect({ set: st().sets.find((x) => x.made?.step === step && x.made.exit === "out")!.id }, next);
    await st().runStep(next);
    const [again] = setMolecules(st(), st().sets.find((x) => x.made?.step === next && x.made.exit === "out")!);
    expect(given("out")[0].made!.how.filter((h) => h.label === "Force field")).toHaveLength(1);
    expect(again.made!.how.filter((h) => h.label === "Force field").map((h) => h.text)).toEqual(["UFF: MMFF94 has no atom type for boron with a bond (B1)"]);
  });

  it("names the dummy atom alone of a metal complex that has one, not the middle of its ring", async () => {
    const m = ferrocene();
    m.atoms[6] = { ...m.atoms[6], el: "*" };
    const { st, step, given, ran } = page([m]);
    await st().runStep(step);
    expect([given("out").length, given("failed").length]).toEqual([0, 1]);
    expect(ran().said).toMatch(/\(\*7\)/);
  });

  it("takes a ring once that its bonds hold by each atom and its drawing at its middle too", async () => {
    const m = ferrocene();
    m.bonds.push(...m.centres!.flatMap(({ atoms }) => atoms.map((i): [number, number, number] => [0, i, 1])));
    const each = page([{ ...m, centres: undefined }]);
    const both = page([m]);
    for (const { st, step } of [each, both]) await st().runStep(step);
    expect(both.given("out")[0].energies).toEqual(each.given("out")[0].energies);
    for (const i of m.centres![0].atoms) expect(Math.abs(apart(both.given("out")[0], 0, i) - 2.06)).toBeLessThan(0.05);
  });

  it("does a proton, which has nothing to move for", async () => {
    const { st, step, given, ran } = page([{ atoms: [{ el: "H", at: [1, 2, 3], charge: 1 }], bonds: [] }]);
    await st().runStep(step);
    expect(ran().ok).toBe(true);
    expect(at(given("out")[0], 0)).toEqual([1, 2, 3]);
    expect(given("out")[0].atoms[0].charge).toBe(1);
  });

  it("does an open shell and an ion as what they are: the methyl radical comes flat", async () => {
    const methyl = around("C", [["H", [1, 0, 0.3]], ["H", [-0.5, 0.9, 0.3]], ["H", [-0.5, -0.9, 0.3]]]);
    methyl.atoms[0].radical = "doublet";
    const { st, step, given, ran } = page([methyl, around("O", [["H", [1.1, 0, 0]]], -1)]);
    await st().runStep(step);
    expect(ran().said).toMatch(/ 2 of 2 \u00b7 1 by UFF$/);
    const [radical, hydroxide] = given("out");
    expect([radical.atoms[0].radical, hydroxide.atoms[0].charge]).toEqual(["doublet", -1]);
    expect(dot(less(at(radical, 1), at(radical, 0)), cross(less(at(radical, 2), at(radical, 0)), less(at(radical, 3), at(radical, 0))))).toBeCloseTo(0, 2);
    expect(radical.made!.how[0].text).toBe("UFF: MMFF94 has nothing for an atom with an unpaired electron or an open shell (C1)");
  });

  it("holds a distance, a torsion and fixed atoms in a molecule done by UFF", async () => {
    const start = borate(180);
    const run = async (rows: Restraint[]) => {
      const { st, step, given } = page([start], rows);
      await st().runStep(step);
      return given("out")[0];
    };
    const turned = await run([{ kind: "dihedral", atoms: [0, 1, 2, 3], value: 90, strength: 1000 }]);
    expect(dihedral(turned, [0, 1, 2, 3])).toBeCloseTo(90, 0);
    expect(turned.calc).toMatchObject({ method: "UFF, restrained", results: [expect.objectContaining({ label: "Largest torsion miss" })] });
    const free = await run([]);
    expect(apart(free, 0, 3)).toBeGreaterThan(3.8);
    expect(apart(await run([{ kind: "distance", atoms: [0, 3], value: 3.5, strength: 1000 }]), 0, 3)).toBeCloseTo(3.5, 1);
    const fixed = await run([{ kind: "fixed", atoms: [0, 3] }]);
    for (const i of [0, 3]) expect(at(fixed, i)).toEqual(start.atoms[i].at);
    expect(at(fixed, 1)).not.toEqual(start.atoms[1].at);
  });

  it("keeps the hand of a metal with four unlike neighbours", async () => {
    const zinc = (hand: 1 | -1) => around("Zn", [["F", [1.1, 1.0, 1.2 * hand]], ["Cl", [-1.3, -1.2, 1.4 * hand]], ["Br", [-1.4, 1.3, -1.2 * hand]], ["I", [1.6, -1.5, -1.4 * hand]]], -2);
    const { st, step, given } = page([zinc(1), zinc(-1)]);
    await st().runStep(step);
    const hands = given("out").map((m) => Math.sign(dot(less(at(m, 1), at(m, 0)), cross(less(at(m, 2), at(m, 0)), less(at(m, 3), at(m, 0))))));
    expect(hands).toHaveLength(2);
    expect(hands[0]).toBe(-hands[1]);
    expect(given("failed")).toEqual([]);
  });

  it("sends a molecule whose bond orders nobody knows out of Failed as it came, and does it once they are given", async () => {
    const { st, doc, step, given, ran } = page([ferrocene(), ethane()]);
    const orders = (bondOrders?: "unknown" | "estimated") => doc.edit("orders", (d) => ({ ...d, molecules3d: (d.molecules3d ?? []).map((m, k) => (k ? m : { ...m, bondOrders })) }));
    orders("unknown");
    await st().runStep(step);
    expect(given("out")).toHaveLength(1);
    expect(given("failed")[0].atoms[0].el).toBe("Fe");
    expect(ran().said).toMatch(/1 of 2 failed \(1: refused: Its bond orders are not known, and a force field goes by them\)$/);
    // (estimated from where its atoms stand, as the chemist asked: they are what its mark says they are)
    orders("estimated");
    await st().runStep(step);
    expect(given("out")).toHaveLength(2);
  });

  it("sends what is no structure out of Failed as it came, saying so, and does the rest", async () => {
    const { st, step, given, ran } = page([around("C", [["*", [1.5, 0, 0]], ["H", [-0.4, 1, 0]], ["H", [-0.4, -0.5, 0.9]], ["H", [-0.4, -0.5, -0.9]]]), ethane()]);
    await st().runStep(step);
    expect(given("out")).toHaveLength(1);
    expect(at(given("failed")[0], 1)).toEqual([1.5, 0, 0]);
    expect(ran().said).toMatch(/1 of 2 failed \(1: refused: An R group or a dummy atom stands for no element: UFF has nothing for it \(\*2\)\)$/);
  });

  it.each(["MMFF94", "UFF"])("sends a trans alkene pressed over to cis out of Failed, saying which double bond: %s", async (field) => {
    const { st, step, given, ran } = page([chain(180, 2)], [{ kind: "dihedral", atoms: [0, 1, 2, 3], value: 0, strength: 5000 }], { steps: 5000, field });
    await st().runStep(step);
    expect(given("out")).toEqual([]);
    expect(given("failed")).toHaveLength(1);
    expect(ran()).toMatchObject({ ok: false, said: "Its stereochemistry changed: the double bond between C2 and C3 is turned over" });
  });

  it("sees a double bond turned over on a metal that holds it by its middle", async () => {
    const m = chain(180, 2);
    const [p, q] = [m.atoms[1].at, m.atoms[2].at];
    m.centres = [{ metal: m.atoms.push({ el: "Ag", at: add(add(p, less(q, p), 0.5), [0, 0, 2.3]), charge: 1 }) - 1, atoms: [1, 2] }];
    const { st, step, given, ran } = page([m, m], [{ kind: "dihedral", atoms: [0, 1, 2, 3], value: 0, strength: 5000 }]);
    await st().runStep(step);
    expect([given("out").length, given("failed").length]).toEqual([1, 1]);
    // (held by its middle, the metal as far from one carbon as from the other)
    const [free] = given("out");
    expect(apart(free, 12, 1)).toBeLessThan(2.6);
    expect(apart(free, 12, 1)).toBeCloseTo(apart(free, 12, 2), 1);
    // (and one that failed is not counted among those done)
    expect(ran().said).toMatch(/1 of 2 \u00b7 1 by UFF \u00b7 1 of 2 failed \(1: failed: Its stereochemistry changed: the double bond between C2 and C3 is turned half way\) \u00b7 /);
  });

  it("gives as the reason the element MMFF94 has nothing for, not the atom beside it, and names a few atoms at most", async () => {
    // (a sulfonium, of which it has none either, before the tin on it)
    const onSulfur = around("S", [["Sn", [2.4, 0, 0]], ["H", [-0.4, 1.2, 0.2]], ["H", [-0.4, -0.5, 1.2]]], 1);
    for (const at of [[3, 1.6, 0], [3, -0.8, 1.4], [3, -0.8, -1.4]] as P[]) onSulfur.bonds.push([1, onSulfur.atoms.push({ el: "H", at }) - 1, 1]);
    const tins: Mol = { atoms: Array.from({ length: 8 }, (_, k) => ({ el: "Sn", at: [3 * k, 0.3 * (k % 2), 0] as P })), bonds: Array.from({ length: 7 }, (_, k) => [k, k + 1, 1]) };
    const { st, step, given } = page([onSulfur, tins]);
    await st().runStep(step);
    expect(given("out").map((m) => m.made!.how[0].text)).toEqual(["UFF: MMFF94 has no atom type for tin with a bond (Sn2)", "UFF: MMFF94 has no atom type for tin with a bond (Sn1, Sn2, Sn3, Sn4, Sn5, Sn6 and 2 more)"]);
  });

  it.each(["MMFF94", "UFF"])("sends one not at rest in the steps given out of Failed, as far as it came: %s", async (field) => {
    const { st, step, given, ran } = page([ring([0.5, 0, 0, 0.5, 0, 0])], [], { steps: 1, field });
    await st().runStep(step);
    expect(given("failed")).toHaveLength(1);
    expect(ran().said).toBe("The minimisation did not converge in the steps it was given");
  });

  it.each(["MMFF94", "UFF"])("stopped, brings nothing in, and runs again: %s", async (field) => {
    const { st, step, given, ran } = page(Array.from({ length: 6 }, () => ring([0.5, 0, 0, 0.5, 0, 0])), [], { field });
    const running = st().runStep(step);
    for (let i = 0; i < 50 && !st().menoWorking[step]; i++) await new Promise((go) => setTimeout(go, 0));
    expect(st().menoWorking[step]).toMatchObject({ total: 6 });
    st().stopStep(step);
    await running;
    expect(ran().said).toMatch(/^Stopped after/);
    expect(given("out")).toEqual([]);
    expect(st().menoWorking[step]).toBeUndefined();
    await st().runStep(step);
    expect(given("out")).toHaveLength(6);
  });
});
