import { describe, expect, it } from "vitest";
import type { Molecule } from "../../../../lib/chem/molecule";
import { dielsAlder } from "../../../../lib/chem/reactionMap.fixtures";
import { addMolecule3d, createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { addSet, addStep, connect } from "./model";
import { inputKey, resultOf, stateOf, stepOf } from "./flow";
import { runStep, type RunWith } from "./run";
import "../../../../testing/runsThere";

// A workflow run whole, saved and opened again (docs/WORKFLOWS.md, *Saving and sharing*): each step done as it was - what
// comes into it read back as it was written, so that its key is the one it ran on.

const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };

/** `doc` through Save and Open as the app does them: its workspace's JSON written from the page, read, and opened in a new tab. */
function savedAndOpened(doc: WorkspaceDocument): { text: string; opened: WorkspaceDocument } {
  const d = createWorkspaceDocument();
  const store = createEditorStore(d);
  connectStoreToDocument(store, d);
  d.edit("as it was", () => doc);
  const text = workspaceText(store.getState());
  const again = createWorkspaceDocument();
  const opened = createEditorStore(again);
  connectStoreToDocument(opened, again);
  opened.getState().openWorkspace(readWorkspace(text)!, true);
  return { text, opened: again.getState() };
}

describe("a workflow run, saved and opened again", () => {
  /**
   * A Diels-Alder's reactants (one set) and its product (another); Atom map writes the product in the reactants' numbering -
   * and says so, in a label that rides on - Merge takes the reactants and the product mapped, and Tag what Merge gave.
   */
  function ran(): { doc: WorkspaceDocument; steps: number[] } {
    const da = dielsAlder();
    const mol = (m: Molecule, x: number) => ({ at: { x, y: 0 }, atoms: m.atoms, bonds: m.bonds });
    let doc: WorkspaceDocument = addMolecule3d(emptyWorkspaceDocument(), mol(da.reactants[0], 0));
    doc = addMolecule3d(doc, mol(da.product, 20));
    const reactants = doc.nextWorkflowId ?? 1;
    doc = addSet(doc, { x0: -4, y0: -4, x1: 4, y1: 4 });
    const product = doc.nextWorkflowId!;
    doc = addSet(doc, { x0: 16, y0: -4, x1: 24, y1: 4 });
    const map = doc.nextWorkflowId!;
    doc = addStep(doc, "atom-map", 40, 0, { moleculesAre: "each", referenceIs: "each", bonds: "change" });
    doc = connect(connect(doc, { set: reactants }, map, "reference"), { set: product }, map, "molecules");
    const merge = doc.nextWorkflowId!;
    doc = addStep(doc, "merge", 80, 0);
    doc = connect(connect(doc, { set: reactants }, merge, "first"), { set: resultOf(doc, map, "out")!.id }, merge, "second");
    const tag = doc.nextWorkflowId!;
    doc = addStep(doc, "tag", 120, 0, { name: "side", value: "product" });
    doc = connect(doc, { set: resultOf(doc, merge, "out")!.id }, tag);
    return { doc: runStep(doc, tag, W), steps: [map, merge, tag] };
  }
  const states = (doc: WorkspaceDocument, steps: number[]) => steps.map((id) => stateOf(doc, stepOf(doc, id)!, "meno"));

  it("shows each step done as it was - Atom map's, and those after it that take its numbering's label", () => {
    const { doc, steps } = ran();
    expect(states(doc, steps)).toEqual(["done", "done", "done"]);
    const { text, opened } = savedAndOpened(doc);
    // (the label Atom map gives is there to be read)
    expect(text).toContain("\"numbering\"");
    expect(states(opened, steps)).toEqual(["done", "done", "done"]);
  });

  it("keys a step on what comes in as it ran on it, every kind of property a molecule keeps written in any order of its fields", () => {
    // (each object's fields the other way round from how a property is read: whatever order a step writes them in)
    const turned = (v: unknown): unknown =>
      Array.isArray(v) ? v.map(turned) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, turned(x)])) : v;
    const at = { geometry: "g1", kelvin: 298.15, atm: 1, solvent: "water" };
    const by = { step: "4", run: "1", plugin: "a-plugin", version: "1.0", program: "a-program", method: "M1", basis: "B1", treatment: "quasi-RRHO", pointGroup: "C1", symmetryNumber: 1 };
    const part = { property: "energy", value: -1.3, unit: "Eh", at, by };
    const properties = {
      energy: { value: -1.2, unit: "Eh", at, by, status: "computed" },
      id: { value: "start-1", unit: "none", label: true, status: "computed" },
      converged: { value: true, unit: "none", status: "computed" },
      logp: { value: 1.1, unit: "none", of: "key-1", status: { notApplicable: "its bonding changed" } },
      dipole: { value: 0, unit: "none", status: { failed: "did not converge" } },
      grid: { value: { table: { columns: [{ name: "x", unit: "none" }], rows: [[1], [2]] } }, unit: "none", status: "computed" },
      restraints: { value: { restraints: [{ kind: "distance", atoms: [0, 1], value: 1.2, strength: 500 }, { kind: "fixed", atoms: [0] }], start: [0, 0, 0, 1.2, 0, 0] }, unit: "none", label: true, status: "computed" },
      G: { value: -1.21, unit: "Eh", at, by, status: "computed", parts: [{ ...part, parts: [part] }, part], ensemble: { of: 2 } },
    };
    let doc: WorkspaceDocument = addMolecule3d(emptyWorkspaceDocument(), {
      at: { x: 0, y: 0 },
      atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.2, y: 0, z: 0 }],
      bonds: [{ a1: 0, a2: 1, order: 2 }],
      properties: [turned(properties) as never],
    } as never);
    const given = doc.nextWorkflowId ?? 1;
    doc = addSet(doc, { x0: -4, y0: -4, x1: 4, y1: 4 });
    const tag = doc.nextWorkflowId!;
    doc = addStep(doc, "tag", 40, 0, { name: "side", value: "product" });
    doc = connect(doc, { set: given }, tag);
    const { opened } = savedAndOpened(doc);
    // (every property read back - none left out, which would change the key for another reason)
    expect(Object.keys(opened.molecules3d![0].properties![0])).toEqual(Object.keys(turned(properties) as object));
    expect(inputKey(opened, stepOf(opened, tag)!, "meno")).toBe(inputKey(doc, stepOf(doc, tag)!, "meno"));
  });

  it("shows them done still once saved again and opened again", () => {
    const { doc, steps } = ran();
    const once = savedAndOpened(doc).opened;
    const twice = savedAndOpened(once);
    expect(states(twice.opened, steps)).toEqual(["done", "done", "done"]);
    // (written the same each time)
    expect(twice.text).toBe(savedAndOpened(once).text);
  });
});
