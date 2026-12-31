import { describe, expect, it } from "vitest";
import type { Restraint } from "../../../../lib/entry";
import { restraintsTable } from "../../../../lib/steps/restraints";
import { OWN_NUMBERING } from "../../../../lib/steps/numbering";
import { factor } from "../../../../lib/units";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { RESTRAINTS_INPUT } from "../workflow/kinds";
import { holdTable } from "../workflow/model";
import { offeredSteps } from "../workflow/offered";
import { setMolecules } from "../workflow/entries";
import { useReaders } from "../../../../lib/calc/workers";
import { connectStoreToDocument, createEditorStore } from ".";
import "../parts/all";

/** *Minimise with restraints* done by Meno itself, through the step: known shapes and energies, what is held, what goes out of *Failed* and why. */

const RADIAN = Math.PI / 180;
type P = [number, number, number];
type Mol = { atoms: { el: string; at: P }[]; bonds: [number, number, number][] };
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
  const out: Mol = { atoms: [...m.atoms], bonds: [...m.bonds] };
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
const together = (a: Mol, b: Mol): Mol => ({ atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds.map(([x, y, o]): [number, number, number] => [x + a.atoms.length, y + a.atoms.length, o])] });

/** A page with `mols` in one set, each tagged by its place, a step of Meno's wired to it, holding `rows` for the first. */
function page(mols: readonly Mol[], rows: readonly Restraint[] = [], options: Record<string, string | number> = {}) {
  const doc = createWorkspaceDocument();
  mols.forEach((m, k) =>
    doc.edit("put", (d) =>
      addMolecule3d(d, {
        atoms: m.atoms.map(({ el, at: [x, y, z] }) => ({ el, x, y, z })),
        bonds: m.bonds.map(([a1, a2, order]) => ({ a1, a2, order })),
        properties: [{ start: { value: `p${k}`, unit: "none", status: "computed" } }],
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

  it("sends a molecule MMFF94 has no numbers for out of Failed as it came, naming its atoms, and does the rest", async () => {
    const borane: Mol = { atoms: [{ el: "B", at: [0, 0, 0] }, { el: "F", at: [1.3, 0, 0] }, { el: "F", at: [-0.65, 1.13, 0] }, { el: "F", at: [-0.65, -1.13, 0] }], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] };
    const { st, step, given, ran } = page([borane, ethane()]);
    await st().runStep(step);
    expect(given("out")).toHaveLength(1);
    const [no] = given("failed");
    expect(at(no, 1)).toEqual([1.3, 0, 0]);
    expect(ran().said).toMatch(/1 of 2 failed \(1: refused: MMFF94 has no atom type for boron with a bond \(B1\)\)$/);
  });

  it("says who else here may try one MMFF94 has no numbers for, where a plugin that does the step is added", async () => {
    useReaders.setState({ state: { sketchkit: "added" }, problem: {} });
    const { st, step, ran } = page([{ atoms: [{ el: "B", at: [0, 0, 0] }, { el: "F", at: [1.3, 0, 0] }, { el: "F", at: [-0.65, 1.13, 0] }, { el: "F", at: [-0.65, -1.13, 0] }], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] }]);
    await st().runStep(step);
    useReaders.setState({ state: {}, problem: {} });
    expect(ran().said).toMatch(/\(B1\); wire Failed into a step of Sketchkit to try it there$/);
  });

  it("sends a trans alkene pressed over to cis out of Failed, saying which double bond", async () => {
    const { st, step, given, ran } = page([chain(180, 2)], [{ kind: "dihedral", atoms: [0, 1, 2, 3], value: 0, strength: 5000 }], { steps: 5000 });
    await st().runStep(step);
    expect(given("out")).toEqual([]);
    expect(given("failed")).toHaveLength(1);
    expect(ran()).toMatchObject({ ok: false, said: "Its stereochemistry changed: the double bond between C2 and C3 is turned over" });
  });

  it("sends one not at rest in the steps given out of Failed, as far as it came", async () => {
    const { st, step, given, ran } = page([ring([0.5, 0, 0, 0.5, 0, 0])], [], { steps: 1 });
    await st().runStep(step);
    expect(given("failed")).toHaveLength(1);
    expect(ran().said).toBe("The minimisation did not converge in the steps it was given");
  });

  it("stopped, brings nothing in, and runs again", async () => {
    const { st, step, given, ran } = page(Array.from({ length: 6 }, () => ring([0.5, 0, 0, 0.5, 0, 0])));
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
