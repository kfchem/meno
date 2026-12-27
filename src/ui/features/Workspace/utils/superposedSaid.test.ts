// What a superposition's chip says (docs/WORKSPACE.md, *Superposition*).
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { superposedFacts } from "./superposedSaid";
import { laidWith } from "./superposition3d";
import { chipCopy, singleChipRuns } from "./chipSaid";
import { detailsLaid, LIVE } from "../pageGl/liveChip";
import { entry, molecule, moved, onHelix, ring, turn, type V } from "../../../../lib/chem/superpose.fixtures";
import type { Superposed } from "../../../../lib/chem/superpose";
import type { Molecule3D, SuperposedFit } from "../store/types";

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

/** What the rows say of the structures as `change` makes them, one after another. */
const laidNow = (state: () => { molecules3d: readonly Molecule3D[] }, change: (m: Molecule3D) => Molecule3D) => superposedFacts(state().molecules3d.map(change), {}).groups![0].rows.map((r) => r.text);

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
        ["", "The same atoms and bonds, without hydrogens"],
      ],
    });
    // (told by their colours; by strength, no dots)
    const { colour: a } = state().molecules3d[0].superposed!;
    const { colour: b } = state().molecules3d[1].superposed!;
    expect(facts().groups![0].rows.map((r) => r.dot)).toEqual([a, b, undefined]);
    state().tellApart3d(1, true);
    expect(facts().groups![0].rows.map((r) => r.dot)).toEqual([undefined, undefined, undefined]);
    // (its Copy: all of it as text)
    expect(chipCopy(facts(), 0)).toBe("RMSD 0.00 Å · 6 atoms\n\nRMSD after superposing\nfirst\tThe one the other is on\nStructure 2\t0.00 Å over 6 atoms\n\tThe same atoms and bonds, without hydrogens");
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
    expect(rows[2]).toEqual(["", "4 more than 2 Å apart left out"]);
    expect(rows[3][1]).toMatch(/^\d\.\d\d Å if laid over all 22$/);
    expect(rows[4]).toEqual(["", "Chain B on A by sequence, 22 of 22 identical"]);
    // (another model of the entry shown, where one of the four is as near as those kept: they are left out all the same, and not said to be apart)
    const near = laidNow(state, (m) => {
      const its = m.biopolymer!;
      const from = state().molecules3d[0].atoms;
      return m.superposed!.fit ? { ...m, biopolymer: its, atoms: moved({ atoms: from, bonds: [] }).atoms.map((a, i) => ({ ...m.atoms[i], x: a.x, y: a.y, z: a.z })) } : m;
    });
    expect(near[2]).toEqual("4 left out");
  });

  /** What a second structure's rows say under its RMSD, laid on the first. */
  const under = async (first: Superposed, second: Superposed) => {
    const { state, said } = page([first, moved(second)]);
    await state().superpose3d(1, [2]);
    return said().rows.slice(2).map((r) => r[1]);
  };

  /** A fit as it is held, changed. */
  const heldAs = (change: Partial<SuperposedFit>) => (m: Molecule3D): Molecule3D => (m.superposed!.fit ? { ...m, superposed: { ...m.superposed!, fit: { ...m.superposed!.fit, ...change } } } : m);

  it("two tautomers: one skeleton, and not that they are the same", async () => {
    // (acetaldehyde and ethenol)
    const skeleton: [string, V][] = [["C", [0, 0, 0]], ["C", [1.5, 0, 0]], ["O", [2.1, 1.1, 0]]];
    const hydrogens: [string, V][] = [["H", [-0.4, 1, 0.2]], ["H", [-0.4, -0.5, 0.9]], ["H", [-0.4, -0.5, -0.9]], ["H", [2.1, -0.9, 0]]];
    const aldehyde = molecule([...skeleton, ...hydrogens], [[0, 1, 1], [1, 2, 2], [0, 3, 1], [0, 4, 1], [0, 5, 1], [1, 6, 1]]);
    const enol = molecule([...skeleton, ...hydrogens], [[0, 1, 2], [1, 2, 1], [0, 3, 1], [0, 4, 1], [2, 5, 1], [1, 6, 1]]);
    expect(await under(aldehyde, enol)).toEqual(["The same skeleton, hydrogens in other places"]);
  });

  it("an allene's axis and a metal's arrangement, each named by its atoms", async () => {
    // (1,3-dichloroallene, the far end turned one way or the other: not each other's mirror image as they stand)
    const allene = (deg: number) => {
      const far = turn(deg, [1, 0, 0]);
      return molecule(
        [["C", [0, 0, 0]], ["C", [1.31, 0, 0]], ["C", [2.62, 0, 0]], ["Cl", [-0.87, 1.5, 0]], ["Cl", far([3.49, 1.5, 0])], ["H", [-0.54, -0.94, 0]], ["H", far([3.16, -0.94, 0])]],
        [[0, 1, 2], [1, 2, 2], [0, 3, 1], [2, 4, 1], [0, 5, 1], [2, 6, 1]],
      );
    };
    expect(await under(allene(90), allene(-70))).toContain("Opposite configuration along C1=C2=C3");
    const square = (donors: string[]) =>
      molecule([["Pt", [0, 0, 0]], ...donors.map((el, k): [string, V] => [el, [[2.2, 0, 0], [0, 2.2, 0], [-2.2, 0, 0], [0, -2.2, 0]][k] as V])], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]);
    expect(await under(square(["Cl", "Cl", "N", "N"]), square(["Cl", "N", "Cl", "N"]))).toEqual(["The same atoms and bonds", "Another arrangement around Pt1"]);
  });

  it("mirror images with nothing the other way round: that they are, and no more", async () => {
    const butane = (deg: number) => molecule([["C", [1.44, 0, -0.51]], ["C", [0, 0, 0]], ["C", [0, 0, 1.53]], ["C", turn(deg, [0, 0, 1])([1.44, 0, 2.04])]], [[0, 1, 1], [1, 2, 1], [2, 3, 1]]);
    expect(await under(butane(60), butane(-60))).toEqual(["The same atoms and bonds", "Mirror images of each other as they stand"]);
  });

  it("short chains by their residues' numbers; and a number over every pair, where no part comes near", async () => {
    const helix = (n: number) => Array.from({ length: n }, (_, k) => onHelix(k));
    expect(await under(entry([["A", "GWCHM", helix(5)]]), entry([["B", "GKCHD", helix(5)]]))).toEqual(["Chain B on A by residue numbers, 3 of 5 identical"]);
    const apart = (gap: number) => entry([["A", "WCHM", [[0, 0, 0], [3.8, 0, 0], [3.8, gap, 0], [3.8, gap, 3.8]]]]);
    expect(await under(apart(20), apart(60))).toEqual(["Chain A on A by sequence, 4 of 4 identical", "No three came within 2 Å together, so none were left out"]);
  });

  it("chains alike in fold alone: that, and nothing of their sequences being the ground; repeats: in how many other places", async () => {
    const letters = "MKTAYIAKQRQISFVKSHFSRQ";
    const places = [...letters].map((_, k) => onHelix(k));
    const { state } = page([entry([["A", letters, places]]), moved(entry([["B", letters, places]]))]);
    await state().superpose3d(1, [2]);
    const { chains } = state().molecules3d[1].superposed!.fit!;
    const as = (more: Partial<NonNullable<typeof chains>>, change: Partial<SuperposedFit> = {}) => laidNow(state, heldAs({ ...change, chains: { ...chains!, ...more } })).slice(2);
    expect(as({ fold: 0.6, identical: 4 })).toEqual(["Chain B on A, 4 of 22 identical", "Alike in fold, not shown to be related"]);
    // (of several, the pair that is alike so, by its chains; more than two pairs, how many; all of them: as of one)
    const three = { ids: ["B, D, F", "A, C, E"] as [string, string], fold: 0.6 };
    const last = (more: Parameters<typeof as>[0]) => as(more).slice(1);
    expect(last({ ...three, foldOf: [1] })).toEqual(["Alike in fold, not shown to be related: D on C"]);
    expect(last({ ...three, foldOf: [0, 2] })).toEqual(["Alike in fold, not shown to be related: B on A, F on E"]);
    expect(last({ ids: ["B, D, F, H", "A, C, E, G"], fold: 0.6, foldOf: [0, 1, 2] })).toEqual(["Alike in fold, not shown to be related: 3 of the 4 pairs"]);
    expect(last({ ...three, foldOf: [0, 1, 2] })).toEqual(["Alike in fold, not shown to be related"]);
    // (one saved before it was held which: that not all are, said once)
    expect(last(three)).toEqual(["Not all of them shown to be related"]);
    expect(last({ ...three, doubt: "ends" })).toEqual(["Not all of them shown to be related"]);
    expect(last({ ...three, foldOf: [1], doubt: "ends" })).toEqual(["Alike in fold, not shown to be related: D on C", "Not all of them shown to be related"]);
    expect(as({ along: 1 })[1]).toBe("Repeats: 1 other place along them fitted nearly as well");
    expect(as({ along: 3 })[1]).toBe("Repeats: 3 other places along them fitted nearly as well");
    expect(as({ far: 5 })[1]).toBe("Only 5 came within 2 Å together, so none were left out");
    expect(as({}, { searched: false })[1]).toBe("Two other chains of theirs could fit better");
  });

  it("chains alike without being shown to be related: by sequence, and why that shows it not - of several, that not all are", async () => {
    const helix = (n: number) => Array.from({ length: n }, (_, k) => onHelix(k));
    const chain = (id: string, letters: string) => entry([[id, letters, helix(letters.length)]]);
    // (two collagens, each of one unit over and over; one tag on two short peptides; and what a fit held as too short, or of several chains, says)
    const collagens = await under(chain("A", "GPPGPAGKPGEP".repeat(4)), chain("B", "GPAGPPGEPGPQ".repeat(4)));
    expect(collagens[0]).toMatch(/^Chain B on A by sequence, \d\d of \d\d identical$/);
    expect(collagens[1]).toBe("Alike only where they repeat, not shown to be related");
    const tag = "MGSSHHHHHHSSGLVPRGSHM";
    expect(await under(chain("A", `${tag}WYEDNACTRI`), chain("B", `${tag}KQNFPVELDC`))).toContain("Alike only at their ends, not shown to be related");
    const { state } = page([chain("A", "MKTAYIAKQRQISFVKSHFSRQ"), moved(chain("B", "MKTAYIAKQRQISFVKSHFSRQ"))]);
    await state().superpose3d(1, [2]);
    const { chains } = state().molecules3d[1].superposed!.fit!;
    expect(chains!.doubt).toBeUndefined();
    const as = (more: Partial<NonNullable<typeof chains>>) => laidNow(state, heldAs({ chains: { ...chains!, ...more } })).slice(2);
    expect(as({ doubt: "short" })).toEqual(["Chain B on A by sequence, 22 of 22 identical", "Too short to show whether they are related"]);
    for (const doubt of ["repeats", "ends", "short"] as const) expect(as({ ids: ["A, B", "C, D"], doubt })).toEqual(["Chains A, B on C, D by sequence, 22 of 22 identical", "Not all of them shown to be related"]);
  });

  it("where another way could be better, how - and nothing of it where all were tried", async () => {
    const { state } = page([centre("N", "F"), moved(centre("N", "F"))]);
    await state().superpose3d(1, [2]);
    expect(laidNow(state, (m) => m).slice(2)).toEqual(["The same atoms and bonds"]);
    expect(laidNow(state, heldAs({ searched: false })).slice(2)).toEqual(["The same atoms and bonds", "Another pairing of like atoms could lie nearer"]);
    expect(laidNow(state, heldAs({ searched: false, basis: "shared" })).slice(2)).toEqual(["The part they share", "The part they share could be larger, or lie nearer"]);
  });

  it("what was not compared: a metal far from any shape, a crowded biaryl turned the other way - and that the two are mirror images, beside it", async () => {
    // (six donors heaped to one side, far from any shape, and at an octahedron's corners)
    const calcium = (places: V[]) => molecule([["Ca", [0, 0, 0]], ...places.map((p, k): [string, V] => [["Cl", "Br", "I", "N", "P", "S"][k], p.map((v) => 2.4 * v) as V])], places.map((_, k) => [0, k + 1, 1]));
    const heaped: V[] = [[1, 0, 0], [0.8, 0.6, 0], [0.8, -0.6, 0], [0.8, 0, 0.6], [0.8, 0, -0.6], [-1, 0, 0]];
    const corners: V[] = [[1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [-1, 0, 0]];
    expect(await under(calcium(corners), calcium(heaped))).toEqual(["The same atoms and bonds", "Arrangement around Ca1 not compared"]);
    const biaryl = (deg: number) => {
      const one = ring();
      const groups: V[] = [1, 5].map((k) => one[k].map((v) => v * 2.24) as V);
      const half: [string, V][] = [...one.map((v): [string, V] => ["C", v]), ["Cl", groups[0]], ["Br", groups[1]]];
      const other = half.map(([el, v]): [string, V] => [el, turn(deg, [1, 0, 0])([2 * 1.397 + 1.49 - v[0], v[1], v[2]])]);
      const bonds = [0, 8].flatMap((n) => [...[0, 1, 2, 3, 4, 5].map((k): [number, number, number] => [n + k, n + ((k + 1) % 6), k % 2 ? 1 : 2]), [n + 1, n + 6, 1] as [number, number, number], [n + 5, n + 7, 1] as [number, number, number]]);
      return molecule([...half, ...other], [...bonds, [0, 8, 1]]);
    };
    expect(await under(biaryl(80), biaryl(-80))).toEqual(["The same atoms and bonds", "Handedness at C1-C9 not compared", "Mirror images of each other as they stand"]);
  });

  it("each on a line of its own that its card holds whole, however many stand together", async () => {
    const { state } = page([{ ...centre("N", "F"), title: "2-hydroxypyridine" }, moved(centre("N", "F"))]);
    await state().superpose3d(1, [2]);
    const said = [
      "19 more than 2 Å apart left out",
      "1.81 Å if laid over all 139",
      "Chain B on A by residue numbers, 104 of 139 identical",
      "Alike in fold, not shown to be related",
      "Alike in fold, not shown to be related: AA on BB, CC on DD",
      "In a line here: any turn about it would fit as well",
      "Alike only where they repeat, not shown to be related",
      "Alike only at their ends, not shown to be related",
      "Too short to show whether they are related",
      "Not all of them shown to be related",
      "Repeats: 3 other places along them fitted nearly as well",
      "Only 12 came within 2 Å together, so none were left out",
      "The same atoms and bonds, without hydrogens",
      "The same skeleton, hydrogens in other places",
      "Opposite configuration at C11, C12, C13, C14, C15, C16",
      "Arrangement around Pt1 not compared",
      "Handedness at C11-C12-C13-C14-C15-C16 not compared",
      "Mirror images of each other as they stand",
      "Another pairing of like atoms could lie nearer",
      "The part they share could be larger, or lie nearer",
      "Two other chains of theirs could fit better",
    ];
    const facts = superposedFacts(state().molecules3d, {});
    const [group] = facts.groups!;
    const laid = detailsLaid([{ ...group, rows: [...group.rows, ...said.map((text) => ({ label: "", text }))] }]);
    expect(laid.groups[0].rows.slice(-said.length).map((r) => r.lines)).toEqual(said.map((text) => [text]));
    expect(laid.width).toBeLessThanOrEqual(LIVE.detailsMost);
  });

  it("three: from the least to the most; one whose fit is gone says so", async () => {
    const off = { ...moved(centre("N", "F")), atoms: moved(centre("N", "F")).atoms.map((a, i) => (i === 5 ? { ...a, x: a.x + 1 } : a)) };
    const { state, said } = page([centre("N", "F"), moved(centre("N", "F")), off]);
    await state().superpose3d(1, [2, 3]);
    expect(said().line).toMatch(/^3 structures · RMSD 0\.00 to 0\.\d\d Å$/);
    expect(superposedFacts(laidWith(state().molecules3d, state().molecules3d[0]), {}).groups![0].rows[0].text).toBe("The one the others are on");
    // (the first deleted: the two left lie as they did, neither on the other)
    state().removeMolecule3d(1);
    expect(superposedFacts(laidWith(state().molecules3d, state().molecules3d[0]), {}).title).toBe("2 structures superposed");
    expect(superposedFacts(laidWith(state().molecules3d, state().molecules3d[0]), {}).groups![0].rows.map((r) => r.text)).toEqual(Array(2).fill("No RMSD: kept as it lies, not laid by any atoms"));
  });
});
