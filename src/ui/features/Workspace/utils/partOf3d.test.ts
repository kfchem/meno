import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { mixedEntry } from "../../../../test/mixedEntry";
import { byResidue, inventedChain, listedEntry, wholeChain, type InventedResidue, type ListedAtom } from "../../../../testing/inventedChain";
import { chainLayers, chainRuns } from "../../../../lib/chem/biopolymer";
import { atomSaid, partsNamed } from "../../../../lib/chem/entryParts";
import { readStructures } from "../../../../lib/io/structures";
import { canGiveOrders } from "../chem/bondOrders";
import { addChainHydrogens, chainsAsked, saidOfChains } from "../chem/chainProtonation";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D, Turn3D } from "../store/types";
import { canAddHydrogens, ligandGroups, stillUnknown } from "./completeness";
import { partCopied, withoutParts } from "./partOf3d";
import { pdbFileText } from "../fileActions";
import { WORLD_PER_ANGSTROM } from "./molecule3d";

const ribbons = () => true;
const TURN: Turn3D = (() => {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -1.1, 0.7));
  return [q.x, q.y, q.z, q.w];
})();

/** The atoms of the first part a typed text names. */
const of = (m: Molecule3D, text: string): number[] => {
  const { residues } = partsNamed(m.biopolymer!, m.atoms, text)[0];
  return m.atoms.flatMap((_, i) => (residues.includes(m.biopolymer!.residueOf[i]) ? [i] : []));
};

/** Where each atom is seen on the page, by what it is: a molecule is drawn about the mean of its atoms, turned, so many times as large. */
function seen(m: Omit<Molecule3D, "id">, turn: Turn3D, names: readonly string[]): Map<string, [number, number]> {
  const middle = m.atoms.reduce((c, a) => c.add(new THREE.Vector3(a.x, a.y, a.z)), new THREE.Vector3()).divideScalar(m.atoms.length);
  const k = WORLD_PER_ANGSTROM * (m.magnified ?? 1);
  return new Map(
    m.atoms.map((a, i) => {
      const p = new THREE.Vector3(a.x, a.y, a.z).sub(middle).applyQuaternion(new THREE.Quaternion(...turn)).multiplyScalar(k);
      return [names[i], [m.at.x + p.x, m.at.y + p.y]];
    }),
  );
}
const saidBy = (m: Molecule3D) => m.atoms.map((_, i) => atomSaid(m.biopolymer!, i));
/** What is drawn as atoms, by what each is. */
const drawnAtoms = (m: Omit<Molecule3D, "id">) => {
  const { left } = chainLayers(m.biopolymer!, m.atoms, true, m.chainsDrawn?.primary);
  return m.atoms.flatMap((_, i) => (left[i] ? [] : [atomSaid(m.biopolymer!, i)]));
};

describe("a PDB entry without some of its atoms", () => {
  it("has the others where they were seen, each still of its residue, with the bonds among them", () => {
    const m = mixedEntry({ magnified: 2, at: { x: 40, y: -12 } });
    const gone = of(m, "HIS 57");
    const left = withoutParts(m, { atoms: gone }, ribbons, TURN)!;
    expect([m.atoms.length, left.atoms.length]).toEqual([36, 33]);
    const before = seen(m, TURN, saidBy(m));
    const names = left.atoms.map((_, i) => atomSaid(left.biopolymer!, i));
    expect(names).toEqual(saidBy(m).filter((_, i) => !gone.includes(i)));
    for (const [name, [x, y]] of seen(left, TURN, names)) {
      expect(x).toBeCloseTo(before.get(name)![0], 6);
      expect(y).toBeCloseTo(before.get(name)![1], 6);
    }
    // (its bonds: those between two atoms left, each between the same two)
    const pairs = (x: Omit<Molecule3D, "id">) => x.bonds.map((b) => `${atomSaid(x.biopolymer!, b.a1)} - ${atomSaid(x.biopolymer!, b.a2)}`);
    expect(pairs(left)).toEqual(pairs(m).filter((_, k) => !gone.includes(m.bonds[k].a1) && !gone.includes(m.bonds[k].a2)));
    expect(left.biopolymer!.residues).toHaveLength(m.biopolymer!.residues.length - 1);
    expect(left.biopolymer!.structure).toHaveLength(m.biopolymer!.residues.length - 1);
  });

  it("keeps all it says of the atoms and the residues left, by the places they have now", () => {
    const m0 = mixedEntry();
    const [his, zinc, stiA, stiH] = [of(m0, "HIS 57"), of(m0, "ZN"), of(m0, "STI 201 A"), of(m0, "STI 201 H")];
    const r = (atoms: number[]) => m0.biopolymer!.residueOf[atoms[0]];
    const m = mixedEntry({
      bondOrders: "unknown",
      unknownOrders: stiH,
      ligandOrders: { [r(stiA)]: "assigned" },
      chainOrders: "dictionary",
      measures: [{ id: 1, atoms: [zinc[0], stiA[0]] }, { id: 2, atoms: [his[0], zinc[0]] }],
      locants: [[stiA[1], "2" as never], [his[0], "1" as never]],
      hydrogensAdded: [{ atoms: [his[2]] }, { atoms: [stiA[1], stiH[1]] }] as never,
      chainsDrawn: { primary: { chains: [{ chain: "H", ribbon: false, colour: "#0072b2" }], residues: { shown: [r(his), 2] } } },
    });
    const left = withoutParts(m, { atoms: his }, ribbons)!;
    const at = (i: number) => i - 3;
    expect(left.unknownOrders).toEqual(stiH.map(at));
    expect(left.bondOrders).toBe("unknown");
    expect(left.chainOrders).toBe("dictionary");
    expect(left.ligandOrders).toEqual({ [r(stiA) - 1]: "assigned" });
    expect(left.measures).toEqual([{ id: 1, atoms: [at(zinc[0]), at(stiA[0])] }]);
    expect(left.locants).toEqual([[at(stiA[1]), "2"]]);
    expect(left.hydrogensAdded).toEqual([{ atoms: [at(stiA[1]), at(stiH[1])] }]);
    expect(left.chainsDrawn?.primary?.chains).toEqual([{ chain: "H", ribbon: false, colour: "#0072b2" }]);
    expect(left.chainsDrawn?.primary?.residues?.shown).toEqual([1]);
    // (the ligand whose orders are not known deleted: those of the one left are what is said)
    const known = withoutParts(m, { atoms: stiH }, ribbons)!;
    expect(known.bondOrders).toBe("assigned");
    expect(known.unknownOrders).toBeUndefined();
  });

  it("is drawn as it was: the residues about a ligand deleted stay in sight", () => {
    const m = mixedEntry();
    const [sti, water] = [of(m, "STI 201 A"), of(m, "water")];
    const was = drawnAtoms(m);
    expect(was).toContain("GLY 58 (A) CB");
    const left = withoutParts(m, { atoms: sti }, ribbons)!;
    expect(drawnAtoms(left)).toEqual(was.filter((name) => !name.startsWith("STI 201 (A)")));
    expect(withoutParts(m, { atoms: water }, ribbons)!.chainsDrawn).toBeUndefined();
  });

  it("without a bond has its atoms all the same, and with no atom left there is none", () => {
    const m = mixedEntry();
    const left = withoutParts(m, { atoms: [], bonds: [0] }, ribbons)!;
    expect(left.atoms).toEqual(m.atoms);
    expect(left.bonds).toEqual(m.bonds.slice(1));
    expect(left.at).toEqual(m.at);
    expect(withoutParts(m, { atoms: m.atoms.map((_, i) => i) }, ribbons)).toBeNull();
  });

  it("of several models, is a copy of the one shown", () => {
    const m = mixedEntry({}, 2);
    expect(m.frames).toHaveLength(1);
    const left = withoutParts(m, { atoms: of(m, "HIS 57") }, ribbons, undefined, 1)!;
    expect(left.frames).toBeUndefined();
    expect(left.edited).toBeDefined();
    expect(left.atoms.every((a) => a.z === 0.5)).toBe(true);
    expect(m.atoms).toHaveLength(36);
  });
});

describe("some of a PDB entry's atoms copied", () => {
  it("are a ligand by itself: named by its residue, no chain of it left, its bond orders its own", () => {
    const m0 = mixedEntry();
    const sti = of(m0, "STI 201 H");
    const r = m0.biopolymer!.residueOf[sti[0]];
    const m = mixedEntry({ bondOrders: "unknown", unknownOrders: of(m0, "STI 201 A"), ligandOrders: { [r]: "assigned" }, superposed: { n: 1 } as never });
    const part = partCopied(m, sti, ribbons, TURN)!;
    expect(part.atoms).toEqual(sti.map((i) => m.atoms[i]));
    expect(part.bonds).toHaveLength(1);
    expect(part.title).toBe("STI 201 (H)");
    expect(part.name).toBe(m.name);
    expect(part.biopolymer).toBeUndefined();
    expect(part.bondOrders).toBe("assigned");
    expect(part.unknownOrders).toBeUndefined();
    expect(part.superposed).toBeUndefined();
    expect(part.turn).toEqual(TURN);
    expect("id" in part).toBe(false);
    expect(partCopied(m, of(m0, "STI 201 A"), ribbons)!.bondOrders).toBe("unknown");
    // (an ion alone has no order to know)
    expect(partCopied(m, of(m0, "ZN"), ribbons)!.bondOrders).toBeUndefined();
  });

  it("are a chain with what is its own: its ribbon, and the residues about its ligand drawn as they are", () => {
    const m = mixedEntry();
    const part = partCopied(m, of(m, "chain A"), ribbons)!;
    expect(part.atoms).toHaveLength(20);
    expect(part.title).toBe("Chain A");
    expect(chainRuns(part.biopolymer!, part.atoms).map((run) => run.residues.length)).toEqual([5]);
    expect(drawnAtoms(part)).toEqual(drawnAtoms(m).filter((name) => name.includes("(A)")));
    // (the polymer alone, its ligand and its ion not taken along: the same residues of it still drawn)
    const polymer = partCopied(m, m.atoms.flatMap((_, i) => (i < 15 ? [i] : [])), ribbons)!;
    expect(polymer.title).toBeUndefined();
    expect(drawnAtoms(polymer)).toEqual(drawnAtoms(m).filter((name) => /^(HIS|GLY|SER|TYR|ASP)/.test(name)));
  });

  it("are a chain that knows still which of its waters the entry's own links name; and so does what is left without a residue", () => {
    const { biopolymer: bp, ...rest } = mixedEntry();
    const m: Molecule3D = { ...rest, biopolymer: { ...bp!, residues: bp!.residues.map((r) => (r.name === "HOH" && r.seq === 57 ? { ...r, linked: true } : r)) } };
    for (const some of [partCopied(m, of(m, "chain A"), ribbons)!, withoutParts(m, { atoms: of(m, "HIS 57") }, ribbons)!]) {
      expect(some.biopolymer!.linksRead).toBe(true);
      expect(some.biopolymer!.residues.filter((r) => r.linked).map((r) => `${r.name} ${r.seq}`)).toEqual(["HOH 57"]);
    }
  });

  it("are a side chain, no chain by itself: its bond orders not known, and once the chains are given their hydrogens, the ones given with them", async () => {
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(d, { ...inventedChain([{ name: "GLY" }, { name: "LYS" }, { name: "ALA", end: true }]), at: { x: 0, y: 0 } } as Omit<Molecule3D, "id">));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    // (a lysine's, from CB on)
    const copied = () => {
      const m = store.getState().molecules3d[0];
      const { names, residueOf } = m.biopolymer!;
      return partCopied(m, m.atoms.flatMap((_, i) => (residueOf[i] === 1 && !["N", "CA", "C", "O", "H", "HA"].includes(names[i]) ? [i] : [])), ribbons)!;
    };
    expect([copied().atoms.length, copied().bondOrders]).toEqual([5, "unknown"]);
    const p = chainsAsked(store.getState().molecules3d[0])!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    // (CB, CG, CD and CE with two each, NZ with three)
    expect([copied().atoms.length, copied().bondOrders]).toEqual([16, "assigned"]);
  });

  it("of an entry that is a superposition's or a stack's, none that is not an entry's", () => {
    const m = mixedEntry();
    expect(partCopied(m, [], ribbons)).toBeNull();
    expect(partCopied({ ...m, biopolymer: undefined }, [0], ribbons)).toBeNull();
  });
});

describe("a part of a PDB entry written as a PDB file", () => {
  /** The entry, of one model or two, each atom with an occupancy and a temperature factor of its own in either. */
  const entry = (models = 1): Molecule3D => {
    const { biopolymer: bp, ...m } = mixedEntry({}, models);
    const said = (from: number, whole: number) => ({ occupancies: m.atoms.map((_, i) => (i % 3 ? whole : 0.5)), tempFactors: m.atoms.map((_, i) => from + i) });
    return { ...m, biopolymer: { ...bp!, ...said(10, 1), ...(models > 1 ? { models: [said(60, 0.75)] } : {}) } };
  };
  const again = (m: Omit<Molecule3D, "id">) => readStructures("pdb", "part.pdb", pdbFileText([m], { frames: "all" })).molecules3d![0];
  /** Each atom as its file says it: its name, residue and chain, its element, place, occupancy and factor. */
  const saidIn = (x: Pick<Molecule3D, "atoms" | "biopolymer" | "fileResidues">) => {
    const bp = x.biopolymer ?? x.fileResidues!;
    return x.atoms.map((a, i) => [atomSaid(bp, i), a.el, a.x, a.y, a.z, bp.occupancies?.[i] ?? 1, bp.tempFactors![i]]);
  };
  const joined = (x: Pick<Molecule3D, "bonds" | "biopolymer" | "fileResidues">) => x.bonds.map((b) => [b.a1, b.a2].map((i) => atomSaid(x.biopolymer ?? x.fileResidues!, i)).sort().join(" - ")).sort();

  it("reads back with its atoms' names, residues and chain, and what the file says of each: a chain, a ligand and a residue copied", () => {
    const m = entry();
    const all = saidIn(m);
    for (const [text, residues] of [["chain A", 9], ["STI 201 H", 1], ["HIS 57", 1]] as const) {
      const atoms = of(m, text);
      const part = partCopied(m, atoms, ribbons)!;
      const back = again(part);
      expect((back.biopolymer ?? back.fileResidues)!.residues).toHaveLength(residues);
      expect(saidIn(back)).toEqual(atoms.map((i) => all[i]));
      expect(joined(back)).toEqual(joined(part));
    }
    // (by a ligand no chain is drawn: its residue is kept for the file alone)
    const ligand = partCopied(m, of(m, "STI 201 H"), ribbons)!;
    expect([ligand.biopolymer, ligand.fileResidues!.residues.map((r) => `${r.name} ${r.seq} ${r.chain}`)]).toEqual([undefined, ["STI 201 H"]]);
  });

  it("is of the frame shown, with what its model says of the atoms", () => {
    const m = entry(2);
    const second = m.biopolymer!.models![0];
    for (const text of ["chain A", "STI 201 H"]) {
      const atoms = of(m, text);
      const back = saidIn(again(partCopied(m, atoms, ribbons, undefined, 1)!));
      expect(back.map((a) => a.slice(5))).toEqual(atoms.map((i) => [second.occupancies![i], second.tempFactors![i]]));
      expect(back.map((a) => a[4])).toEqual(atoms.map((i) => m.frames![0][3 * i + 2]));
    }
  });

  it("reads back without what was deleted, the others as they were; and so where atoms go from a ligand's file, which has no chain", () => {
    const m = entry();
    const gone = [...of(m, "HIS 57"), ...of(m, "STI 201 H")];
    const left = withoutParts(m, { atoms: gone }, ribbons)!;
    expect(saidIn(again(left))).toEqual(saidIn(m).filter((_, i) => !gone.includes(i)));
    const alone = { ...partCopied(m, of(m, "STI 201 H"), ribbons)!, id: 1 } as Molecule3D;
    expect(alone.atoms).toHaveLength(2);
    const one = withoutParts(alone, { atoms: [0] }, ribbons)!;
    expect(saidIn(again(one))).toEqual(saidIn(alone).slice(1));
  });
});

const placed = (m: Omit<Molecule3D, "id" | "at">): Molecule3D => ({ ...m, id: 1, at: { x: 0, y: 0 } });
/** The entry given its chains' hydrogens as its card stands at first. */
const withHydrogens = async (m: Omit<Molecule3D, "id">): Promise<Molecule3D> => {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, m));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const p = chainsAsked(store.getState().molecules3d[0])!;
  await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
  return store.getState().molecules3d[0];
};
/** The atoms an atom - the first so said - is bonded to, by what each is, and by what order. */
const bondedTo = (m: Omit<Molecule3D, "id">, said: string) => {
  const names = m.atoms.map((_, i) => atomSaid(m.biopolymer!, i));
  const i = names.indexOf(said);
  return m.bonds.flatMap((b) => (b.a1 === i ? [`${names[b.a2]} ${b.order}`] : b.a2 === i ? [`${names[b.a1]} ${b.order}`] : [])).sort();
};

describe("the bond orders of a residue left with no other beside it", () => {
  // (a methionine between two glycines, and a ligand - a C=O - whose bond orders were estimated; the chain's were not given)
  const { heavy } = wholeChain([{ name: "GLY" }, { name: "MET" }, { name: "GLY", end: true }]);
  const atom = (name: string, el: string, x: number, y: number, z = 0): ListedAtom => ({ record: "HETATM", name, res: "LIG", seq: 201, el, at: { x, y, z } });
  const given = (listed: ListedAtom[], more: Partial<Molecule3D> = {}): Molecule3D => {
    const m = placed(listedEntry(listed));
    const ligand = of(m, "LIG");
    const double = (b: { a1: number; a2: number }) => ligand.includes(b.a1) && ligand.includes(b.a2);
    return { ...m, bonds: m.bonds.map((b) => (double(b) ? { ...b, order: 2 } : b)), bondOrders: "estimated", ligandOrders: { [m.biopolymer!.residueOf[ligand[0]]]: "estimated" }, ...more };
  };
  const m = given([...heavy, atom("C1", "C", 6, 30), atom("O1", "O", 7.2, 30)]);
  const groupOf = (x: Omit<Molecule3D, "id">, name: string) => ligandGroups(x).find((g) => g.some((i) => atomSaid(x.biopolymer!, i).startsWith(name)))!;

  it("are not known, copied or with its neighbours deleted: it is offered no hydrogens by them, and the ligand beside it keeps its own", async () => {
    expect(stillUnknown(m)).toEqual([]);
    const both = [...of(m, "MET 2"), ...of(m, "LIG")];
    for (const part of [partCopied(m, both, ribbons)!, withoutParts(m, { atoms: [...of(m, "GLY 1"), ...of(m, "GLY 3")] }, ribbons)!]) {
      const x = { ...part, id: 1 } as Molecule3D;
      expect(x.atoms).toHaveLength(10);
      const [met, ligand] = [groupOf(x, "MET"), groupOf(x, "LIG")];
      expect([x.bondOrders, x.unknownOrders]).toEqual(["unknown", met]);
      expect(met).toHaveLength(8);
      expect([canAddHydrogens(x, met), canGiveOrders(x, met)]).toEqual([false, true]);
      expect([canAddHydrogens(x, ligand), canGiveOrders(x, ligand), bondedTo(x, "LIG 201 (A) C1")]).toEqual([true, false, ["LIG 201 (A) O1 2"]]);
      expect(Object.values(x.ligandOrders!)).toEqual(["estimated"]);
      // (given as its chain's: its carbonyl is one, with no hydrogen on either atom)
      const whole = await withHydrogens(x);
      expect(bondedTo(whole, "MET 2 (A) C")).toEqual(["MET 2 (A) CA 1", "MET 2 (A) O 2"]);
      expect(bondedTo(whole, "MET 2 (A) O")).toEqual(["MET 2 (A) C 2"]);
      expect(stillUnknown(whole)).toEqual([]);
    }
  });

  it("are known where its chain's are, from the dictionary or as chosen; and with another beside it, nothing is said of them", () => {
    for (const [chainOrders, from] of [["dictionary", "dictionary"], ["chosen", "assigned"]] as const) {
      const part = partCopied({ ...m, chainOrders }, of(m, "MET 2"), ribbons)!;
      expect([part.bondOrders, part.unknownOrders, part.chainOrders]).toEqual([from, undefined, chainOrders]);
      expect(partCopied({ ...m, bondOrders: "unknown", ligandOrders: undefined, chainOrders }, of(m, "MET 2"), ribbons)!.bondOrders).toBe(from);
    }
    const two = partCopied(m, [...of(m, "MET 2"), ...of(m, "GLY 3"), ...of(m, "LIG")], ribbons)!;
    expect([two.bondOrders, two.unknownOrders]).toEqual(["estimated", undefined]);
  });

  it("are not known of what it is bonded to either, whichever the file lists first", () => {
    // (the ligand's carbon 1.8 angstroms from the methionine's last)
    const [sd, ce] = ["SD", "CE"].map((n) => heavy.find((a) => a.name === n)!.at);
    const away = (p: "x" | "y" | "z", d: number) => ce[p] + ((ce[p] - sd[p]) / Math.hypot(ce.x - sd.x, ce.y - sd.y, ce.z - sd.z)) * d;
    const on = [atom("C1", "C", away("x", 1.5), away("y", 1.5), away("z", 1.5)), atom("O1", "O", away("x", 2.7), away("y", 2.7), away("z", 2.7))];
    for (const listed of [[...heavy, ...on], [...on, ...heavy]]) {
      const bonded = given(listed);
      const x = { ...partCopied(bonded, [...of(bonded, "MET 2"), ...of(bonded, "LIG")], ribbons)!, id: 1 } as Molecule3D;
      const groups = ligandGroups(x);
      expect(groups.map((g) => g.length)).toEqual([10]);
      expect([x.unknownOrders, canAddHydrogens(x, groups[0])]).toEqual([groups[0], false]);
    }
  });
});

describe("a residue whose hydrogens the file lists after all its other atoms", () => {
  const chain = wholeChain([{ name: "GLY" }, { name: "HIS" }, { name: "SER" }, { name: "GLY", end: true }]);
  const last = placed(listedEntry([...chain.heavy, ...chain.hydrogens]));
  const his = (x: Molecule3D) => of(x, "HIS 2").map((i) => atomSaid(x.biopolymer!, i)).sort();

  it("is one residue: found once, and picked, copied and deleted with them, as where they are listed in it", () => {
    const usual = placed(listedEntry(byResidue(chain)));
    expect(partsNamed(last.biopolymer!, last.atoms, "HIS 2").map((p) => p.name)).toEqual(["HIS 2 (A)"]);
    expect(last.biopolymer!.residues).toEqual(usual.biopolymer!.residues);
    expect([his(last).length, his(last)]).toEqual([17, his(usual)]);
    const part = partCopied(last, of(last, "HIS 2"), ribbons)!;
    expect([part.title, part.atoms.filter((a) => a.el === "H").length]).toEqual(["HIS 2 (A)", 7]);
    const left = withoutParts(last, { atoms: of(last, "HIS 2") }, ribbons)!;
    expect(left.atoms).toHaveLength(last.atoms.length - 17);
    // (no hydrogen left behind with no atom)
    const bonded = new Set(left.bonds.flatMap((b) => [b.a1, b.a2]));
    expect(left.atoms.flatMap((a, i) => (a.el === "H" && !bonded.has(i) ? [atomSaid(left.biopolymer!, i)] : []))).toEqual([]);
  });
});

describe("a chain cut, its end deleted or a part of it copied", () => {
  const chain = (residues: InventedResidue[], extra?: Parameters<typeof inventedChain>[1]) => placed(inventedChain(residues, extra));
  const said = (x: Omit<Molecule3D, "id">) => Object.fromEntries(saidOfChains(chainsAsked({ ...x, id: 1 } as Molecule3D)!).map((s) => [s.said, s.residues.map((r) => r.name)]));
  const starts = (x: Omit<Molecule3D, "id">) => chainsAsked({ ...x, id: 1 } as Molecule3D)!.survey.sites.filter((s) => s.kind === "start").map((s) => x.biopolymer!.residues[s.residue].seq);
  const OPEN = "Beside a gap in the chain, or its end not in the entry";
  const START = "Not known whether this is the chain's start";

  it("does not begin with the residue left first: no hydrogens and no charge made up on its nitrogen, and the card says so", async () => {
    const m = chain([{ name: "GLY" }, { name: "LYS" }, { name: "SER" }, { name: "ALA" }, { name: "GLY", end: true }]);
    expect([starts(m), said(m)[START], said(m)[OPEN]]).toEqual([[1], ["GLY 1 (A)"], undefined]);
    const left = withoutParts(m, { atoms: [...of(m, "GLY 1"), ...of(m, "LYS 2")] }, ribbons)!;
    const part = partCopied(m, [...of(m, "SER 3"), ...of(m, "ALA 4"), ...of(m, "GLY 5")], ribbons)!;
    for (const x of [left, part as Omit<Molecule3D, "id">]) {
      expect([starts(x), said(x)[START], said(x)[OPEN]]).toEqual([[], undefined, ["SER 3 (A)"]]);
      const whole = await withHydrogens(x);
      expect(bondedTo(whole, "SER 3 (A) N")).toEqual(["SER 3 (A) CA 1"]);
      expect(whole.atoms[whole.biopolymer!.names.indexOf("N")].charge ?? 0).toBe(0);
    }
    // (its other end deleted: it begins where it did)
    const head = withoutParts(m, { atoms: [...of(m, "ALA 4"), ...of(m, "GLY 5")] }, ribbons)!;
    expect(head.biopolymer!.residues.map((r) => r.unseen)).toEqual([undefined, undefined, "after"]);
    expect([starts(head), said(head)[START], said(head)[OPEN]]).toEqual([[1], ["GLY 1 (A)"], ["SER 3 (A)"]]);
  });

  it("nor where a gap stood before that residue, or a cap", () => {
    const gap = chain([{ name: "GLY" }, { name: "ALA" }, { name: "SER", seq: 7, gap: true }, { name: "GLY", seq: 8, end: true }]);
    expect(starts(withoutParts(gap, { atoms: [...of(gap, "GLY 1"), ...of(gap, "ALA 2")] }, ribbons)!)).toEqual([]);
    // (nor does it end with the one before the gap)
    expect(withoutParts(gap, { atoms: [...of(gap, "SER 7"), ...of(gap, "GLY 8")] }, ribbons)!.biopolymer!.residues.map((r) => r.unseen)).toEqual([undefined, "after"]);
    const capped = chain([{ name: "ACE" }, { name: "ALA" }, { name: "SER" }, { name: "GLY", end: true }]);
    expect(starts(capped)).toEqual([]);
    expect(starts(withoutParts(capped, { atoms: of(capped, "ACE 1") }, ribbons)!)).toEqual([]);
  });

  it("nor at either end of what was a ring", () => {
    const ring = chain([{ name: "GLY" }, { name: "ALA" }, { name: "SER" }, { name: "GLY" }, { name: "ALA" }, { name: "GLY" }], { links: [[0, "N", 5, "C"]] });
    expect(starts(ring)).toEqual([]);
    const cut = withoutParts(ring, { atoms: of(ring, "GLY 6") }, ribbons)!;
    expect(cut.biopolymer!.residues.map((r) => r.unseen)).toEqual(["before", undefined, undefined, undefined, "after"]);
    expect([starts(cut), said(cut)[OPEN]]).toEqual([[], ["GLY 1 (A)", "ALA 5 (A)"]]);
  });
});
