/**
 * Every entry that goes into a step of Meno's own comes out by one of its
 * exits, or the step's line names it, or the step does not run and says why:
 * walked over every kind, with a set of two drawings, a molecule in 3D, one
 * without its hydrogens and one with no atoms; and with those in 3D alone.
 */
import { describe, expect, it, vi } from "vitest";
import type { ParsedAtom, ParsedBond } from "../../../../lib/chem/molecule";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { OptionValues } from "../../../../lib/options";
import { beside3dSaid, clear3dNamed, foundIn3d } from "../workflow/beside3d";
import type { Check } from "../workflow/checkStructures";
import { setEntries, setMolecules } from "../workflow/entries";
import { wireRefusal, resultsOf } from "../workflow/flow";
import { inputsOf, kindInfo, MENO_DOES, type StepKind } from "../workflow/kinds";
import { connectStoreToDocument, createEditorStore } from ".";
import type { Molecule3D } from "./types";
import "../../../../testing/runsThere";

/** A molecule in 3D by hand: "C 0 0 0; O 1.4 0 0" and its bonds from 0, "0-1 1=2". */
function in3d(name: string, atoms: string, bonds = "", more: Partial<Molecule3D> = {}): Omit<Molecule3D, "id"> {
  const read: ParsedAtom[] = atoms ? atoms.split("; ").map((a) => (([el, x, y, z]) => ({ el, x: +x, y: +y, z: +z }))(a.split(" "))) : [];
  const joined: ParsedBond[] = bonds ? bonds.split(" ").map((b) => ({ a1: +b.split(/[-=]/)[0], a2: +b.split(/[-=]/)[1], order: b.includes("=") ? 2 : 1 })) : [];
  return { name, atoms: read, bonds: joined, at: { x: 0, y: 0 }, ...more };
}
const METHANOL = "C 0 0 0; O 1.42 0 0; H -0.36 1.03 0; H -0.36 -0.51 0.89; H -0.36 -0.51 -0.89; H 1.75 0.9 0";
const methanol = () => in3d("methanol", METHANOL, "0-1 0-2 0-3 0-4 1-5");
const bare = () => in3d("bare", "C 0 0 0; C 1.5 0 0; O 2.1 1.2 0", "0-1 1-2");
const empty = () => in3d("nothing in it", "");

const IN_3D = ["methanol", "bare", "nothing in it"];

function page(drawings: boolean) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  if (drawings)
    st().pasteModel({
      atoms: [{ id: 1, x: -40, y: 0, r: 0.9, el: "C" }, { id: 2, x: -38.6, y: 0, r: 0.9, el: "O" }, { id: 3, x: -30, y: 0, r: 0.9, el: "C" }, { id: 4, x: -28.6, y: 0, r: 0.9, el: "N" }],
      bonds: [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 3, b: 4, order: 1 }],
    });
  doc.edit("put", (d) => [methanol(), bare(), empty()].reduce((x, m, k) => addMolecule3d(x, { ...m, at: { x: -15 + 5 * k, y: 0 } }), d));
  const set = st().addSet({ x0: -60, y0: -20, x1: 0, y1: 20 });
  return { doc, st, set };
}

/** What a kind needs to be told before it runs, so that the walk runs it. */
const TOLD: Partial<Record<StepKind, OptionValues>> = {
  "energy-window": { window: 3 },
  // (none meets it: every entry in The rest)
  filter: { conditions: "state = failed" },
  "take-frames": { which: "last" },
  tag: { name: "tag" },
  species: { charge: "0" },
  measure: { measurements: "1-2" },
  "mode-on-atoms": { atoms: "1 2", reach: 1 },
  join: { on: "name", carry: "name" },
  restraints: { by: "name" },
  add: { of: "energy", as: "sum" },
  displace: { amplitude: 0.3 },
  ensemble: { value: "energy" },
};

/** What becomes of each entry in 3D that goes into a step of `kind`: refused as it is wired, or not run, in words; else which of them no exit holds and neither the line nor its tip names. */
async function walked(kind: StepKind, drawings: boolean): Promise<{ why: string } | { said: string; lost: string[] }> {
  const { doc, st, set } = page(drawings);
  const step = st().addStep(kind, "meno", 20, 0);
  const now = () => doc.getState().steps!.find((s) => s.id === step)!;
  if (TOLD[kind]) st().updateStep(step, { options: { ...now().options, ...TOLD[kind] } });
  for (const [k, p] of inputsOf(kind).entries()) {
    const why = wireRefusal(doc.getState(), { set }, step, p.id);
    if (why && !k) return { why };
    if (!why && !p.optional) st().connect({ set }, step, p.id);
  }
  // (what was made in 3D of the structures: a set of its own)
  if (kind === "onto-structures") st().connect({ set: st().addSet({ x0: -16, y0: -20, x1: -4, y1: 20 }) }, step, "results");
  await st().runStep(step);
  await vi.waitFor(() => expect(now().ran).toBeDefined(), { timeout: 5000 });
  const { ok, said, named = "" } = now().ran!;
  if (!ok) return { why: said };
  const out = resultsOf(doc.getState(), step).flatMap((b) => setEntries(setMolecules(doc.getState(), b), "molecules").map((e) => e.name));
  return { said, lost: IN_3D.filter((n) => !out.includes(n) && !said.includes(n) && !named.includes(n)) };
}

const OWN = MENO_DOES.filter((k) => kindInfo(k).takes.length);

describe("every entry that goes into a step", () => {
  for (const drawings of [true, false])
    it(`comes out of it, or is named, or the step says why it does not run: ${drawings ? "drawings and molecules in 3D together" : "molecules in 3D"}`, async () => {
      const ran: StepKind[] = [];
      for (const kind of OWN) {
        const was = await walked(kind, drawings);
        if ("why" in was) {
          expect(was.why, kind).not.toBe("");
          continue;
        }
        ran.push(kind);
        // (the parts of a complex are in its one molecule, each counted)
        if (kind === "combine") expect(was.said).toContain("3 parts as one complex");
        else expect([kind, was.lost]).toEqual([kind, []]);
      }
      // (those that ran, so that a walk that runs nothing is seen)
      expect(ran).toEqual(
        drawings
          ? ["filter", "check-structures", "stereoisomers", "onto-structures"]
          : ["minimise", "energy-window", "duplicates", "filter", "rank", "take-frames", "as-conformers", "tag", "species", "combine", "measure", "merge", "fewer-side", "rebond", "compare-bonding", "barrier", "displace"],
      );
    }, 20_000);

  it("of molecules in 3D beside drawings, says each something was found in, with what, and counts those with nothing, whose names its tip has", () => {
    const step = { kind: "check-structures" as const, options: {} };
    const methanol = (name: string): Molecule3D => ({ ...in3d(name, METHANOL, "0-1 0-2 0-3 0-4 1-5"), id: 1 });
    const methyl = (name: string): Molecule3D => ({ ...in3d(name, "C 0 0 0; H 1.08 0 0; H -0.54 0.94 0; H -0.54 -0.94 0", "0-1 0-2 0-3"), id: 1 });
    expect(beside3dSaid(step, [methanol("a")])).toBe("1 in 3D: nothing found");
    expect(beside3dSaid(step, [methanol("a"), methyl("m"), methanol("b")])).toBe("3 in 3D checked and left in the set: m, a radical: unpaired electrons on C; nothing found in 2");
    expect(clear3dNamed(step, [methanol("a"), methyl("m"), methanol("b")])).toBe("Checked in 3D and left in the set, nothing found: a, b");
    expect([clear3dNamed(step, [methyl("m")]), clear3dNamed({ kind: "conformers", options: {} }, [methanol("a")])]).toEqual([null, null]);
    expect(beside3dSaid(step, "abcdefg".split("").map(methanol))).toBe("7 in 3D: nothing found");
  });

  it("of a molecule in 3D, is checked by its own bonds, no hydrogen counted that is not there", () => {
    const found = (name: string, atoms: string, bonds = "", more: Partial<Molecule3D> = {}, keep: Check[] = []) => foundIn3d({ ...in3d(name, atoms, bonds, more), id: 1 }, new Set(keep));
    const METHYL = "C 0 0 0; H 1.08 0 0; H -0.54 0.94 0; H -0.54 -0.94 0";
    const SALT = "Na 0 0 0; Cl 2.4 0 0";
    const whole = { wholeWithoutH: true as const };
    expect(found("methanol", METHANOL, "0-1 0-2 0-3 0-4 1-5")).toBe("nothing found");
    // (three H on a carbon in 3D are a methyl radical's: as a drawing its fourth would be filled in)
    expect(found("methyl", METHYL, "0-1 0-2 0-3")).toBe("a radical: unpaired electrons on C");
    expect(found("methyl", METHYL, "0-1 0-2 0-3", {}, ["radicals"])).toBe("nothing found");
    expect(found("salt", SALT, "", whole)).toMatch(/^2 parts/);
    expect(found("salt", SALT, "", whole, ["parts", "radicals"])).toBe("nothing found");
    expect(found("five", "C 0 0 0; H 1 0 0; H 0 1 0; H 0 0 1; H -1 0 0; H 0 -1 0", "0-1 0-2 0-3 0-4 0-5")).toBe("an atom with more bonds than it can have (C)");
    expect(found("CuCl2", "Cu 0 0 0; Cl 2.1 0 0; Cl -2.1 0 0", "0-1 0-2", whole)).toBe("an odd number of electrons (Cu)");
    expect(found("ferrous", "Fe 0 0 0; Cl 2.1 0 0; Cl -2.1 0 0", "0-1 0-2", whole)).toBe("not checked for radicals (Fe)");
    expect(found("from places", METHANOL, "0-1 0-2 0-3 0-4 1-5", { bondOrders: "unknown" })).toBe("not checked: its bond orders are not known");
  });
});
