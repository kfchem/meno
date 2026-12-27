import { describe, expect, it, vi } from "vitest";
import { drawingFrom3d } from "../../../../lib/chem/drawingFrom3d";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import type { ChemClient } from "../../../../lib/roles/client";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { canAddHydrogens, stillUnknown } from "../utils/completeness";
import { readCarried3D } from "../utils/copyPaste";
import type { Component } from "../../../../lib/chem/ccd";
import { protonated } from "../../../../lib/chem/protonation";
import { byLengths } from "../../../../testing/byLengths";
import { addHydrogensAsChosen, protonatedSpecies, protonationOf } from "./protonate";
import { canAskDictionary, canGiveOrders, estimateOrders, hydrogensWaitForOrders, ordersFromDictionary, ordersFromSmiles, ordersRefused, perceiveOrders } from "./bondOrders";
import { guessedSaid } from "./ordersSaid";
import { offeredWords, takeOffered } from "./ordersOffered";

/** The worker, as these tests have it answer: each request's answer by its name. */
const answers: Record<string, (args: Record<string, unknown>) => unknown> = {};
const asked: string[] = [];
const fake = {
  request: async (op: string, args: Record<string, unknown>) => {
    asked.push(op);
    return answers[op](args);
  },
} as unknown as ChemClient;
vi.mock("../../../../lib/roles/worker", () => ({ chemWorker: async () => fake, chemAtHand: async () => true }));
/** The dictionary, as these tests have it answer: the components found, or null - the chemist said no. */
let looked: { components: Map<string, Component>; absent: string[] } | null = null;
vi.mock("../../../../lib/net/components", () => ({ componentsNamed: async () => looked }));

/** Acetic acid with its hydrogens, every bond single, as an XYZ file gives it. */
const acetic: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 1.5, y: 0, z: 0 },
    { el: "O", x: 2.2, y: 1.1, z: 0 },
    { el: "O", x: 2.2, y: -1.1, z: 0 },
    { el: "H", x: -0.4, y: 1, z: 0 },
    { el: "H", x: -0.4, y: -0.5, z: 0.9 },
    { el: "H", x: -0.4, y: -0.5, z: -0.9 },
    { el: "H", x: 3.1, y: -1, z: 0 },
  ],
  bonds: [
    [0, 1], [1, 2], [1, 3], [0, 4], [0, 5], [0, 6], [3, 7],
  ].map(([a1, a2]) => ({ a1, a2, order: 1 })),
  at: { x: 0, y: 0 },
  bondOrders: "unknown",
};

/** Two alanines' alpha carbons, and a ligand of two atoms bound to them, with no hydrogens, as an X-ray entry gives it. */
const entry: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 3.8, y: 0, z: 0 },
    { el: "C", x: 0, y: 9, z: 0 },
    { el: "O", x: 1.2, y: 9, z: 0 },
  ],
  bonds: [{ a1: 2, a2: 3, order: 1 }],
  at: { x: 0, y: 0 },
  bondOrders: "unknown",
  biopolymer: {
    names: ["CA", "CA", "C1", "O1"],
    residueOf: [0, 1, 2, 2],
    residues: [
      { name: "ALA", chain: "A", seq: 1, iCode: "", standard: true },
      { name: "ALA", chain: "A", seq: 2, iCode: "", standard: true },
      { name: "LIG", chain: "A", seq: 101, iCode: "", standard: false },
    ],
    structure: [null, null, null],
  },
};

function editor(m: Omit<Molecule3D, "id">) {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, m));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, molecule: () => store.getState().molecules3d[0] };
}

/** Atoms in a plane, each `[element, the atom it is on, their distance, the way there in degrees]`, bonded so, every bond single; a file of coordinates' molecule. */
const flat = (atoms: [el: string, on: number, length: number, way: number][], more: Partial<Molecule3D> = {}): Omit<Molecule3D, "id"> => {
  const at: { x: number; y: number }[] = [];
  for (const [, on, length, way] of atoms) at.push(at.length ? { x: at[on].x + length * Math.cos((way * Math.PI) / 180), y: at[on].y + length * Math.sin((way * Math.PI) / 180) } : { x: 0, y: 0 });
  return { atoms: atoms.map(([el], i) => ({ el, ...at[i], z: 0 })), bonds: atoms.slice(1).map(([, on], i) => ({ a1: on, a2: i + 1, order: 1 })), at: { x: 0, y: 0 }, bondOrders: "unknown", ...more };
};
/** A metal between two rings of `n` atoms, bonded to each, a hydrogen on each. */
const onMetal = (el: string, n: number, side: number): Omit<Molecule3D, "id"> => {
  const far = side / (2 * Math.sin(Math.PI / n));
  const ring = (r: number, z: number) => Array.from({ length: n }, (_, k) => ({ x: r * Math.cos((2 * Math.PI * k) / n), y: r * Math.sin((2 * Math.PI * k) / n), z }));
  const each = (of: (k: number) => [number, number]) => Array.from({ length: n }, (_, k) => of(k)).map(([a1, a2]) => ({ a1, a2, order: 1 }));
  return {
    atoms: [{ el, x: 0, y: 0, z: 0 }, ...[1.66, -1.66].flatMap((z) => [...ring(far, z).map((p) => ({ el: "C", ...p })), ...ring(far + 1.08, z).map((p) => ({ el: "H", ...p }))])],
    bonds: [1, 1 + 2 * n].flatMap((c) => [...each((k) => [0, c + k]), ...each((k) => [c + k, c + ((k + 1) % n)]), ...each((k) => [c + k, c + n + k])]),
    at: { x: 0, y: 0 },
    bondOrders: "unknown",
  };
};

describe("a molecule in 3D's bond orders, read by Meno where no plugin is at hand", () => {
  const learnt = async (m: Omit<Molecule3D, "id">) => {
    const { doc, store, molecule } = editor(m);
    const before = molecule();
    asked.length = 0;
    await perceiveOrders(store, molecule(), null);
    expect(asked).toEqual([]);
    expect(doc.history().undoLabel).toBe("add");
    const now = molecule();
    return { same: now === before, by: now.bondOrders, orders: now.bonds.map((b) => b.order), charges: now.atoms.map((a) => a.charge ?? 0), molecule: now };
  };
  const formate = (co: number) => flat([["C", 0, 0, 0], ["O", 0, co, 60], ["O", 0, co, 300], ["H", 0, 1.1, 180]]);
  const nitroethene = flat([["N", 0, 0, 0], ["O", 0, 1.23, 60], ["O", 0, 1.23, 300], ["C", 0, 1.46, 180], ["H", 3, 1.08, 240], ["C", 3, 1.32, 120], ["H", 5, 1.08, 180], ["H", 5, 1.08, 60]]);
  const sum = (xs: number[]) => xs.reduce((p, q) => p + q, 0);

  it("are learnt of it with their charges, with no undo step of their own, and nothing asked", async () => {
    expect(await learnt(acetic)).toMatchObject({ same: false, by: "perceived", orders: [1, 2, 1, 1, 1, 1, 1], charges: [0, 0, 0, 0, 0, 0, 0, 0] });
    const { by, orders, charges, molecule } = await learnt(nitroethene);
    expect([by, sum(orders), [...charges].sort(), offeredWords(molecule)]).toEqual(["perceived", 9, [-1, 0, 0, 0, 0, 0, 0, 1], []]);
  });

  it("with a charge its file does not give, are not learnt: its mark says the charge, and its press takes them, as one undo step", async () => {
    const { doc, store, molecule } = editor(formate(1.25));
    const before = molecule();
    await perceiveOrders(store, before, null);
    expect(molecule()).toBe(before);
    expect(offeredWords(molecule())).toEqual(["Read with charge -1: the file gives none. With none, this is a radical.", "Click to set its bond orders with this charge."]);
    takeOffered(store, molecule().id);
    expect([molecule().bondOrders, sum(molecule().bonds.map((b) => b.order)), sum(molecule().atoms.map((a) => a.charge ?? 0))]).toEqual(["perceived", 4, -1]);
    expect([doc.history().undoLabel, offeredWords(molecule())]).toEqual(["set bond orders", []]);
    doc.undo();
    expect([molecule().bondOrders, molecule().atoms.some((a) => a.charge)]).toEqual(["unknown", false]);
    // (as it stands again: read again, and said again)
    await perceiveOrders(store, molecule(), null);
    expect(offeredWords(molecule()).length).toBe(2);
    // (a hydrogen put on it: no longer said, and nothing taken)
    store.getState().changeMolecule3d("add atom", molecule().id, (m) => ({ ...m, atoms: [...m.atoms, { el: "H", x: 1.5, y: 1.1, z: 0 }], bonds: [...m.bonds, { a1: 1, a2: 4, order: 1 }] }));
    const edited = molecule();
    takeOffered(store, edited.id);
    expect([offeredWords(edited), molecule() === edited]).toEqual([[], true]);
  });

  it("of frames that have not all the same bonds, are not sought: of a reaction's path no one set is all of its frames'", async () => {
    // (formaldehyde: its C=O stretched a little; and a hydrogen gone from it to nowhere)
    const at = (co: number, ch: number) => flat([["C", 0, 0, 0], ["O", 0, co, 0], ["H", 0, 1.1, 120], ["H", 0, ch, 240]]);
    const frames = (co: number, ch: number): Omit<Molecule3D, "id"> => ({ ...at(1.21, 1.1), bondsFrom: "distance", frames: [at(co, ch).atoms.flatMap((a) => [a.x, a.y, a.z])] });
    expect(await learnt(frames(1.24, 1.12))).toMatchObject({ by: "perceived", orders: [2, 1, 1] });
    expect(await learnt(frames(1.24, 2.4))).toMatchObject({ same: true, by: "unknown" });
    // (nor asked of a plugin)
    const { store, molecule } = editor(frames(1.24, 2.4));
    asked.length = 0;
    await perceiveOrders(store, molecule(), fake);
    expect([asked, molecule().bondOrders]).toEqual([[], "unknown"]);
  });

  it("stay unknown, the molecule as it was, where its places do not settle them", async () => {
    // (HO-C-C-OH with its polar hydrogens alone, its middle bond between a single and a double one)
    const between = flat([["O", 0, 0, 0], ["C", 0, 1.43, 60], ["C", 1, 1.45, 0], ["O", 2, 1.43, 60], ["H", 0, 0.97, 180], ["H", 3, 0.97, 0]]);
    expect(await learnt(between)).toMatchObject({ same: true, by: "unknown" });
    // (a carbon and an oxygen with no hydrogens: a skeleton)
    expect(await learnt(flat([["C", 0, 0, 0], ["O", 0, 1.42, 0]]))).toMatchObject({ same: true, by: "unknown" });
  });

  it("with its polar hydrogens alone, are learnt only where no compound beside the one read is near, though its formula is drawn of it", async () => {
    const doubt = (m: Omit<Molecule3D, "id">) => drawingFrom3d(m.atoms, m.bonds, m.atoms.flatMap((a) => [a.x, a.y, a.z])).doubtful.length;
    /** Glycol; and glycolaldehyde, its C=O `co` long, on a titanium or not. */
    const glycol = (cc: number) => flat([["O", 0, 0, 0], ["C", 0, 1.43, 71], ["C", 1, cc, 0], ["O", 2, 1.43, 71], ["H", 0, 0.97, 180], ["H", 3, 0.97, 0]]);
    const aldehyde = (co: number, on: [string, number, number, number][] = []) => flat([["O", 0, 0, 0], ["C", 0, 1.43, 71], ["C", 1, 1.52, 0], ["O", 2, co, 60], ["H", 0, 0.97, 180], ...on]);
    expect(await learnt(glycol(1.52))).toMatchObject({ by: "perceived", orders: [1, 1, 1, 1, 1] });
    // (its C-C short, an enediol not far: drawn as glycol with no word, and not taken for its own)
    expect(doubt(glycol(1.45))).toBe(0);
    expect(await learnt(glycol(1.45))).toMatchObject({ same: true, by: "unknown" });
    expect(await learnt(aldehyde(1.21))).toMatchObject({ by: "perceived", orders: [1, 1, 2, 1], charges: [0, 0, 0, 0, 0] });
    // (its C=O as long as a single bond: no alcohol's oxygen without its hydrogen, but on a metal)
    expect(doubt(aldehyde(1.42))).toBe(2);
    expect(await learnt(aldehyde(1.42))).toMatchObject({ same: true, by: "unknown" });
    expect(doubt(aldehyde(1.42, [["Ti", 3, 1.8, 0]]))).toBe(0);
    // (an acid's is on a carbon with a double bond: glycolate)
    const glycolate = await learnt(aldehyde(1.25, [["O", 2, 1.25, 300]]));
    expect([glycolate.same, offeredWords(glycolate.molecule)[0]]).toEqual([true, "Read with charge -1: the file gives none. With none, this is a radical."]);
  });

  it("are held to the charge and the spin its calculation was run at", async () => {
    const run = (charge: number, multiplicity: number) => learnt({ ...formate(1.25), calc: { readers: ["meno"], charge, multiplicity } });
    expect((await run(-1, 1)).by).toBe("perceived");
    expect(await run(0, 2)).toMatchObject({ same: true, by: "unknown" });
    expect(await run(-1, 3)).toMatchObject({ same: true, by: "unknown" });
  });

  it("beside a metal whose charge the file should give and does not, stay unknown, with nothing to take", async () => {
    const with_ = (el: string, calc?: Molecule3D["calc"]) => {
      const m = formate(1.25);
      return learnt({ ...m, atoms: [...m.atoms, { el, x: 6, y: 0, z: 0 }], ...(calc ? { calc } : {}) });
    };
    const salt = await with_("Na");
    expect([salt.same, salt.by, offeredWords(salt.molecule)]).toEqual([true, "unknown", []]);
    // (a calculation's, which says the charge of the whole: the metal's is the rest)
    expect(await with_("Na", { readers: ["meno"], charge: 0 })).toMatchObject({ by: "perceived", charges: expect.arrayContaining([-1, 1]) });
  });

  it("of a ring on a metal: a benzene's, its bonds to the metal a pair lent from the ring; a cyclopentadienyl's stay unknown, as a file has no word for them", async () => {
    const { by, molecule } = await learnt(onMetal("Cr", 6, 1.41));
    expect(by).toBe("perceived");
    expect(molecule.bonds.slice(0, 6)).toEqual([1, 2, 3, 4, 5, 6].map((a1) => ({ a1, a2: 0, order: 9 })));
    expect(molecule.bonds.slice(6, 12).map((b) => b.order).sort()).toEqual([1, 1, 1, 2, 2, 2]);
    expect(await learnt(onMetal("Fe", 5, 1.42))).toMatchObject({ same: true, by: "unknown" });
  });

  it("of a PDB entry: each ligand's alone, one bonded to a chain left unknown", async () => {
    // (two formaldehydes with their hydrogens; the second's carbon bonded to the chain)
    const one = flat([["C", 0, 0, 0], ["O", 0, 1.21, 0], ["H", 0, 1.1, 120], ["H", 0, 1.1, 240]]);
    const ligands = (bonded: boolean): Omit<Molecule3D, "id"> => ({
      ...entry,
      atoms: [...entry.atoms.slice(0, 2), ...one.atoms.map((a) => ({ ...a, y: a.y + 9 })), ...one.atoms.map((a) => ({ ...a, y: a.y + 18 }))],
      bonds: [...[2, 6].flatMap((k) => one.bonds.map((b) => ({ ...b, a1: b.a1 + k, a2: b.a2 + k }))), ...(bonded ? [{ a1: 1, a2: 6, order: 1 }] : [])],
      biopolymer: {
        names: ["CA", "CA", "C1", "O1", "H1", "H2", "C1", "O1", "H1", "H2"],
        residueOf: [0, 1, 2, 2, 2, 2, 3, 3, 3, 3],
        residues: [...entry.biopolymer!.residues, { name: "LIH", chain: "A", seq: 102, iCode: "", standard: false }],
        structure: [null, null, null, null],
      },
    });
    expect(await learnt(ligands(false))).toMatchObject({ by: "perceived", orders: [2, 1, 1, 2, 1, 1] });
    const { by, orders, molecule } = await learnt(ligands(true));
    expect([by, orders, stillUnknown(molecule)]).toEqual(["unknown", [2, 1, 1, 1, 1, 1, 1], [6, 7, 8, 9]]);
  });

  it("of a PDB entry's ligands, those read with a charge said each by its name, a few of them; taken together, the rest left as it is", async () => {
    // (a formaldehyde, and formates beside it)
    const ligands = (formates: number): Omit<Molecule3D, "id"> => {
      const of = [flat([["C", 0, 0, 0], ["O", 0, 1.21, 0], ["H", 0, 1.1, 120], ["H", 0, 1.1, 240]]), ...Array.from({ length: formates }, () => formate(1.25))];
      return {
        ...entry,
        atoms: [...entry.atoms.slice(0, 2), ...of.flatMap((l, k) => l.atoms.map((a) => ({ ...a, y: a.y + 9 * (k + 1) })))],
        bonds: of.flatMap((l, k) => l.bonds.map((b) => ({ ...b, a1: b.a1 + 2 + 4 * k, a2: b.a2 + 2 + 4 * k }))),
        biopolymer: {
          names: ["CA", "CA", ...of.flatMap(() => ["C1", "O1", "X1", "X2"])],
          residueOf: [0, 1, ...of.flatMap((_, k) => [2 + k, 2 + k, 2 + k, 2 + k])],
          residues: [...entry.biopolymer!.residues.slice(0, 2), ...of.map((_, k) => ({ name: k ? "FMT" : "LIG", chain: "A", seq: 101 + k, iCode: "", standard: false }))],
          structure: [null, null, ...of.map(() => null)],
        },
      };
    };
    const { store, molecule } = editor(ligands(2));
    await perceiveOrders(store, molecule(), null);
    expect([molecule().bondOrders, molecule().bonds[0].order, stillUnknown(molecule()).length]).toEqual(["unknown", 2, 8]);
    const radical = "the file gives none. With none, this is a radical.";
    expect(offeredWords(molecule())).toEqual([`FMT 102 (A): Read with charge -1: ${radical}`, `FMT 103 (A): Read with charge -1: ${radical}`, "Click to set their bond orders with these charges."]);
    takeOffered(store, molecule().id);
    expect([molecule().bondOrders, sum(molecule().atoms.map((a) => a.charge ?? 0)), stillUnknown(molecule())]).toEqual(["perceived", -2, []]);
    const many = editor(ligands(5));
    await perceiveOrders(many.store, many.molecule(), null);
    expect(offeredWords(many.molecule()).slice(3)).toEqual(["2 more ligands read with a charge the file does not give.", "Click to set their bond orders with these charges."]);
  });

  it("are not laid on it where it was edited while they were read", async () => {
    const { store, molecule } = editor(acetic);
    const reading = perceiveOrders(store, molecule(), null);
    store.getState().changeMolecule3d("delete", molecule().id, (m) => ({ ...m, atoms: m.atoms.slice(0, 7), bonds: m.bonds.slice(0, 6) }));
    const edited = molecule();
    await reading;
    expect(molecule()).toBe(edited);
  });

  it("leave its formula the one drawn from its places", async () => {
    const drawn = (m: Omit<Molecule3D, "id">) => {
      const r = drawingFrom3d(m.atoms, m.bonds, m.atoms.flatMap((a) => [a.x, a.y, a.z]));
      return { atoms: r.atoms, bonds: r.bonds.map(({ a, b, ...x }) => ({ ...x, of: [a, b].sort((p, q) => p - q) })), unknown: r.ordersUnknown };
    };
    for (const m of [acetic, nitroethene, onMetal("Cr", 6, 1.41)]) expect(drawn((await learnt(m)).molecule)).toEqual(drawn(m));
  });

  it("takes the line from sodium to an acetate's carbon away as the orders are learnt: its two oxygens hold it", async () => {
    const at = [["C", 0, 0, 0], ["C", -1.52, 0, 0], ["H", -1.9, 1.02, 0], ["H", -1.9, -0.51, 0.88], ["H", -1.9, -0.51, -0.88], ["O", 0.62, 1.1, 0], ["O", 0.62, -1.1, 0], ["Na", 2.64, 0, 0]] as [string, number, number, number][];
    const lines = [[0, 1], [1, 2], [1, 3], [1, 4], [0, 5], [0, 6], [0, 7], [5, 7], [6, 7]];
    const { by, molecule } = await learnt({ atoms: at.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: lines.map(([a1, a2]) => ({ a1, a2, order: 1 })), at: { x: 0, y: 0 }, bondOrders: "unknown" });
    expect(by).toBe("perceived");
    expect(molecule.bonds.some((b) => [b.a1, b.a2].sort().join() === "0,7")).toBe(false);
    expect(molecule.bonds.map((b) => b.order).sort((p, q) => p - q)).toEqual([1, 1, 1, 1, 1, 1, 2, 9]);
  });

  it("leaves a residue taken alone from its chain as it was: the bonds to the chain are cut, and no orders are read of what is left, nor offered", async () => {
    // (an alanine of an extended chain, its hydrogens there: N has one, and C an oxygen alone)
    const its: [string, string, number, number, number][] = [["N", "N", 0, 0, 0], ["H", "H", -0.1, 1, 0], ["CA", "C", 1.196, -0.837, 0], ["HA", "H", 1.196, -1.467, 0.89], ["CB", "C", 1.196, -1.717, -1.24], ["HB1", "H", 2.096, -2.217, -1.64], ["HB2", "H", 0.296, -2.217, -1.64], ["HB3", "H", 1.196, -1.117, -2.14], ["C", "C", 2.46, 0.015, 0], ["O", "O", 2.31, 1.235, 0]];
    const alone: Omit<Molecule3D, "id"> = {
      at: { x: 0, y: 0 }, bondOrders: "unknown",
      atoms: its.map(([, el, x, y, z]) => ({ el, x, y, z })),
      bonds: [[0, 1], [0, 2], [2, 3], [2, 4], [4, 5], [4, 6], [4, 7], [2, 8], [8, 9]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
      biopolymer: { names: its.map(([n]) => n), residueOf: its.map(() => 0), residues: [{ name: "ALA", chain: "A", seq: 2, iCode: "", standard: true }], structure: [null] },
    };
    for (const m of [alone, { ...alone, biopolymer: undefined }]) {
      const { store, molecule } = editor(m);
      await perceiveOrders(store, molecule(), null);
      expect(molecule().bondOrders).toBe("unknown");
      expect(molecule().bonds.every((b) => b.order === 1)).toBe(true);
      expect(molecule().atoms.some((a) => a.charge || a.radical)).toBe(false);
      expect(offeredWords(molecule())).toEqual([]);
    }
  });
});

describe("a molecule in 3D's bond orders, sought from its shape", () => {
  it("are learnt of it where it has hydrogens - no undo step of their own", () => {
    const { doc, store, molecule } = editor(acetic);
    // (drawing_of's answer: the heavy atoms, the carbonyl double)
    answers.drawing_of = () => ({
      perceived: true,
      molblock: writeMolfile3d(acetic.atoms.slice(0, 4), [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 1, a2: 3, order: 1 }]),
    });
    return perceiveOrders(store, molecule(), fake).then(() => {
      expect(molecule().bondOrders).toBe("perceived");
      expect(molecule().bonds.map((b) => b.order)).toEqual([1, 2, 1, 1, 1, 1, 1]);
      expect(doc.history().undoLabel).toBe("add");
    });
  });

  it("are learnt where the answer keeps a hydrogen as an atom: benzaldimine's and benzamidine's =N-H, H2 beside ethene", async () => {
    // (a phenyl, its C-7 on it; each bond by the two atoms, double in the Kekule form written by hand)
    const phenyl: [string, number, number, number][] = [["C", 0, 0, 0], ["C", 0, 1.39, 60], ["C", 1, 1.39, 0], ["C", 2, 1.39, -60], ["C", 3, 1.39, -120], ["C", 4, 1.39, 180], ["C", 0, 1.47, 180]];
    const ringHs: [string, number, number, number][] = [["H", 1, 1.08, 120], ["H", 2, 1.08, 60], ["H", 3, 1.08, 0], ["H", 4, 1.08, -60], ["H", 5, 1.08, -120]];
    const ring = ["0=1", "2=3", "4=5"];
    const cases: [string, Omit<Molecule3D, "id">, number[], string[]][] = [
      ["benzaldimine", flat([...phenyl, ["N", 6, 1.28, 120], ["H", 6, 1.09, 240], ["H", 7, 1.02, 180], ...ringHs]), [0, 1, 2, 3, 4, 5, 6, 7, 9], [...ring, "6=7"]],
      ["benzamidine", flat([...phenyl, ["N", 6, 1.29, 120], ["N", 6, 1.37, 240], ["H", 7, 1.02, 180], ["H", 8, 1.01, 180], ["H", 8, 1.01, 300], ...ringHs]), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [...ring, "6=7"]],
      ["benzamidine, a C-N as long as the other and the ring's bonds drawn out", flat([...phenyl.map(([el, on, length, way]) => [el, on, length && length + 0.05, way] as [string, number, number, number]), ["N", 6, 1.34, 120], ["N", 6, 1.34, 240], ["H", 7, 1.02, 180], ["H", 8, 1.01, 180], ["H", 8, 1.01, 300], ...ringHs]), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [...ring, "6=7"]],
      ["ethene and H2", flat([["C", 0, 0, 0], ["C", 0, 1.33, 0], ["H", 0, 1.09, 120], ["H", 0, 1.09, 240], ["H", 1, 1.09, 60], ["H", 1, 1.09, -60], ["H", 0, 6, 180], ["H", 6, 0.74, 180]]), [0, 1, 6, 7], ["0=1"]],
    ];
    for (const [name, given, kept, doubles] of cases) {
      const apart = (b: { a1: number; a2: number }) => Math.hypot(given.atoms[b.a1].x - given.atoms[b.a2].x, given.atoms[b.a1].y - given.atoms[b.a2].y);
      // (the ring closed; H2 bonded to nothing else)
      const whole = { ...given, bonds: [...given.bonds, ...(kept.length > 4 ? [{ a1: 0, a2: 5, order: 1 }] : [])].filter((b) => apart(b) < 2) };
      // (drawing_of's answer: the heavy atoms and that hydrogen, in their order, each bond of the molecule between two of them)
      answers.drawing_of = () => ({
        perceived: true,
        molblock: writeMolfile3d(kept.map((i) => whole.atoms[i]), whole.bonds.flatMap((b) => (kept.includes(b.a1) && kept.includes(b.a2) ? [{ a1: kept.indexOf(b.a1), a2: kept.indexOf(b.a2), order: doubles.includes(`${b.a1}=${b.a2}`) ? 2 : 1 }] : []))),
      });
      const { store, molecule } = editor(whole);
      await perceiveOrders(store, molecule(), fake);
      expect([name, molecule().bondOrders, molecule().bonds.flatMap((b) => (b.order === 2 ? [`${b.a1}=${b.a2}`] : [])).sort()]).toEqual([name, "perceived", doubles]);
      expect(molecule().bonds.length).toBe(whole.bonds.length);
    }
  });

  it("are Meno's own reading where the plugin does not find them, or does not answer, and unknown where that is not settled", async () => {
    const between = flat([["O", 0, 0, 0], ["C", 0, 1.43, 60], ["C", 1, 1.45, 0], ["O", 2, 1.43, 60], ["H", 0, 0.97, 180], ["H", 3, 0.97, 0]]);
    const silent = () => {
      throw new Error("the worker stopped");
    };
    for (const answer of [(args: Record<string, unknown>) => ({ perceived: false, molblock: args.molblock }), silent]) {
      answers.drawing_of = answer;
      const { doc, store, molecule } = editor(acetic);
      asked.length = 0;
      await perceiveOrders(store, molecule(), fake);
      expect([asked, molecule().bondOrders, molecule().bonds.map((b) => b.order)]).toEqual([["drawing_of"], "perceived", [1, 2, 1, 1, 1, 1, 1]]);
      expect(doc.history().undoLabel).toBe("add");
      const other = editor(between);
      const before = other.molecule();
      await perceiveOrders(other.store, before, fake);
      expect(other.molecule()).toBe(before);
    }
  });

  it("are the plugin's only with the charge the file, or its run, gives: else Meno's reading, and said", async () => {
    const formate = flat([["C", 0, 0, 0], ["O", 0, 1.25, 60], ["O", 0, 1.25, 300], ["H", 0, 1.1, 180]]);
    answers.drawing_of = () => ({ perceived: true, molblock: writeMolfile3d([formate.atoms[0], formate.atoms[1], { ...formate.atoms[2], charge: -1 }], [{ a1: 0, a2: 1, order: 2 }, { a1: 0, a2: 2, order: 1 }]) });
    const { store, molecule } = editor(formate);
    await perceiveOrders(store, molecule(), fake);
    expect([molecule().bondOrders, offeredWords(molecule()).length]).toEqual(["unknown", 2]);
    const run = editor({ ...formate, calc: { readers: ["meno"], charge: -1, multiplicity: 1 } });
    await perceiveOrders(run.store, run.molecule(), fake);
    expect([run.molecule().bondOrders, run.molecule().atoms.map((a) => a.charge ?? 0), offeredWords(run.molecule())]).toEqual(["perceived", [0, 0, -1, 0], []]);
    // (as a neutral radical's run has it: neither)
    const neutral = editor({ ...formate, calc: { readers: ["meno"], charge: 0, multiplicity: 2 } });
    await perceiveOrders(neutral.store, neutral.molecule(), fake);
    expect([neutral.molecule().bondOrders, offeredWords(neutral.molecule())]).toEqual(["unknown", []]);
  });

  it("are Meno's own reading of a molecule that has no hydrogens, which the plugin cannot be asked of", async () => {
    // (carbon dioxide)
    const { store, molecule } = editor(flat([["O", 0, 0, 0], ["C", 0, 1.16, 0], ["O", 1, 1.16, 0]]));
    asked.length = 0;
    await perceiveOrders(store, molecule(), fake);
    expect([asked, molecule().bondOrders, molecule().bonds.map((b) => b.order)]).toEqual([[], "perceived", [2, 2]]);
  });

  it("where it was edited meanwhile, are the plugin's alone, whose answer says which atoms it is of", async () => {
    const { store, molecule } = editor(acetic);
    const edit = () => store.getState().changeMolecule3d("move", molecule().id, (m) => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + 1 })) }));
    answers.drawing_of = (args) => (edit(), { perceived: false, molblock: args.molblock });
    await perceiveOrders(store, molecule(), fake);
    expect([molecule().bondOrders, molecule().bonds.every((b) => b.order === 1)]).toEqual(["unknown", true]);
    answers.drawing_of = () => {
      edit();
      return { perceived: true, molblock: writeMolfile3d(acetic.atoms.slice(0, 4), [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 1, a2: 3, order: 1 }]) };
    };
    await perceiveOrders(store, molecule(), fake);
    expect([molecule().bondOrders, molecule().bonds[1].order]).toEqual(["perceived", 2]);
  });

  it("are not asked for where it has no hydrogens - an X-ray entry's ligand: which is then given them from a SMILES, then its hydrogens", async () => {
    const { doc, store, molecule } = editor(entry);
    asked.length = 0;
    const before = molecule();
    await perceiveOrders(store, molecule(), fake);
    expect(asked).toEqual([]);
    expect(molecule()).toBe(before);
    expect(stillUnknown(molecule())).toEqual([2, 3]);
    expect(canGiveOrders(molecule(), [2, 3])).toBe(true);
    expect(canAddHydrogens(molecule(), [2, 3])).toBe(false);
    // (which waits for them alone - said on its menu)
    expect(hydrogensWaitForOrders(molecule(), [2, 3])).toBe(true);

    await ordersFromSmiles(store, molecule().id, 3, " C=O ");
    // (read by Meno itself: no plugin asked)
    expect(asked).toEqual([]);
    expect(molecule().bonds[0].order).toBe(2);
    expect(molecule().bondOrders).toBe("assigned");
    expect(stillUnknown(molecule())).toEqual([]);
    expect(doc.history().undoLabel).toBe("set bond orders");

    expect(canAddHydrogens(molecule(), [2, 3])).toBe(true);
    expect(hydrogensWaitForOrders(molecule(), [2, 3])).toBe(false);
    // (formaldehyde: no site to choose)
    const p = protonationOf(molecule(), 2)!;
    expect(p.sites).toEqual([]);
    await addHydrogensAsChosen(store, p, { forms: [], charges: new Map() });
    expect(molecule().atoms.length).toBe(6);
    // (placed by Meno itself: no plugin asked)
    expect(asked).toEqual([]);
    expect(doc.history().undoLabel).toBe("add hydrogens");
    expect(canAddHydrogens(molecule(), [2, 3, 4, 5])).toBe(false);
    // (sought again, as an edit of it makes it another: the orders given stay)
    await perceiveOrders(store, molecule(), fake);
    expect(molecule().bondOrders).toBe("assigned");
    doc.undo();
    expect(molecule().atoms.length).toBe(4);
  });

  it("from a SMILES that is not the ligand's, or none at all: an error, the molecule as it was, and nothing to undo", async () => {
    const { doc, store, molecule } = editor(entry);
    const before = molecule();
    await expect(ordersFromSmiles(store, molecule().id, 3, "CCO")).rejects.toThrow("the SMILES is not the ligand's: it has 2 C, the ligand 1 C");
    await expect(ordersFromSmiles(store, molecule().id, 3, "C=O)")).rejects.toThrow(/This SMILES could not be read/);
    expect(molecule()).toBe(before);
    expect(doc.history().undoLabel).toBe("add");
    // (a chain's atom: none of Meno's to give)
    await expect(ordersFromSmiles(store, molecule().id, 0, "C")).rejects.toThrow(/Point at the ligand/);
  });

  it("from a SMILES, a whole molecule's with its hydrogens: orders and charges, one undo step, undone and done again", async () => {
    // (nitromethane, as an XYZ file gives it: no order, no charge; the shorter N-O the N=O)
    const { doc, store, molecule } = editor({
      atoms: [
        { el: "O", x: 0.61, y: 1.08, z: 0 },
        { el: "O", x: 0.6, y: -1.05, z: 0 },
        { el: "N", x: 0, y: 0, z: 0 },
        { el: "C", x: -1.49, y: 0, z: 0 },
        { el: "H", x: -1.84, y: 1.03, z: 0 },
        { el: "H", x: -1.84, y: -0.51, z: 0.89 },
        { el: "H", x: -1.84, y: -0.51, z: -0.89 },
      ],
      bonds: [[2, 0], [1, 2], [2, 3], [3, 4], [3, 5], [3, 6]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
      at: { x: 0, y: 0 },
      bondOrders: "unknown",
    });
    asked.length = 0;
    await ordersFromSmiles(store, molecule().id, null, "CN(=O)=O");
    const given = () => ({ orders: molecule().bonds.map((b) => b.order), charges: molecule().atoms.map((a) => a.charge ?? 0), by: molecule().bondOrders });
    const nitro = { orders: [1, 2, 1, 1, 1, 1], charges: [-1, 0, 1, 0, 0, 0, 0], by: "assigned" };
    expect(given()).toEqual(nitro);
    expect(asked).toEqual([]);
    expect(doc.history().undoLabel).toBe("set bond orders");
    doc.undo();
    expect(given()).toEqual({ orders: [1, 1, 1, 1, 1, 1], charges: [0, 0, 0, 0, 0, 0, 0], by: "unknown" });
    doc.redo();
    expect(given()).toEqual(nitro);
  });

  it("from a SMILES, a quadruple bond: octachlorodirhenate(III)'s, and a triple bond where the SMILES writes one", async () => {
    // (as an XYZ file gives it: each rhenium with its four chlorines, those of the one over those of the other)
    const chlorines = [-1, 1].flatMap((end) => [[1.58, 1.58], [-1.58, 1.58], [-1.58, -1.58], [1.58, -1.58]].map(([x, y]) => ({ el: "Cl", x, y, z: end * 1.67 })));
    const { doc, store, molecule } = editor({
      atoms: [{ el: "Re", x: 0, y: 0, z: -1.12 }, { el: "Re", x: 0, y: 0, z: 1.12 }, ...chlorines],
      bonds: [{ a1: 0, a2: 1, order: 1 }, ...chlorines.map((_, k) => ({ a1: k < 4 ? 0 : 1, a2: 2 + k, order: 1 }))],
      at: { x: 0, y: 0 },
      bondOrders: "unknown",
    });
    const metals = () => molecule().bonds[0];
    await ordersFromSmiles(store, molecule().id, null, "Cl[Re-](Cl)(Cl)(Cl)$[Re-](Cl)(Cl)(Cl)Cl");
    expect(metals()).toEqual({ a1: 0, a2: 1, order: 3, quadruple: true });
    expect(molecule().bonds.slice(1).every((b) => b.order === 1 && !("quadruple" in b))).toBe(true);
    expect(molecule().atoms.map((a) => a.charge ?? 0)).toEqual([-1, -1, 0, 0, 0, 0, 0, 0, 0, 0]);
    await ordersFromSmiles(store, molecule().id, null, "Cl[Re-](Cl)(Cl)(Cl)#[Re-](Cl)(Cl)(Cl)Cl");
    expect(metals()).toEqual({ a1: 0, a2: 1, order: 3 });
    doc.undo();
    expect(metals()).toEqual({ a1: 0, a2: 1, order: 3, quadruple: true });
    doc.undo();
    expect(metals()).toEqual({ a1: 0, a2: 1, order: 1 });
  });

  it("from a SMILES, one ligand of two: the other's stay unknown, and a pair lent to a metal is lent from its donor", async () => {
    // (a zinc with an ammonia on it, its bond written from the metal; and the formaldehyde beside it)
    const { store, molecule } = editor({
      ...entry,
      atoms: [...entry.atoms, { el: "Zn", x: 20, y: 0, z: 0 }, { el: "N", x: 22, y: 0, z: 0 }],
      bonds: [...entry.bonds, { a1: 4, a2: 5, order: 1 }],
      biopolymer: {
        ...entry.biopolymer!,
        names: [...entry.biopolymer!.names, "ZN", "N1"],
        residueOf: [...entry.biopolymer!.residueOf, 3, 3],
        residues: [...entry.biopolymer!.residues, { name: "ZNA", chain: "A", seq: 102, iCode: "", standard: false }],
        structure: [null, null, null, null],
      },
    });
    await ordersFromSmiles(store, molecule().id, 5, "N->[Zn+2]");
    expect(molecule().bonds).toEqual([
      { a1: 2, a2: 3, order: 1 },
      { a1: 5, a2: 4, order: 9 },
    ]);
    expect(molecule().atoms.map((a) => a.charge ?? 0)).toEqual([0, 0, 0, 0, 2, 0]);
    expect(molecule().bondOrders).toBe("unknown");
    expect(stillUnknown(molecule())).toEqual([2, 3]);
    await ordersFromSmiles(store, molecule().id, 2, "C=O");
    expect(molecule().bondOrders).toBe("assigned");
    expect(molecule().bonds.map((b) => b.order)).toEqual([2, 9]);
  });

  it("what its card says of a SMILES refused, and which characters show it", async () => {
    const { store, molecule } = editor(acetic);
    const refusal = async (smiles: string) => ordersRefused(await ordersFromSmiles(store, molecule().id, null, smiles).catch((e: unknown) => e));
    expect(await refusal("CC(=O)Q")).toMatchObject({ error: expect.stringMatching(/^This SMILES could not be read: .*[^.]\.$/), place: { at: 6, length: 1 } });
    expect(await refusal("CCO")).toEqual({ error: "No bond orders could be given: the SMILES is not the molecule's: it has 1 O, the molecule 2 O." });
    // (a molecule by itself, which is no entry's that may lack some)
    expect(await refusal("OCC(=O)O")).toEqual({ error: "No bond orders could be given: the SMILES is not the molecule's: it has 3 O, the molecule 2 O." });
    expect(await refusal("CC(=O)[O-]")).toEqual({
      error: "No bond orders could be given: the SMILES has other hydrogens than the molecule: its 4th atom, O, has no H in the SMILES and 1 H in the molecule. Write the SMILES protonated as the molecule is, with its charges.",
      place: { at: 6, length: 4 },
    });
    // (its place counted without the spaces round it, as the field's is found: ../quickAddSmiles faultInField)
    expect((await refusal("  CC(=O)Q ")).place).toEqual({ at: 6, length: 1 });
    expect((await refusal("  CC(=O)[O-] ")).place).toEqual({ at: 6, length: 4 });
  });

  /** A molecule of a file without hydrogens, given a SMILES and then its hydrogens as its card starts: its unpaired electrons, how many hydrogens are put on each atom, and its multiplicity. */
  const asRadical = async (atoms: string, bonds: string, smiles: string) => {
    const { store, molecule } = editor({ ...byLengths(atoms, bonds), at: { x: 0, y: 0 }, bondOrders: "unknown" });
    await ordersFromSmiles(store, molecule().id, null, smiles);
    const p = protonationOf(molecule(), null)!;
    const chosen = { forms: p.start, charges: new Map<number, number>() };
    const own = molecule().atoms.length;
    await addHydrogensAsChosen(store, p, chosen);
    const hydrogens = Array.from({ length: own }, (_, i) => molecule().bonds.filter((b) => b.a1 === i && b.a2 >= own).length);
    const species = protonatedSpecies(p, chosen);
    return { radicals: molecule().atoms.flatMap((a, i) => (a.radical ? [`${a.el}${i + 1} ${a.radical}`] : [])), hydrogens: hydrogens.join(" "), multiplicity: "multiplicity" in species ? species.multiplicity : species.why };
  };

  /** A ring of `n` atoms from `from` on, its bonds `d` long, each atom `far` from the metal. */
  const cyclo = (n: number, from: number, d: number, metal: number, far: number) =>
    Array.from({ length: n }, (_, k) => `${from + k}-${from + ((k + 1) % n)}:${d} ${from + k}-${metal}:${far}`).join(" ");

  it("from a SMILES, carbons at a metal: as many hydrogens as the SMILES gives each, whatever the way it writes the bond", async () => {
    const at = async (atoms: string, bonds: string, smiles: string) => (await asRadical(atoms, bonds, smiles)).hydrogens;
    // (ferrocene: its rings anions, radicals of two double bonds, or five carbons each short of a hydrogen; one electron taken from it leaves one unpaired)
    const rings = ["C C C C C C C C C C Fe", `${cyclo(5, 1, 1.42, 11, 2.05)} ${cyclo(5, 6, 1.42, 11, 2.05)}`] as const;
    for (const smiles of ["[Fe+2].[CH-]1C=CC=C1.[CH-]1C=CC=C1", "[Fe+2].c1cc[cH-]c1.c1cc[cH-]c1", "[Fe].[CH]1C=CC=C1.[CH]1C=CC=C1", `[Fe].${"[CH]1[CH][CH][CH][CH]1.".repeat(2).slice(0, -1)}`])
      expect(await asRadical(...rings, smiles), smiles).toEqual({ radicals: [], hydrogens: "1 1 1 1 1 1 1 1 1 1 0", multiplicity: 1 });
    expect((await asRadical(...rings, "[Fe+].[CH]1C=CC=C1.[CH]1C=CC=C1")).multiplicity).toBe(2);
    // (ethene on platinum, the allyl anion on palladium, benzene on chromium, tropylium on molybdenum, pyridine by its whole ring)
    expect(await at("C C Pt", "1-2:1.40 1-3:2.15 2-3:2.15", "[Pt].C=C")).toBe("2 2 0");
    expect(await at("C C C Pd", "1-2:1.39 2-3:1.39 1-4:2.13 2-4:2.12 3-4:2.13", "[Pd+2].[CH2-]C=C")).toBe("2 1 2 0");
    expect(await at("C C C C C C Cr", cyclo(6, 1, 1.41, 7, 2.15), "[Cr].c1ccccc1")).toBe("1 1 1 1 1 1 0");
    expect(await at("C C C C C C C Mo", cyclo(7, 1, 1.4, 8, 2.35), "[Mo].[CH+]1C=CC=CC=C1")).toBe("1 1 1 1 1 1 1 0");
    expect(await at("N C C C C C Cr", cyclo(6, 1, 1.4, 7, 2.15), "[Cr].n1ccccc1")).toBe("0 1 1 1 1 1 0");
    // (butyllithium; a methyl, a vinyl, an acetylide on zinc, and formaldehyde side-on on nickel)
    for (const smiles of ["[Li+].[CH2-]CCC", "[Li].[CH2]CCC", "[Li]CCCC"]) expect(await at("Li C C C C", "1-2:2.1 2-3:1.53 3-4:1.53 4-5:1.53", smiles), smiles).toBe("0 2 2 2 3");
    for (const smiles of ["[Zn+2].[CH3-].[CH3-]", "[Zn].[CH3].[CH3]", "C[Zn]C"]) expect(await at("Zn C C", "1-2:1.95 1-3:1.95", smiles), smiles).toBe("0 3 3");
    // (a methyl across two aluminiums)
    for (const smiles of ["[Al].[Al].[CH3]", "[Al+3].[Al+3].[CH3-]"]) expect(await at("Al C Al", "1-2:2.15 2-3:1.95", smiles), smiles).toBe("0 3 0");
    expect(await at("Zn C C", "1-2:1.98 2-3:1.33", "[Zn+2].[CH-]=C")).toBe("0 1 2");
    expect(await at("Zn C C", "1-2:1.95 2-3:1.20", "[Zn+2].[C-]#C")).toBe("0 0 1");
    expect(await at("Ni C O", "1-2:1.95 2-3:1.32 1-3:1.90", "[Ni].C=O")).toBe("0 2 0");
  });

  it("a pair one atom lends another, neither a metal: the hydrogens a file's own coordination bond leaves are those of its SMILES", async () => {
    const drawn = (atoms: string, bonds: string, orders: readonly number[]) => {
      const f = byLengths(atoms, bonds);
      const p = protonationOf({ id: 1, atoms: f.atoms, bonds: f.bonds.map((b, k) => ({ ...b, order: orders[k] })), at: { x: 0, y: 0 } }, null)!;
      const r = protonated(p.part.atoms, p.part.bonds, p.sites, { forms: p.sites.map((s) => s.now), charges: new Map() });
      return "why" in r ? r : { hydrogens: r.hydrogens.join(" "), orders: r.orders };
    };
    const ring = "1-2:1.34 2-3:1.39 3-4:1.39 4-5:1.39 5-6:1.39 6-1:1.34";
    // (an amine's oxide, a sulfoxide, a phosphine's oxide, an ylide, an iminophosphorane; ammonia on borane, pyridine on boron trifluoride, which have an empty place for the pair)
    for (const [atoms, bonds, orders, smiles, hydrogens] of [
      ["N C C C O", "1-2:1.49 1-3:1.49 1-4:1.49 1-5:1.36", [1, 1, 1, 9], "C[N+](C)(C)[O-]", "0 3 3 3 0"],
      ["S C C O", "1-2:1.80 1-3:1.80 1-4:1.50", [1, 1, 9], "CS(C)=O", "0 3 3 0"],
      ["P C C C O", "1-2:1.80 1-3:1.80 1-4:1.80 1-5:1.49", [1, 1, 1, 9], "CP(C)(C)=O", "0 3 3 3 0"],
      ["P C C C C", "1-2:1.80 1-3:1.80 1-4:1.80 1-5:1.66", [1, 1, 1, 9], "CP(C)(C)=C", "0 3 3 3 2"],
      ["P C C C N", "1-2:1.80 1-3:1.80 1-4:1.80 1-5:1.56", [1, 1, 1, 9], "CP(C)(C)=N", "0 3 3 3 1"],
      ["N B", "1-2:1.60", [9], "[NH3+][BH3-]", "3 3"],
      ["N C C C C C B F F F", `${ring} 1-7:1.60 7-8:1.38 7-9:1.38 7-10:1.38`, [2, 1, 2, 1, 2, 1, 9, 1, 1, 1], "c1cc[n+](cc1)[B-](F)(F)F", "0 1 1 1 1 1 0 0 0 0"],
      ["N C C C C C B F F F", `${ring} 1-7:1.60 7-8:1.38 7-9:1.38 7-10:1.38`, [4, 4, 4, 4, 4, 4, 9, 1, 1, 1], "c1cc[n+](cc1)[B-](F)(F)F", "0 1 1 1 1 1 0 0 0 0"],
    ] as const) {
      expect(drawn(atoms, bonds, orders), `${smiles} ${orders}`).toMatchObject({ hydrogens });
      expect((await asRadical(atoms, bonds, smiles)).hydrogens, smiles).toBe(hydrogens);
    }
    // (aromatic bonds: a pyrazole's N on a borane has no hydrogen, its other N one, whichever is first)
    const pyrazole = "1-2:1.35 2-3:1.34 3-4:1.39 4-5:1.38 5-1:1.35";
    expect(drawn("N N C C C B", `${pyrazole} 1-6:1.58`, [4, 4, 4, 4, 4, 9])).toMatchObject({ hydrogens: "0 1 1 1 1 3" });
    expect(drawn("N N C C C B", `${pyrazole} 2-6:1.58`, [4, 4, 4, 4, 4, 9])).toMatchObject({ hydrogens: "1 0 1 1 1 3" });
    // (a file's aromatic bonds beside a metal's: benzene on chromium, pyridine on zinc; the metal's bonds stay pairs lent)
    const metals = (r: ReturnType<typeof drawn>) => ("orders" in r ? [r.hydrogens, r.orders.slice(6).join(" ")] : r);
    const six = "1-2:1.41 2-3:1.41 3-4:1.41 4-5:1.41 5-6:1.41 6-1:1.41";
    expect(metals(drawn("C C C C C C Cr", `${six} 1-7:2.15 2-7:2.15 3-7:2.15 4-7:2.15 5-7:2.15 6-7:2.15`, [4, 4, 4, 4, 4, 4, 9, 9, 9, 9, 9, 9]))).toEqual(["1 1 1 1 1 1 0", "9 9 9 9 9 9"]);
    expect(metals(drawn("N C C C C C Zn", `${ring} 1-7:2.05`, [4, 4, 4, 4, 4, 4, 9]))).toEqual(["0 1 1 1 1 1 0", "9"]);
  });

  it("from a SMILES, carbon monoxide, an isocyanide and a carbene at a metal: no hydrogen on the carbon, as the SMILES has it, and kept so in the file", async () => {
    const none = async (atoms: string, bonds: string, smiles: string) => {
      const { store, molecule } = editor({ ...byLengths(atoms, bonds), at: { x: 0, y: 0 }, bondOrders: "unknown" });
      await ordersFromSmiles(store, molecule().id, null, smiles);
      return { on: (await asRadical(atoms, bonds, smiles)).hydrogens, valence: molecule().atoms.map((a) => a.valence ?? "-").join(" "), read: readCarried3D(JSON.parse(JSON.stringify(molecule())))!.atoms.map((a) => a.valence ?? "-").join(" ") };
    };
    const carbonyl = ["Fe C O", "1-2:1.80 2-3:1.15"] as const;
    expect(await none(...carbonyl, "[Fe+2].[C]=O")).toEqual({ on: "0 0 0", valence: "- 2 -", read: "- 2 -" });
    expect(await none(...carbonyl, "[Fe+2].[C-]#[O+]")).toEqual({ on: "0 0 0", valence: "- - -", read: "- - -" });
    // (formaldehyde held by its carbon alone, which the card says: two, as its SMILES has them)
    expect((await none("Fe C O", "1-2:1.80 2-3:1.21", "[Fe+2].C=O")).on).toBe("0 2 0");
    expect((await none("Fe C N C", "1-2:1.85 2-3:1.16 3-4:1.43", "[Fe+2].[C-]#[N+]C")).on).toBe("0 0 0 3");
    expect(await none("Ag C N C C N C C", "1-2:2.08 2-3:1.36 3-4:1.39 4-5:1.34 5-6:1.39 6-2:1.36 3-7:1.46 6-8:1.46", "[Ag+].[C]1N(C)C=CN1C")).toEqual({ on: "0 0 0 1 1 0 3 3", valence: "- 2 - - - - - -", read: "- 2 - - - - - -" });
    // (and a SMILES of other hydrogens after it: its word)
    const { store, molecule } = editor({ ...byLengths("Ni C O", "1-2:1.95 2-3:1.32 1-3:1.90"), at: { x: 0, y: 0 }, bondOrders: "unknown" });
    await ordersFromSmiles(store, molecule().id, null, "[Ni].[C]=O");
    expect(molecule().atoms[1].valence).toBe(2);
    await ordersFromSmiles(store, molecule().id, null, "[Ni].C=O");
    expect(molecule().atoms[1].valence).toBeUndefined();
  });

  it("from a SMILES with unpaired electrons at a metal: shared with it, the multiplicity as of the same complex written with charges", async () => {
    const zinc = ["Zn C C", "1-2:1.95 1-3:1.95"] as const;
    for (const smiles of ["[Zn].[CH3].[CH3]", "[Zn+2].[CH3-].[CH3-]", "C[Zn]C"]) expect(await asRadical(...zinc, smiles), smiles).toEqual({ radicals: [], hydrogens: "0 3 3", multiplicity: 1 });
    for (const smiles of ["[Li].[CH3]", "[Li+].[CH3-]", "[Li]C"]) expect(await asRadical("Li C", "1-2:2.1", smiles), smiles).toEqual({ radicals: [], hydrogens: "0 3", multiplicity: 1 });
    // (an odd count stays odd; an unpaired electron on an atom beside the one at the metal stays there)
    expect(await asRadical("Fe C O", "1-2:1.80 2-3:1.15", "[Fe+2].[C]#[O+]")).toEqual({ radicals: [], hydrogens: "0 0 0", multiplicity: 2 });
    expect(await asRadical("Li C C", "1-2:2.1 2-3:1.50", "[Li+].[CH2-][CH2]")).toEqual({ radicals: ["C3 doublet"], hydrogens: "0 2 2", multiplicity: 2 });
  });

  it("from a SMILES with unpaired electrons: kept, and no hydrogen asked for in their place", async () => {
    // (TEMPO, and its hydroxylamine: one H on the O)
    const tempo = ["C C C C C C C C N C O", "1-2:1.53 2-3:1.53 3-4:1.52 4-5:1.52 5-6:1.52 6-7:1.53 6-8:1.53 6-9:1.49 2-9:1.49 2-10:1.53 9-11:1.28"] as const;
    expect(await asRadical(...tempo, "CC1(C)CCCC(C)(C)N1[O]")).toEqual({ radicals: ["O11 doublet"], hydrogens: "3 0 2 2 2 0 3 3 0 3 0", multiplicity: 2 });
    expect(await asRadical(...tempo, "CC1(C)CCCC(C)(C)N1O")).toEqual({ radicals: [], hydrogens: "3 0 2 2 2 0 3 3 0 3 1", multiplicity: 1 });
    // (trityl: none on the carbon between the three rings)
    const ring = (from: number) => [0, 1, 2, 3, 4, 5].map((k) => `${from + k}-${from + ((k + 1) % 6)}:1.40`).join(" ");
    expect(await asRadical(Array.from({ length: 19 }, () => "C").join(" "), `1-2:1.45 1-8:1.45 1-14:1.45 ${ring(2)} ${ring(8)} ${ring(14)}`, "[C](c1ccccc1)(c2ccccc2)c3ccccc3")).toEqual({ radicals: ["C1 doublet"], hydrogens: "0 0 1 1 1 1 1 0 1 1 1 1 1 0 1 1 1 1 1", multiplicity: 2 });
    // (an N-heterocyclic carbene: none on the carbon between the nitrogens; nitric oxide; superoxide; dimethylaminyl)
    expect(await asRadical("C N C C N C C", "1-2:1.36 2-3:1.39 3-4:1.34 4-5:1.39 5-1:1.36 2-6:1.46 5-7:1.46", "[C]1N(C)C=CN1C")).toEqual({ radicals: ["C1 singlet"], hydrogens: "0 0 1 1 0 3 3", multiplicity: 1 });
    // (diphenylcarbene, a triplet in its ground state, which its SMILES does not say: taken as one, and said (./ordersSaid))
    expect(await asRadical(Array.from({ length: 13 }, () => "C").join(" "), `1-2:1.43 1-8:1.43 ${ring(2)} ${ring(8)}`, "[C](c1ccccc1)c2ccccc2")).toEqual({ radicals: ["C1 triplet"], hydrogens: "0 0 1 1 1 1 1 0 1 1 1 1 1", multiplicity: 3 });
    // (trimethylphosphine-borane, its line a pair lent: no electron unpaired on the P, as on the page)
    expect(await asRadical("P B C C C", "1-2:1.90 1-3:1.82 1-4:1.82 1-5:1.82", "[P]([BH3])(C)(C)C")).toEqual({ radicals: [], hydrogens: "0 3 3 3 3", multiplicity: 1 });
    expect(await asRadical("N O", "1-2:1.15", "[N]=O")).toEqual({ radicals: ["N1 doublet"], hydrogens: "0 0", multiplicity: 2 });
    expect(await asRadical("O O", "1-2:1.33", "[O-][O]")).toMatchObject({ radicals: ["O2 doublet"], hydrogens: "0 0", multiplicity: 2 });
    expect(await asRadical("C N C", "1-2:1.45 2-3:1.45", "C[N]C")).toEqual({ radicals: ["N2 doublet"], hydrogens: "3 0 3", multiplicity: 2 });
  });

  it("from a SMILES without an unpaired electron, on a molecule that had one: the SMILES's word, as for a charge", async () => {
    const { store, molecule } = editor({ atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.42, y: 0, z: 0, radical: "doublet" }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 }, bondOrders: "unknown" });
    await ordersFromSmiles(store, molecule().id, null, "CO");
    expect(molecule().atoms).toEqual([{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.42, y: 0, z: 0 }]);
  });

  it("from a SMILES, a bond that distance alone gave a metal: taken away, one undo step with the rest", async () => {
    // (sodium acetate, the sodium held by both oxygens and near the carbon between them)
    const { doc, store, molecule } = editor({ ...byLengths("C C O O Na", "1-2:1.51 2-5:2.69 2-3:1.25 2-4:1.26 3-5:2.35 4-5:2.36"), at: { x: 0, y: 0 }, bondOrders: "unknown" });
    expect(await ordersFromSmiles(store, molecule().id, null, "CC(=O)[O-].[Na+]")).toBe("The bond orders are given. C2 lies near Na5, and has no electron pair to lend it: the two are not bonded.");
    expect(molecule().bonds).toEqual([{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 2 }, { a1: 1, a2: 3, order: 1 }, { a1: 2, a2: 4, order: 9 }, { a1: 3, a2: 4, order: 9 }]);
    expect(molecule().atoms.map((a) => a.charge ?? 0)).toEqual([0, 0, 0, -1, 1]);
    doc.undo();
    expect(molecule().bonds.length).toBe(6);
  });

  /** Two residues of a chain, and an amine whose carbon lies `up` angstroms off the plane of its methyl, its nitrogen and its CH2OH: in one residue, or its CH2OH in another - bonded, where `to` says so, to the second residue. */
  const amine = (up: number, { two = false, to = null as string | null, more = [] as { el: string; on: string }[] } = {}): Omit<Molecule3D, "id"> => {
    const names = ["C3B", "C1", "N2", "C4", "O4"];
    const third = (2 * Math.PI) / 3;
    const at = (d: number, k: number) => ({ x: 9 + d * Math.cos(k * third), y: d * Math.sin(k * third), z: 0 });
    const ligand = [{ el: "C", x: 9, y: 0, z: up }, { el: "C", ...at(1.52, 0) }, { el: "N", ...at(1.47, 1) }, { el: "C", ...at(1.52, 2) }, { el: "O", ...at(2.6, 2.2) }];
    const others = more.map(({ el, on }, k) => ({ el, x: ligand[names.indexOf(on)].x, y: ligand[names.indexOf(on)].y, z: 1.1 + k }));
    return {
      atoms: [...entry.atoms.slice(0, 2), ...ligand, ...others],
      bonds: [...[[0, 1], [0, 2], [0, 3], [3, 4]].map(([p, q]) => ({ a1: p + 2, a2: q + 2, order: 1 })), ...(to ? [{ a1: 1, a2: 2 + names.indexOf(to), order: 1 }] : []), ...more.map(({ on }, k) => ({ a1: 2 + names.indexOf(on), a2: 7 + k, order: 1 }))],
      at: { x: 0, y: 0 },
      bondOrders: "unknown",
      biopolymer: {
        names: ["CA", "CA", ...names, ...more.map((_, k) => `H${k + 1}`)],
        residueOf: [0, 1, 2, 2, 2, two ? 3 : 2, two ? 3 : 2, ...more.map(({ on }) => (two && names.indexOf(on) > 2 ? 3 : 2))],
        residues: [...entry.biopolymer!.residues, { name: "LIH", chain: "A", seq: 102, iCode: "", standard: false }],
        structure: [null, null, null, null],
      },
    };
  };
  const given = (m: Omit<Molecule3D, "id">, smiles: string) => {
    const { store, molecule } = editor(m);
    return ordersFromSmiles(store, molecule().id, 2, smiles);
  };

  it("from a SMILES, a centre nearly flat in the entry: given, and said by its name there, with the way it leans", async () => {
    const [one, other] = ["C[C@H](N)CO", "C[C@@H](N)CO"];
    const leans = "The bond orders are given. C3B is nearly flat in the coordinates, and leans to the opposite configuration from the SMILES's: the ligand in 3D may be another stereoisomer.";
    const taken = "The bond orders are given. C3B is nearly flat in the coordinates, which do not show its configuration clearly: it is taken as the SMILES writes it.";
    // (seen from the side it is pushed to, where its hydrogen would be, the methyl, the nitrogen and the CH2OH run anticlockwise: `@@`, by which those after the methyl - the hydrogen, the nitrogen, the CH2OH - run clockwise seen from it)
    expect([await given(amine(0.05), one), await given(amine(0.05), other)]).toEqual([leans, taken]);
    expect([await given(amine(-0.05), one), await given(amine(-0.05), other)]).toEqual([await given(amine(0.05), other), await given(amine(0.05), one)]);
    expect(await given(amine(0), one)).toBe("The bond orders are given. The coordinates do not show the configuration of C3B: it is taken as the SMILES writes it.");
    // (nothing to know: no mark there; and a centre that is clear)
    expect(await given(amine(0.05), "CC(N)CO")).toBeNull();
    expect(await Promise.all([one, other].map((x) => given(amine(0.5), x).then(String, () => "refused"))).then((x) => x.sort())).toEqual(["null", "refused"]);
    // (a ligand of two residues: by its residue too)
    expect(await given(amine(0, { two: true }), one)).toMatch(/configuration of C3B of LIG 101 \(A\): it is/);
  });

  it("from a SMILES, a ligand at a metal of the entry: its charge is on the atom that holds it, whichever end the SMILES has it on", async () => {
    // (ethane-1,2-diol's anion, its O2 on a zinc, which is of the same ligand by that bond)
    const on = {
      ...entry,
      atoms: [...entry.atoms.slice(0, 2), { el: "O", x: 0, y: 9, z: 0 }, { el: "C", x: 1.42, y: 9, z: 0 }, { el: "C", x: 1.93, y: 10.43, z: 0 }, { el: "O", x: 3.35, y: 10.43, z: 0 }, { el: "Zn", x: 4.0, y: 12.27, z: 0 }],
      bonds: [[2, 3], [3, 4], [4, 5], [5, 6]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
      biopolymer: {
        ...entry.biopolymer!,
        names: ["CA", "CA", "O1", "C1", "C2", "O2", "ZN"],
        residueOf: [0, 1, 2, 2, 2, 2, 3],
        residues: [...entry.biopolymer!.residues, { name: "ZN", chain: "A", seq: 102, iCode: "", standard: false }],
        structure: [null, null, null, null],
      },
    };
    for (const smiles of ["[O-]CCO.[Zn+2]", "[Zn+2].OCC[O-]"]) {
      const { store, molecule } = editor(on);
      expect(await ordersFromSmiles(store, molecule().id, 3, smiles), smiles).toBeNull();
      expect(molecule().atoms.map((a) => a.charge ?? 0), smiles).toEqual([0, 0, 0, 0, 0, -1, 2]);
    }
  });

  it("from a SMILES, a ligand bonded to a residue, or with a hydrogen here and there: by what it is bonded to, and by their names", async () => {
    // (its CH2OH's carbon on the residue in place of the OH: here the methyl's)
    await expect(given(amine(0.5, { to: "C1" }), "OCC(N)CO")).rejects.toThrow("it has 2 O, the ligand 1 O. C1 is bonded to CA of ALA 2 (A): write the SMILES without the OH that this bond replaced");
    await expect(given(amine(0.5), "OCC(N)CO")).rejects.toThrow("it has 2 O, the ligand 1 O. The entry may lack atoms of the ligand: write the SMILES of those it has");
    // (what it was before the residue's atom was added to its C=C)
    expect(await given(amine(0, { to: "C1" }), "C=C(N)CO")).toBe("The bond orders are given. C1 is bonded to CA of ALA 2 (A), and C3B-C1 is 1.52 Å long, the length of a single bond, where the SMILES has a double one: write the SMILES as it is bonded.");
    expect(await given(amine(0, { to: "C1" }), "CC(N)CO")).toBeNull();
    expect(await given(amine(0.5, { more: [{ el: "H", on: "C1" }] }), "CC(N)CO")).toBeNull();
    await expect(given(amine(0.5, { more: [{ el: "H", on: "C4" }] }), "CC(N)[C]O")).rejects.toThrow("the ligand has 1 H on its C4 (H1), and the SMILES no H there, on its 4th atom, C. Write the SMILES with the hydrogens the ligand has");
  });

  it("from the dictionary: every residue it has, as one undo step - and nothing where the chemist says no to the network", async () => {
    const { doc, store, molecule } = editor(entry);
    expect(canAskDictionary(molecule())).toBe(true);
    looked = null;
    expect(await ordersFromDictionary(store, molecule().id)).toBeNull();
    expect(doc.history().undoLabel).toBe("add");

    const ala: Component = { id: "ALA", atoms: [{ name: "CA", element: "C", charge: 0 }], bonds: [] };
    const lig: Component = { id: "LIG", atoms: [{ name: "C1", element: "C", charge: 0 }, { name: "O1", element: "O", charge: 0 }], bonds: [{ a: "C1", b: "O1", order: 2 }] };
    looked = { components: new Map([["ALA", ala], ["LIG", lig]]), absent: [] };
    expect(await ordersFromDictionary(store, molecule().id)).toEqual({ given: 3, of: 3, absent: [] });
    expect(molecule().bonds[0].order).toBe(2);
    expect(molecule()).toMatchObject({ bondOrders: "dictionary", chainOrders: "dictionary" });
    expect(doc.history().undoLabel).toBe("set bond orders");
    // (all known: not offered again; its ligand's hydrogens are)
    expect(canAskDictionary(molecule())).toBe(false);
    expect(canAddHydrogens(molecule(), [2, 3])).toBe(true);
    doc.undo();
    expect(molecule().bondOrders).toBe("unknown");
  });

  it("estimated from distances: its ligand's, as one undo step, said no more - and nothing where they cannot be told", () => {
    const { doc, store, molecule } = editor(entry);
    // (the ligand's C-O, 1.2 A: double)
    estimateOrders(store, molecule().id, 3);
    expect(molecule().bonds[0].order).toBe(2);
    expect(molecule().bondOrders).toBe("estimated");
    expect(stillUnknown(molecule())).toEqual([]);
    expect(doc.history().undoLabel).toBe("set bond orders");
    doc.undo();
    expect(molecule().bondOrders).toBe("unknown");

    // a carbon flat among three chlorines: no double bond it could have
    const flat = editor({
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "Cl", x: 1.76, y: 0, z: 0 },
        { el: "Cl", x: -0.88, y: 1.524, z: 0 },
        { el: "Cl", x: -0.88, y: -1.524, z: 0 },
      ],
      bonds: [1, 2, 3].map((a2) => ({ a1: 0, a2, order: 1 })),
      at: { x: 0, y: 0 },
      bondOrders: "unknown",
    });
    expect(() => estimateOrders(flat.store, flat.molecule().id, null)).toThrow(/cannot be told/);
    expect(flat.molecule().bondOrders).toBe("unknown");
  });
});

describe("a ligand's orders estimated where some of its atoms are far from their places", () => {
  /** Propanoic acid as an entry's ligand, C1 to C2 as near as a C=C, and C2 this far from the acid's carbon. */
  const propanoic = (far: number, names = ["C1", "C2", "C3", "O1", "O2"]): Omit<Molecule3D, "id"> => ({
    atoms: [
      { el: "C", x: 0, y: 0, z: 0 },
      { el: "C", x: 1.28, y: 0, z: 0 },
      { el: "C", x: 1.28 + far / 2, y: (far * Math.sqrt(3)) / 2, z: 0 },
      { el: "O", x: 1.28 + far / 2 + 1.44, y: (far * Math.sqrt(3)) / 2, z: 0 },
      { el: "O", x: 1.28 + far / 2 - 0.7, y: (far * Math.sqrt(3)) / 2 + 1.2, z: 0 },
    ],
    bonds: [[0, 1], [1, 2], [2, 3], [2, 4]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
    at: { x: 0, y: 0 },
    bondOrders: "unknown",
    biopolymer: { names, residueOf: [0, 0, 0, 0, 0], residues: [{ name: "PPI", chain: "A", seq: 1, iCode: "", standard: false }], structure: [null] },
  });

  it("an acid, one C=O and one O that may carry H; what rests on no length said by the bonds that are too long", () => {
    const { store, molecule } = editor(propanoic(2.3));
    expect(estimateOrders(store, molecule().id, 0)).toBe("C2-C3 (2.30 Å) is too long or too short for a bond, so the bond orders beside it are a guess. Check them, or undo and give them from a SMILES.");
    expect(molecule().bonds.map((b) => b.order)).toEqual([1, 1, 1, 2]);
    expect(protonationOf(molecule(), 0)!.sites.map((s) => s.forms.map((f) => `${f.name}: ${f.where}`))).toEqual([["Carboxylic acid: H on O1", "Carboxylic acid: H on O2", "Carboxylate: no H"]]);
  });

  it("an acid bonded to a chain by one oxygen is its ester: the C=O is the other, though farther", () => {
    const m = propanoic(1.52);
    const o = m.atoms[4];
    // (a chain of two residues, its first bonded to O2)
    const chain = [{ el: "C", x: o.x - 0.7, y: o.y + 1.25, z: 0 }, { el: "C", x: o.x - 0.7, y: o.y + 5.05, z: 0 }];
    const residue = (seq: number) => ({ name: "SER", chain: "A", seq, iCode: "", standard: true });
    const held = {
      ...m,
      atoms: [...m.atoms, ...chain],
      bonds: [...m.bonds, { a1: 4, a2: 5, order: 1 }],
      biopolymer: { ...m.biopolymer!, names: [...m.biopolymer!.names, "CA", "CA"], residueOf: [0, 0, 0, 0, 0, 1, 2], residues: [...m.biopolymer!.residues, residue(2), residue(3)], structure: [null, null, null] },
    };
    const { store, molecule } = editor(held);
    estimateOrders(store, molecule().id, 0);
    expect(molecule().bonds.slice(1).map((b) => b.order)).toEqual([1, 2, 1, 1]);
  });

  it("said by nothing where every length is a bond's", () => {
    const { store, molecule } = editor(propanoic(1.52));
    expect(estimateOrders(store, molecule().id, 0)).toBeNull();
  });

  it("three bonds by their names, more counted", () => {
    const off = (n: number) => guessedSaid(Array.from({ length: n }, (_, k) => ({ bond: `C${k}-O${k}`, length: 0.8 + k / 10 })));
    expect(off(2)).toMatch(/^C0-O0 \(0\.80 Å\) and C1-O1 \(0\.90 Å\) are too long or too short for a bond, so the bond orders beside them are a guess\./);
    expect(off(5)).toMatch(/^C0-O0 \(0\.80 Å\), C1-O1 \(0\.90 Å\), C2-O2 \(1\.00 Å\) and 2 more are /);
  });
});

describe("hydrogens that wait for the bond orders alone", () => {
  const waits = (m: Omit<Molecule3D, "id">, atoms: number[] | null = [2, 3]) => hydrogensWaitForOrders({ id: 1, ...m }, atoms);

  it("are a skeleton's whose orders are unknown", () => {
    expect(waits(entry)).toBe(true);
    // (no part of it asked of: a chain's atom, or one of several ligands not said which)
    expect(waits(entry, null)).toBe(false);
    expect(waits(entry, [])).toBe(false);
  });

  it("are none where something else is in the way, or nothing is missing", () => {
    // (other frames, which would be left without them)
    expect(waits({ ...entry, frames: [entry.atoms.map(({ x, y, z }) => ({ x, y, z }))] as never })).toBe(false);
    // (said to be whole by the chemist)
    expect(waits({ ...entry, wholeWithoutH: true })).toBe(false);
    // (its hydrogens there)
    expect(waits(acetic, acetic.atoms.map((_, i) => i))).toBe(false);
    // (carbon dioxide, which has none to add)
    const co2 = { ...acetic, atoms: [{ el: "O", x: -1.16, y: 0, z: 0 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.16, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }] };
    expect(waits(co2, [0, 1, 2])).toBe(false);
  });
});
