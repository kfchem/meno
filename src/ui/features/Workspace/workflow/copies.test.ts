import { describe, expect, it } from "vitest";
import type { Molecule3D } from "../store/types";
import { factor } from "../../../../lib/units";
import { joined } from "../utils/asConformers";
import { setChipRuns } from "../utils/chipSaid";
import { readCarried3D } from "../utils/copyPaste";
import { byShareOffered, sharesOf, sharesWithheld } from "../utils/molecule3d";
import { COPIES_SAID, COPIES_WHY } from "./copies";
import { setEntries, type SetEntry } from "./entries";
import { runMeno } from "./meno";
import { conformersWorked, isFailure, workedOf } from "./programs";
import { resultsOf } from "./run";
import { framesMolecule, tableRows } from "./setTable";

// 1-Phenylethanol built by hand from usual bond lengths and angles: its ring, its CH(OH)CH3, its O-H turned about C-O. A copy is the same
// conformer elsewhere: turned and moved, or with its phenyl half turned, so that its ring's atoms have changed places.
type P = [number, number, number];
const minus = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P): P => a.map((v) => v / Math.hypot(...a)) as P;
/** An atom `r` from `a`, at `angle` to `b` and turned `torsion` from `c` (degrees). */
function at(a: P, b: P, c: P, r: number, angle: number, torsion: number): P {
  const [t, f] = [(angle * Math.PI) / 180, (torsion * Math.PI) / 180];
  const bc = unit(minus(a, b));
  const n = unit(cross(minus(b, c), bc));
  const m = cross(n, bc);
  const d = [-r * Math.cos(t), r * Math.sin(t) * Math.cos(f), r * Math.sin(t) * Math.sin(f)];
  return [0, 1, 2].map((k) => a[k] + d[0] * bc[k] + d[1] * m[k] + d[2] * n[k]) as P;
}
const ring = (r: number, k: number): P => [r * Math.cos((k * Math.PI) / 3), r * Math.sin((k * Math.PI) / 3), 0];
const EL = [..."CCCCCCCOCHHHHHHHHHH"];
/** Its atoms, the O-H at `oh` degrees; `flipped`, the phenyl half turned. */
function phenylethanol(oh: number, flipped = false): number[] {
  const c = [0, 1, 2, 3, 4, 5].map((k) => ring(1.39, k));
  const h = [1, 2, 3, 4, 5].map((k) => ring(2.48, k));
  const ca: P = [2.9, 0, 0];
  const o = at(ca, c[0], c[1], 1.43, 110, 40);
  const me = at(ca, c[0], c[1], 1.53, 112, 160);
  const ha = at(ca, c[0], c[1], 1.1, 108, 280);
  const mes = [60, 180, 300].map((t) => at(me, ca, o, 1.09, 110, t));
  const ho = at(o, ca, c[0], 0.96, 108, oh);
  const order = flipped ? [0, 5, 4, 3, 2, 1] : [0, 1, 2, 3, 4, 5];
  return [...order.map((k) => c[k]), ca, o, me, ...order.slice(1).map((k) => h[k - 1]), ha, ...mes, ho].flat();
}
const BONDS = [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 0, 1], [0, 6, 1], [6, 7, 1], [6, 8, 1], [1, 9, 1], [2, 10, 1], [3, 11, 1], [4, 12, 1], [5, 13, 1], [6, 14, 1], [8, 15, 1], [8, 16, 1], [8, 17, 1], [7, 18, 1]].map(([a1, a2, order]) => ({ a1, a2, order }));
/** The same geometry a quarter turn about z and moved. */
const elsewhere = (f: number[]) => Array.from({ length: f.length / 3 }, (_, i) => [3 - f[3 * i + 1], f[3 * i] - 2, f[3 * i + 2] + 5]).flat();

const KCAL = factor("Eh", "kcal/mol");
const [A, B] = [-385, -385 + 0.5 / KCAL];
const entry: SetEntry = { compound: 0, number: 1, atoms: EL.map((el) => ({ el, x: 0, y: 0, z: 0 })), bonds: BONDS, xyz: phenylethanol(60) };
/** What a search that made these gives, as its step's set. */
function searched(frames: number[][], energies: number[]): Molecule3D {
  const found = conformersWorked(entry, { schema: 1, program: "search", atoms: EL, frames, energies }, ["search"]);
  if (isFailure(found)) throw new Error(found.why);
  return pageOf(resultsOf({ ok: true, holds: "conformers", kept: found, aside: [], said: "" }, "conformers").molecules)[0];
}
const pageOf = (ms: Omit<Molecule3D, "id" | "at">[]): Molecule3D[] => ms.map((m, i) => ({ ...m, id: i + 1, at: { x: 0, y: 0 } }));
/** One conformer three times, the other once: 0.5 kcal/mol between them. */
const withCopies = () => searched([phenylethanol(60), phenylethanol(180), elsewhere(phenylethanol(60)), phenylethanol(60, true)], [A, B, A, A]);
const run = (kind: "duplicates" | "populations" | "ensemble" | "energy-window", m: Molecule3D, options = {}) => runMeno(kind, setEntries([m], "conformers"), "conformers", options);
const chip = (m: Molecule3D) =>
  setChipRuns({ count: 1 + (m.frames?.length ?? 0), frame: 0, energies: m.energies, populations: sharesOf(m) }).map((r) => r.text).join("");

describe("a search's conformers, copies of one among them", () => {
  it("have no share while the copies may be there: the chip, the table, Paleness by share, each step that weighs", () => {
    // (new, it is asked of; its copies found, as the page measures it: copiesWatch.test)
    expect(withCopies().mayHoldCopies).toBe("ask");
    const m: Molecule3D = { ...withCopies(), mayHoldCopies: true };
    expect(chip(m)).toBe("1 / 4 · 0.00 kcal/mol");
    expect(sharesWithheld(m)).toBe(COPIES_WHY);
    expect(byShareOffered(m, true)).toBe(false);
    // (a program's own shares with them no more than Meno's)
    expect(tableRows([{ ...m, shares: [0.4, 0.2, 0.2, 0.2] }], "conformers").some((r) => r.share != null)).toBe(false);
    expect(run("populations", m, { temperature: 298.15 })).toEqual({ ok: false, said: COPIES_SAID });
    expect(run("ensemble", m, { property: "energy", as: "ensemble energy" })).toEqual({ ok: false, said: COPIES_SAID });
    // (not measured yet: each step does it itself, and refuses for what it finds alone)
    expect(run("populations", withCopies(), { temperature: 298.15 })).toEqual({ ok: false, said: COPIES_SAID });
    expect(run("ensemble", withCopies(), { property: "energy", as: "ensemble energy" })).toEqual({ ok: false, said: COPIES_SAID });
  });

  it("have 69.9 and 30.1 % once Remove duplicates has been over them; what it took out has none still", () => {
    // (by hand: RT = 0.0019872 x 298.15 = 0.59249 kcal/mol, exp(-0.5 / 0.59249) = 0.4300; 1 / 1.4300 = 69.9 %, 0.4300 / 1.4300 = 30.1 %)
    const out = run("duplicates", withCopies());
    if (!out.ok) throw new Error(out.said);
    const { molecules, rest } = resultsOf(out, "duplicates");
    const [m] = pageOf(molecules);
    expect(m.numbers).toEqual([1, 2]);
    expect(m.mayHoldCopies).toBeUndefined();
    expect(sharesOf(m)!.map((p) => (p * 100).toFixed(1))).toEqual(["69.9", "30.1"]);
    expect(chip(m)).toBe("1 / 2 · 0.00 kcal/mol · 70%");
    const weighed = run("populations", m, { temperature: 298.15 });
    expect(weighed.ok && weighed.shares!.map((p) => (p * 100).toFixed(1))).toEqual(["69.9", "30.1"]);
    // (the two others of the first: copies of each other)
    expect(rest[0].mayHoldCopies).toBe("ask");
    expect(run("populations", pageOf(rest)[0], { temperature: 298.15 })).toEqual({ ok: false, said: COPIES_SAID });
  });

  it("go through Populations at once where no copy is among them; one conformer alone is not asked of", () => {
    const m = searched([phenylethanol(60), phenylethanol(180)], [A, B]);
    expect([m.mayHoldCopies, sharesOf(m)]).toEqual(["ask", undefined]);
    const out = run("populations", m, { temperature: 298.15 });
    if (!out.ok) throw new Error(out.said);
    const [weighed] = pageOf(resultsOf(out, "populations").molecules);
    expect(weighed.mayHoldCopies).toBeUndefined();
    expect(sharesOf(weighed)!.map((p) => (p * 100).toFixed(1))).toEqual(["69.9", "30.1"]);
    expect(run("ensemble", m, { property: "energy", as: "ensemble energy" }).ok).toBe(true);
    const one = searched([phenylethanol(60)], [A]);
    expect([one.mayHoldCopies, sharesOf(one)]).toEqual([undefined, [1]]);
  });

  it("are asked of again as a window, frames chosen or others joined make another set of them, and kept as marked by a file", () => {
    const m = withCopies();
    const kept = run("energy-window", m, { window: 5 });
    if (!kept.ok) throw new Error(kept.said);
    expect(resultsOf(kept, "energy-window").molecules[0].mayHoldCopies).toBe("ask");
    expect([framesMolecule(m, [0, 2]).mayHoldCopies, framesMolecule(m, [0]).mayHoldCopies]).toEqual(["ask", undefined]);
    for (const mark of [true, "ask", undefined] as const) expect(readCarried3D(JSON.parse(JSON.stringify({ ...m, mayHoldCopies: mark })))?.mayHoldCopies).toBe(mark);
    const { mayHoldCopies: _copies, ...clean } = m;
    expect(joined([clean, { ...clean, id: 2 }])).toMatchObject({ set: { mayHoldCopies: "ask" } });
  });

  it("two of them optimised into one after Remove duplicates: no share until it is run again; each left where it was, none is asked of", () => {
    const once = run("duplicates", withCopies());
    if (!once.ok) throw new Error(once.said);
    const [m] = pageOf(resultsOf(once, "duplicates").molecules);
    const optimised = (to: (e: SetEntry) => number[]) => {
      const kept = setEntries([m], "conformers").map((e) => {
        const w = workedOf("optimise", e, { schema: 1, program: "p", atoms: EL, frames: [to(e)], energies: [A] }, ["p"]);
        if (isFailure(w)) throw new Error(w.why);
        return w;
      });
      return pageOf(resultsOf({ ok: true, holds: "conformers", kept, aside: [], said: "" }, "optimise").molecules)[0];
    };
    const one = optimised(() => phenylethanol(60));
    expect([one.mayHoldCopies, sharesOf(one)]).toEqual(["ask", undefined]);
    expect(run("populations", one, { temperature: 298.15 })).toEqual({ ok: false, said: COPIES_SAID });
    const again = run("duplicates", one);
    expect(again.ok && sharesOf(pageOf(resultsOf(again, "duplicates").molecules)[0])).toEqual([1]);
    expect(optimised((e) => [...e.xyz]).mayHoldCopies).toBeUndefined();
  });

  it("compared in each value of a property, are known to be there once only where a compound has one value", () => {
    const by = (values: string[]) => {
      const entries = setEntries([withCopies()], "conformers").map((e, i) => ({ ...e, properties: { path: { value: values[i], unit: "none" as const, status: "computed" as const } } }));
      const out = runMeno("duplicates", entries, "conformers", { within: "each value", groupBy: "path" });
      if (!out.ok) throw new Error(out.said);
      return (out.kept as SetEntry[]).map((e) => e.mayHoldCopies);
    };
    expect(by(["p", "p", "p", "p"])).toEqual([undefined, undefined]);
    // (its first conformer kept in each path: there twice still)
    expect(by(["p", "p", "q", "q"])).toEqual(["ask", "ask", "ask"]);
  });
});
