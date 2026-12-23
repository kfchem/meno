/**
 * A step a plugin does at once that works values out of each entry in 3D
 * (docs/PLUGINS.md, *Values worked out of each entry*; workflow/kinds
 * `givesValues`): *Descriptors* on molecules in 3D and on conformers, as it
 * works on structures drawn. Every entry comes back as it came, with the
 * values its plugin worked out of it among its properties; one it set aside,
 * and one whose bond orders are not known, go out of *Set aside* saying why
 * on themselves. Nothing is taken in part.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

/** What the plugin was asked - the step, the entries, the options, what the set holds - and what it answers, by the test. */
const asked: { step: string; entries: { atoms: unknown[]; bonds: unknown[] }[]; options: Record<string, unknown>; holds: string }[] = [];
let answer: (entries: { atoms: unknown[] }[]) => unknown = (entries) => ({ entries: entries.map(() => ({ properties: { mw: { value: 18.015, unit: "g/mol", method: "its weight" } } })) });

vi.mock("../../../../lib/calc/workers", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/calc/workers")>()),
  pluginClient: async () => ({
    run: async (step: string, entries: { atoms: unknown[]; bonds: unknown[] }[], options: Record<string, unknown>, holds: string) => {
      asked.push({ step, entries, options, holds });
      return answer(entries);
    },
  }),
}));

import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D } from "./types";
import { useReaders } from "../../../../lib/calc/workers";
import { PLUGINS } from "../../../../lib/calc/catalog";
import { resultOf } from "../workflow/flow";
import { setMembers } from "../workflow/entries";
import { kindInfo } from "../workflow/kinds";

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

  it("does not run at all where every entry's bond orders are not known, naming the first and counting the rest", async () => {
    const { step, out, rest } = await ran([water(1, 0, "unknown"), water(2, 20, "unknown")]);
    expect(asked).toEqual([]);
    expect([out, rest]).toEqual([[], []]);
    expect(step.ran).toMatchObject({ ok: false, said: "a #1: its bond orders are not known; and 1 more" });
  });

  it("sets aside what its plugin set aside, in its words, and keeps the rest", async () => {
    answer = (entries) => ({ entries: entries.map((_, i) => (i === 1 ? { aside: "it could not be read", kind: "unreadable" } : { properties: { mw: { value: 18.015, unit: "g/mol" } } })) });
    const { step, out, rest } = await ran([water(1, 0), water(2, 20), water(3, 40)]);
    expect(out.map((m) => m.atoms[0].x)).toEqual([0, 40]);
    expect(rest.map((m) => [m.atoms[0].x, m.properties?.[0]?.set_aside?.value])).toEqual([[20, "it could not be read"]]);
    expect(step.ran).toMatchObject({ said: "2 of 3 with values \u00b7 1 set aside (1: unreadable)" });
  });

  it("takes nothing in part: an answer that is not one for each entry, or a value of no unit Meno knows, is none", async () => {
    for (const said of [
      (entries: { atoms: unknown[] }[]) => ({ entries: entries.slice(1).map(() => ({ properties: { mw: { value: 1, unit: "g/mol" } } })) }),
      () => ({ entries: [{ properties: { mw: { value: 1, unit: "furlongs" } } }, { properties: { mw: { value: 2, unit: "g/mol" } } }] }),
      () => ({ entries: [{ properties: {} }, { properties: { mw: { value: 2, unit: "g/mol" } } }] }),
      () => ({ structures: [{ as: "drawn" }, { as: "drawn" }] }),
      () => ({}),
    ]) {
      answer = said as typeof answer;
      const { step, out, rest } = await ran([water(1, 0), water(2, 20)]);
      expect(step.ran).toMatchObject({ ok: false, said: "It said nothing Meno can take" });
      expect([out, rest]).toEqual([[], []]);
    }
  });
});
