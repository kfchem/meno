import { describe, expect, it } from "vitest";
import { byResidue, inventedChain, listedEntry, wholeChain, type InventedResidue, type ListedAtom } from "../../../../testing/inventedChain";
import type { Molecule3D } from "../store/types";
import { isSkeleton, stillBare, stillBareMark } from "../utils/completeness";
import { knownOfMolecules } from "../utils/written";
import { addChainHydrogens, canAddToChains, canBeWholeWithoutH, chainsAsked, saidOfChains } from "./chainProtonation";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";

const placed = (m: ReturnType<typeof listedEntry>): Molecule3D => ({ ...m, id: 1, at: { x: 0, y: 0 } });
const opened = (atoms: ListedAtom[]) => placed(listedEntry(atoms));
/** What is said of an entry: whether it is a skeleton, what its mark says, and whether either way on is offered. */
const said = (m: Molecule3D) => [isSkeleton(m) ? "skeleton" : "whole", stillBareMark(m), canAddToChains(m), canBeWholeWithoutH(m)];
const WHOLE = ["whole", null, false, false];

const CHAIN: InventedResidue[] = [{ name: "GLY" }, { name: "ASP" }, { name: "SER" }, { name: "GLY", end: true }];
const chain = wholeChain(CHAIN);
/** A water, `x` along: its oxygen and its two hydrogens. */
const water = (seq: number, x: number, res = "HOH"): [ListedAtom, ListedAtom, ListedAtom] => {
  const atom = (name: string, el: string, dx: number, y: number): ListedAtom => ({ record: res === "HOH" ? "HETATM" : "ATOM", name, res, seq, el, at: { x: x + dx, y, z: 0 } });
  return [atom("O", "O", 0, -20), atom("H1", "H", 0.957, -20), atom("H2", "H", -0.24, -19.073)];
};
const alone = (res: string, el: string, seq: number, record = "ATOM"): ListedAtom => ({ record, name: res, res, seq, el, at: { x: 0, y: 20 + 6 * (seq % 10), z: 0 } });
const bondsOf = (m: Molecule3D, name: string) => m.bonds.filter((b) => [b.a1, b.a2].some((i) => m.biopolymer!.residues[m.biopolymer!.residueOf[i]].name === name));

describe("an entry that has its hydrogens is whole", () => {
  it("listed in each residue, after all its other atoms, or there as one residue of another name", () => {
    expect(said(opened(byResidue(chain)))).toEqual(WHOLE);
    expect(said(opened([...chain.heavy, ...chain.hydrogens]))).toEqual(WHOLE);
    expect(said(opened([...chain.heavy, ...chain.hydrogens.map((h) => ({ ...h, record: "HETATM", res: "UNL", chain: " ", seq: 1 }))]))).toEqual(WHOLE);
    expect(knownOfMolecules([opened([...chain.heavy, ...chain.hydrogens])])).toEqual(knownOfMolecules([opened(byResidue(chain))]));
  });
  it("with one listed after them too far from its atom to be bonded: its residue's, by name and number", () => {
    // (a serine's, listed so, all drawn out from their atoms; another residue's still told by their bonds)
    const far = chain.hydrogens.map((h) => (h.res === "SER" ? { ...h, at: { ...h.at, z: h.at.z + 40 } } : h));
    expect(said(opened([...chain.heavy, ...far]))).toEqual(WHOLE);
    expect(said(opened(byResidue({ heavy: chain.heavy, hydrogens: far })))).toEqual(WHOLE);
    const other = far.map((h) => (h.res === "SER" ? { ...h, seq: 77 } : h));
    expect(said(opened([...chain.heavy, ...other]))).toEqual(["skeleton", "1 residue without hydrogens", false, true]);
  });
  it("and its waters, listed either way, each bonded to its own two; no water to a hydrogen that has its atom", () => {
    const [a, b] = [water(90, -20), water(91, -30)];
    for (const listed of [[...a, ...b], [a[0], b[0], ...a.slice(1), ...b.slice(1)]]) {
      const m = opened([...byResidue(chain), ...listed]);
      expect([said(m), bondsOf(m, "HOH").length]).toEqual([WHOLE, 4]);
    }
    const sol = [water(90, -20, "SOL"), water(91, -30, "SOL")];
    const m = opened([...byResidue(chain), sol[0][0], sol[1][0], ...sol[0].slice(1), ...sol[1].slice(1)]);
    expect([said(m), bondsOf(m, "SOL").length]).toEqual([WHOLE, 4]);
    // (all of an entry's hydrogens listed last as one residue of another name, its waters' too)
    const last = [...chain.hydrogens, ...a.slice(1), ...b.slice(1)].map((h): ListedAtom => ({ ...h, record: "HETATM", res: "UNL", chain: " ", seq: 1 }));
    const unnamed = opened([...chain.heavy, a[0], b[0], ...last]);
    expect([said(unnamed), bondsOf(unnamed, "HOH").length]).toEqual([WHOLE, 4]);
    // (a water's oxygen 1.1 angstroms from a serine's hydroxyl hydrogen, the chain's hydrogens listed last)
    const [hg, og] = [chain.hydrogens.find((h) => h.name === "HG")!.at, chain.heavy.find((x) => x.name === "OG")!.at];
    const out = (p: "x" | "y" | "z") => hg[p] + ((hg[p] - og[p]) / 0.97) * 1.1;
    const near = opened([...chain.heavy, { ...a[0], at: { x: out("x"), y: out("y"), z: out("z") } }, ...chain.hydrogens]);
    expect([bondsOf(near, "HOH"), stillBareMark(near)]).toEqual([[], "1 water without hydrogens"]);
  });
  it("with ions, whichever records they are written in", () => {
    for (const [res, el] of [["NA", "Na"], ["CL", "Cl"], ["ZN", "Zn"], ["K", "K"], ["MG", "Mg"], ["IOD", "I"]])
      for (const record of ["ATOM", "HETATM"]) expect([res, record, said(opened([...byResidue(chain), alone(res, el, 101, record)]))]).toEqual([res, record, WHOLE]);
    // (an oxide's oxygen, named as the element; not an ammonium's nitrogen)
    expect(said(opened([...byResidue(chain), alone("O", "O", 101, "HETATM")]))).toEqual(WHOLE);
    expect(said(opened([...byResidue(chain), alone("NH4", "N", 101, "HETATM")]))).toEqual(["skeleton", "1 other atom without hydrogens", false, true]);
  });
  it("with a peptide bond as long as 2.5 angstroms, and no further: there it is cut", () => {
    const [c, n] = [chain.heavy.find((a) => a.seq === 2 && a.name === "C")!.at, chain.heavy.find((a) => a.seq === 3 && a.name === "N")!.at];
    const d = Math.hypot(n.x - c.x, n.y - c.y, n.z - c.z);
    const drawnOut = (to: number) => opened(byResidue(chain).map((a) => (a.seq < 3 ? a : { ...a, at: { x: a.at.x + ((n.x - c.x) / d) * (to - d), y: a.at.y + ((n.y - c.y) / d) * (to - d), z: a.at.z + ((n.z - c.z) / d) * (to - d) } })));
    for (const to of [1.64, 1.94, 2.45]) expect([to, said(drawnOut(to))]).toEqual([to, WHOLE]);
    // (its nitrogen has its one hydrogen: the carbonyl it was on has neither)
    expect(said(drawnOut(2.6))).toEqual(["skeleton", "1 cut chain end without hydrogens", false, true]);
  });
  it("by the names a dynamics program gives its residues", () => {
    for (const [name, called, by] of [["HIS", "HIE", { his: "epsilon" }], ["HIS", "HID", { his: "delta" }], ["HIS", "HIP", { his: "both" }], ["ASP", "ASH", { asp: "second" }], ["GLU", "GLH", { glu: "second" }], ["LYS", "LYN", { lys: "neutral" }], ["CYS", "CYM", { cys: "thiolate" }]] as const) {
      const its = byResidue(wholeChain([{ name: "GLY" }, { name }, { name: "GLY", end: true }], by));
      expect([called, said(opened(its.map((a) => (a.res === name ? { ...a, res: called } : a))))]).toEqual([called, WHOLE]);
      expect([name, said(opened(its))]).toEqual([name, WHOLE]);
    }
  });
  it("but not where one of its residues has none, of a name Meno knows or not, or none on its carbons", () => {
    const without = (f: (a: ListedAtom) => boolean) => byResidue(chain).filter((a) => a.el !== "H" || !f(a));
    const BARE = ["skeleton", "1 residue without hydrogens", false, true];
    expect(said(opened(without((a) => a.seq === 3)))).toEqual(BARE);
    expect(said(opened(without((a) => a.seq === 3).map((a) => (a.seq === 3 ? { ...a, res: "SEP" } : a))))).toEqual(BARE);
    expect(said(opened(without((a) => a.seq === 3 && a.name.startsWith("HB"))))).toEqual(BARE);
    // (one missing of two on a carbon: it may be bonded to what is not there)
    expect(said(opened(without((a) => a.name === "HB2")))).toEqual(WHOLE);
  });
});

describe("an entry is refused with a way on", () => {
  it("its card, while its chains have none; else it can be said to be whole, and its mark is gone with that", async () => {
    const m = placed(inventedChain(CHAIN, { water: true }));
    expect(said(m)).toEqual(["skeleton", null, true, false]);
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(d, m));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const p = chainsAsked(store.getState().molecules3d[0])!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const given = store.getState().molecules3d[0];
    expect(said(given)).toEqual(["skeleton", "1 water without hydrogens", false, true]);
    expect(stillBare(given)).toEqual({ residues: 0, ends: 0, waters: 1, others: 0 });
    expect(said({ ...given, wholeWithoutH: true })).toEqual(WHOLE);
  });
  it("and an ion among the chain's records is none of its residues: not named, and the chain's orders known once it is given; its waters keep the hydrogens they came with, listed last", async () => {
    const [a, b] = [water(90, -20), water(91, -30)];
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(d, opened([...chain.heavy, alone("NA", "Na", 101), alone("CL", "Cl", 102), a[0], b[0], ...a.slice(1), ...b.slice(1)])));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const p = chainsAsked(store.getState().molecules3d[0])!;
    expect(saidOfChains(p).flatMap((s) => s.residues.map((r) => r.name))).toEqual(["GLY 1 (A)"]);
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = store.getState().molecules3d[0];
    expect([said(m), m.chainOrders, bondsOf(m, "HOH").length]).toEqual([WHOLE, "chosen", 4]);
  });
  it("also of alpha carbons alone, or in frames, for which the card has nothing", () => {
    const trace = opened(chain.heavy.filter((a) => a.name === "CA"));
    expect([canAddToChains(trace), saidOfChains(chainsAsked(trace)!).map((s) => s.residues.length), canBeWholeWithoutH(trace)]).toEqual([true, [4], true]);
    const m = placed(inventedChain(CHAIN));
    expect(canBeWholeWithoutH({ ...m, frames: [m.atoms.map(({ x, y, z }) => ({ x, y, z }))] as unknown as Molecule3D["frames"] })).toBe(true);
  });
});
