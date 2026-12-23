// What a superposition's chip says (docs/WORKSPACE.md, *Superposition*).
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { superposedFacts } from "./superposedSaid";
import { laidWith } from "./superposition3d";
import { chipCopy, singleChipRuns } from "./chipSaid";
import { entry, molecule, moved, onHelix, type V } from "../../../../lib/chem/superpose.fixtures";
import type { Superposed } from "../../../../lib/chem/superpose";
import type { Molecule3D } from "../store/types";

function page(structures: readonly (Superposed & { title?: string })[]) {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) =>
    addMolecules3d(d, structures.map((s, i) => ({ atoms: s.atoms, bonds: s.bonds, ...(s.title ? { title: s.title } : {}), ...(s.biopolymer ? { biopolymer: s.biopolymer } : {}), at: { x: 8 * i, y: i } }) as Omit<Molecule3D, "id">)),
  );
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const state = () => store.getState();
  const facts = () => superposedFacts(laidWith(state().molecules3d, state().molecules3d[0]), state().frames3d);
  /** Its line shut, and its rows opened: each its name and value. */
  const said = () => ({ line: singleChipRuns(facts()).map((r) => r.text).join(""), rows: facts().groups![0].rows.map((r) => [r.label, r.text]) });
  return { state, facts, said };
}

/** A carbon with four unlike groups; its last two exchanged, its mirror image. */
const centre = (a: string, b: string) =>
  molecule([["C", [0, 0, 0]], ["O", [0, 0, 1.43]], ["C", [1.44, 0, -0.51]], [a, [-0.72, 1.25, -0.51]], [b, [-0.72, -1.25, -0.51]], ["C", [2.3, 1.2, -0.2]]], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [2, 5, 1]]);

describe("what a superposition's chip says", () => {
  it("two of one structure: the RMSD, over how many atoms, and by what", async () => {
    const water = (s: Superposed): Superposed => ({ ...s, atoms: [...s.atoms, { el: "H", x: 0.3, y: 0.2, z: 2.3 }], bonds: [...s.bonds, { a1: 1, a2: 6, order: 1 }] });
    const { state, facts, said } = page([{ ...water(centre("N", "F")), title: "first" }, moved(water(centre("N", "F")))]);
    await state().superpose3d(1, [2]);
    expect(said()).toEqual({
      line: "RMSD 0.00 Å · 6 atoms",
      rows: [
        ["first", "The one the other is on"],
        ["Structure 2", "0.00 Å over 6 atoms"],
        ["", "The same structure, without hydrogens"],
      ],
    });
    // (told by their colours; by strength, no dots)
    const { colour: a } = state().molecules3d[0].superposed!;
    const { colour: b } = state().molecules3d[1].superposed!;
    expect(facts().groups![0].rows.map((r) => r.dot)).toEqual([a, b, undefined]);
    state().tellApart3d(1, true);
    expect(facts().groups![0].rows.map((r) => r.dot)).toEqual([undefined, undefined, undefined]);
    // (its Copy: all of it as text)
    expect(chipCopy(facts(), 0)).toBe("RMSD 0.00 Å · 6 atoms\n\nRMSD after superposing\nfirst\tThe one the other is on\nStructure 2\t0.00 Å over 6 atoms\n\tThe same structure, without hydrogens");
  });

  it("that not every way of pairing was tried, where it was not - and nothing of it where it was", async () => {
    const { state, said } = page([centre("N", "F"), moved(centre("N", "F"))]);
    await state().superpose3d(1, [2]);
    const cut = "Not every way of pairing like atoms was tried";
    expect(said().rows.map((r) => r[1])).not.toContain(cut);
    const laid = state().molecules3d.map((m) => (m.superposed!.fit ? { ...m, superposed: { ...m.superposed!, fit: { ...m.superposed!.fit, searched: false as const } } } : m));
    expect(superposedFacts(laid, {}).groups![0].rows.map((r) => r.text)).toContain(cut);
  });

  it("the centre that is the other way round, named - never by R or S", async () => {
    const { state, said } = page([centre("N", "F"), moved({ ...centre("F", "N"), atoms: centre("F", "N").atoms.map((a, i) => (i === 5 ? { ...a, z: a.z + 0.9 } : a)) })]);
    await state().superpose3d(1, [2]);
    const { rows } = said();
    expect(rows).toContainEqual(["", "Opposite configuration at C1"]);
    expect(rows.flat().join(" ")).not.toMatch(/\b[RSEZ]\b/);
  });

  it("the double bond whose groups are on the other sides, named - never by E or Z", async () => {
    const alkene = (b1: string, b2: string) =>
      molecule(
        [["C", [0, 0, 0]], ["C", [0, 0, 1.34]], ["Br", [1.3, 0, -0.75]], ["C", [-1.3, 0, -0.75]], [b1, [1.3, 0, 2.09]], [b2, [-1.3, 0, 2.09]]],
        [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]],
      );
    const { state, said } = page([alkene("Cl", "C"), moved(alkene("C", "Cl"))]);
    await state().superpose3d(1, [2]);
    const { rows } = said();
    expect(rows).toContainEqual(["", "Opposite geometry at C1=C2"]);
    expect(rows.flat().join(" ")).not.toMatch(/\b[RSEZ]\b/);
  });

  it("chains: both numbers, which chain is on which, and how alike", async () => {
    const letters = "MKTAYIAKQRQISFVKSHFSRQ";
    const places = [...letters].map((_, k) => onHelix(k));
    const { state, said } = page([entry([["A", letters, places]]), moved(entry([["B", letters, places.map((p, k): V => (k < 18 ? p : [p[0] + 6, p[1], p[2]]))]]))]);
    await state().superpose3d(1, [2]);
    const { line, rows } = said();
    expect(line).toBe("RMSD 0.00 Å · 18 Cα");
    expect(rows[1]).toEqual(["Structure 2", "0.00 Å over 18 Cα"]);
    expect(rows[2][1]).toMatch(/^\d\.\d\d Å over all 22 aligned$/);
    expect(rows[3]).toEqual(["", "Chain B on A by sequence, 22 of 22 identical"]);
  });

  it("three: from the least to the most; one whose fit is gone says so", async () => {
    const off = { ...moved(centre("N", "F")), atoms: moved(centre("N", "F")).atoms.map((a, i) => (i === 5 ? { ...a, x: a.x + 1 } : a)) };
    const { state, said } = page([centre("N", "F"), moved(centre("N", "F")), off]);
    await state().superpose3d(1, [2, 3]);
    expect(said().line).toMatch(/^3 structures · RMSD 0\.00 to 0\.\d\d Å$/);
    state().removeMolecule3d(1);
    expect(superposedFacts(laidWith(state().molecules3d, state().molecules3d[0]), {}).title).toBe("2 structures superposed");
    expect(superposedFacts(laidWith(state().molecules3d, state().molecules3d[0]), {}).groups![0].rows.map((r) => r.text)).toEqual(["The one the other is on", "No RMSD: what it was laid by is gone"]);
  });
});
