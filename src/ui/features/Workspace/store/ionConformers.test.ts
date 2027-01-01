/**
 * Conformers of an ion as a file of coordinates gives them, no bond's order and no charge said: one compound to every step that asks which
 * stereoisomer each is, though the lengths of its bonds are nearest one mesomer in one conformer and another in the next (docs/PLUGINS.md,
 * *Configurations*). And what the steps were told is the session's alone: no page keeps it, and a set made before is opened as it was made.
 */
import { afterEach, describe, expect, it } from "vitest";
import { plainReference, structureOf } from "../../../../lib/chem/conformers3d/plainGeometry.fixtures";
import { readyFor, tries } from "../../../../lib/chem/conformers3d/tries";
import { numbers } from "../../../../lib/chem/geometries.fixtures";
import { fieldFor } from "../../../../lib/chem/forcefield/fieldFor";
import { settled } from "../../../../lib/chem/forcefield/settle";
import "../../../../testing/runsThere";
import { measured } from "../../../../testing/timeouts";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { notOneCompound } from "../utils/asConformers";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { forgetStereo, perceiveStereo } from "../workflow/configurations";
import { askerFor } from "../workflow/configurationsAsker";
import { setEntries, setMolecules } from "../workflow/entries";
import { resultOf } from "../workflow/flow";
import type { Molecule3D } from "./types";

/** Six conformers of N-ethyl-N'-methylguanidinium, each coordinate a hundredth of an angstrom off its field's, its atoms' elements and places alone given. */
const IONS: Molecule3D[] = (() => {
  const s = structureOf("CCNC(N)=[NH+]C");
  const [ready, chosen] = [readyFor(s, plainReference(s)), fieldFor(s, "MMFF94s")];
  if ("refused" in ready || "refused" in chosen) throw new Error("not made");
  const next = numbers(3);
  return [...tries(ready, { seed: 1, wanted: 6, most: 20 })].flatMap((t, k): Molecule3D[] => {
    const end = t.places && settled((x, g) => chosen.field.energy(x, g), t.places, { steps: 300 });
    if (!end || "refused" in end) return [];
    const at = [...end.places].map((v) => v + 0.02 * (next() - 0.5));
    return [{ id: k + 1, atoms: s.atoms.map(({ el }, i) => ({ el, x: at[3 * i], y: at[3 * i + 1], z: at[3 * i + 2] })), bonds: s.bonds.map((b) => ({ a1: b.a, a2: b.b, order: 1 })), at: { x: 15 * k, y: 0 } }];
  });
})();

function page(ms: readonly Molecule3D[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  doc.edit("add", (d) => ({ ...d, molecules3d: [...ms], nextMolecule3dId: 100 }));
  return { doc, st };
}

async function run(kind: "as-conformers" | "duplicates", options = {}) {
  const { doc, st } = page(IONS);
  const set = st().addSet({ x0: -10, y0: -20, x1: 95, y1: 20 });
  const step = st().addStep(kind, "meno", 130, 0);
  st().updateStep(step, { options });
  st().connect({ set }, step);
  await st().runStep(step);
  const { ok, said } = doc.getState().steps!.find((s) => s.id === step)!.ran!;
  return { st, ok, said, made: setMolecules(doc.getState(), resultOf(doc.getState(), step, "out")!) };
}

afterEach(forgetStereo);

describe("an ion's conformers from a file with no bond orders", () => {
  it("are one conformer set, are joined by hand, and count a mirror image in", async () => {
    expect(IONS).toHaveLength(6);
    const { ok, said, made } = await run("as-conformers");
    // (a methyl's hydrogens, one as another, matched with the first's where they lie nearest)
    expect([ok, said, made.length, made[0].frames?.length]).toEqual([true, "1 compound \u00b7 6 \u00b7 atoms of 5 put in the first's order", 1, 5]);
    expect(await notOneCompound(IONS, askerFor())).toBeNull();
    expect((await run("duplicates", { mirrors: "counted" })).ok).toBe(true);
  }, measured(500));

  it("leave nothing of what the steps were told in the page's file; and a set made before is opened as it was, and read anew whole", async () => {
    const { st, made } = await run("as-conformers");
    // (asked again: a conformer's atoms put in another order are another molecule to ask of)
    await perceiveStereo(setEntries(made, "conformers"), askerFor());
    const keys = setEntries(made, "conformers").map((e) => (e.stereo?.perceived ? e.stereo.key : ""));
    expect([new Set(keys).size, keys[0]]).toEqual([1, expect.stringMatching(/^[0-9a-f]{16}\|q1$/)]);
    const text = workspaceText(st());
    expect(text).not.toContain(keys[0]);
    // (nothing known, as in a session just begun)
    forgetStereo();
    const opened = page([]);
    opened.st().openWorkspace(readWorkspace(text)!, true);
    const again = opened.st().molecules3d.filter((m) => m.conformerSet);
    expect(again.map((m) => [m.atoms, m.frames])).toEqual(made.map((m) => [m.atoms, m.frames]));
    expect(setEntries(again, "conformers").map((e) => e.stereo)).toEqual(keys.map(() => undefined));
    await perceiveStereo(setEntries(again, "conformers"), askerFor());
    expect(setEntries(again, "conformers").map((e) => (e.stereo?.perceived ? e.stereo.key : ""))).toEqual(keys);
  }, measured(400));
});
