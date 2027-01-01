/**
 * *Re-bond* and *Compare bonding* matched on what an SD file says of its molecules beside their structures (`> <species>`): its data
 * items are not read (docs/CTFILE.md), so no entry has the property, and the step's line says that, of which input, and what gives one -
 * once the entries have it, as a Tag gives it, they are matched.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D } from "./types";
import { processFileContent } from "../utils/io";
import { setMolecules } from "../workflow/entries";
import { resultOf } from "../workflow/flow";
import { inputsOf, type StepKind } from "../workflow/kinds";
import "../../../../testing/runsThere";

/** Water in 3D as a record of an SD file, its second hydrogen `reach` from its oxygen along x, with its `species`. */
const water = (title: string, reach: number, species: string) =>
  [title, "  hand-written      3D", "", "  3  2  0  0  0  0  0  0  0  0999 V2000", ...[["O", 0, 0, 0], ["H", 0.96, 0, 0], ["H", -reach, 0.93, 0.1]].map(([el, ...xyz]) => `${(xyz as number[]).map((v) => v.toFixed(4).padStart(10)).join("")} ${String(el).padEnd(3)} 0  0`), "  1  2  1  0", "  1  3  1  0", "M  END", ">  <species>", species, "", "$$$$", ""].join("\n");

const molecules = async (name: string, text: string) => (await processFileContent(name, text)).molecules3d as unknown as Molecule3D[];

/** The molecules of two SD files into a step's two inputs, matched on their species: its line, how many it matched, and why each of the rest is not. `tagged`: which of the inputs' entries have the property. */
async function run(kind: StepKind, tagged: [boolean, boolean]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const files = [await molecules("found.sdf", water("a, found", 0.24, "A") + water("b, found", 0.26, "B")), await molecules("drawn.sdf", water("a, drawn", 0.24, "A") + water("b, drawn", 0.24, "B"))];
  let id = 0;
  const placed = files.flatMap((ms, k) =>
    ms.map((m, i) => ({ ...m, id: ++id, at: { x: 6 * i, y: 60 * k }, ...(tagged[k] ? { properties: [{ species: { value: "AB"[i], unit: "none", label: true, status: "computed" } }] } : {}) }) as Molecule3D),
  );
  doc.edit("add", (d) => ({ ...d, molecules3d: placed, nextMolecule3dId: 100 }));
  const step = st().addStep(kind, "meno", 120, 0);
  inputsOf(kind).forEach((p, k) => st().connect({ set: st().addSet({ x0: -10, y0: 60 * k - 10, x1: 60, y1: 60 * k + 10 }) }, step, p.id));
  st().updateStep(step, { options: { [kind === "rebond" ? "pairs" : "reference"]: "property", property: "species", several: "ask" } });
  await st().runStep(step);
  const out = (exit: string) => {
    const made = resultOf(doc.getState(), step, exit);
    return made ? setMolecules(doc.getState(), made) : [];
  };
  const why = (m: Molecule3D) => Object.entries(m.properties?.[0] ?? {}).flatMap(([k, p]) => (k === "set_aside" || k === "bonding" ? [p.value] : []));
  return { line: doc.getState().steps!.find((s) => s.id === step)!.ran!.said, matched: out("out").length, why: out("rest").flatMap(why) };
}

const TAG = "and match on its ID; of an SD file's data items only energy, charge and multiplicity are read";

describe("matched on an SD file's data item", () => {
  it("Re-bond: neither input has it, which its line says, with what gives an entry one", async () => {
    const r = await run("rebond", [false, false]);
    expect(r).toEqual({
      line: `0 entries re-bonded, paired on species · 2 not re-bonded: no entry of Geometry or Bonding has species. Put a Tag before each ${TAG}`,
      matched: 0,
      why: ["not paired: it has no species", "not paired: it has no species"],
    });
  });

  it("Re-bond: one input alone has it", async () => {
    const r = await run("rebond", [true, false]);
    expect([r.line, r.why]).toEqual([
      `0 entries re-bonded, paired on species · 2 not re-bonded: no entry of Bonding has species. Put a Tag before it ${TAG}`,
      ["not paired: no entry of Bonding has species", "not paired: no entry of Bonding has species"],
    ]);
    expect((await run("rebond", [false, true])).line).toContain("no entry of Geometry has species. Put a Tag before it");
  });

  it("Re-bond: both have it, as a Tag gives it: matched, and nothing of it said", async () => {
    const r = await run("rebond", [true, true]);
    expect([r.matched, r.why]).toEqual([2, []]);
    expect(r.line).toMatch(/^2 entries re-bonded, paired on species/);
    expect(r.line).not.toMatch(/Tag|SD file/);
  });

  it("Compare bonding says it likewise", async () => {
    const r = await run("compare-bonding", [false, false]);
    expect(r.line).toBe(`0 same · 0 different · 2 not compared: no entry of Molecules or Reference has species. Put a Tag before each ${TAG}`);
    expect((await run("compare-bonding", [true, true])).line).not.toMatch(/Tag/);
  });
});
