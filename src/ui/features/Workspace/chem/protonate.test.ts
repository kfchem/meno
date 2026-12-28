import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { readComponent, type Component } from "../../../../lib/chem/ccd";
import { protonated } from "../../../../lib/chem/protonation";
import { byLengths } from "../../../../testing/byLengths";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D, Turn3D } from "../store/types";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { poseOf, seenOnPage, solidOf } from "../utils/molecule3d";
import { isSkeleton } from "../utils/completeness";
import { readCarried3D } from "../utils/copyPaste";
import type { HydrogensAsked } from "./hydrogensOff";
import { ordersFromSmiles } from "./bondOrders";
import { addHydrogensAsChosen, addHydrogensFromDictionary, keptAsDictionary, protonatedSpecies, protonationOf } from "./protonate";

/** What happens to the workspace while the hydrogens are being placed, as a test has it: nothing, else this. */
let meanwhile: (() => void) | null = null;
/** What was asked for the hydrogens' places, as it was asked. */
const asked: HydrogensAsked[] = [];
/** How many of the hydrogens placed do not come back, as a test has it. */
let short = 0;
vi.mock("./hydrogensOff", async (own) => {
  const { hydrogensPlaced } = await own<typeof import("./hydrogensOff")>();
  return {
    hydrogensPlaced: async (...ask: HydrogensAsked) => {
      asked.push(ask);
      meanwhile?.();
      const placed = await hydrogensPlaced(...ask);
      return placed.slice(0, placed.length - short);
    },
  };
});
vi.mock("../../../../lib/roles/worker", () => ({ chemWorker: () => Promise.reject(new Error("No plugin is asked for hydrogens.")), chemAtHand: async () => false }));
/** The dictionary, as these tests have it answer. */
let looked: { components: Map<string, Component>; absent: string[] } | null = null;
vi.mock("../../../../lib/net/components", () => ({ componentsNamed: async () => looked }));

/** Glycine without its hydrogens, as an XYZ file of its heavy atoms gives it, its orders estimated from their distances: C=O and C-OH, an NH2. */
const glycine: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "N", x: 0, y: 0, z: 0 },
    { el: "C", x: 1.47, y: 0, z: 0 },
    { el: "C", x: 2.0, y: 1.4, z: 0 },
    { el: "O", x: 1.3, y: 2.4, z: 0 },
    { el: "O", x: 3.3, y: 1.5, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 2, a2: 3, order: 2 },
    { a1: 2, a2: 4, order: 1 },
  ],
  at: { x: 0, y: 0 },
  bondOrders: "estimated",
};

function editor(m: Omit<Molecule3D, "id">) {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, m));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, molecule: () => store.getState().molecules3d[0] };
}

/** How far the farthest of the atoms a molecule had is seen from where it was, once `add` has given it hydrogens; the molecule turned, magnified and off the page's middle. */
async function seenOff(m: Omit<Molecule3D, "id">, add: (store: ReturnType<typeof editor>["store"], p: NonNullable<ReturnType<typeof protonationOf>>) => Promise<void>, atom: number | null) {
  const { store, molecule } = editor({ ...m, at: { x: 40, y: -7, z: 90 }, magnified: 2 });
  store.getState().setTurn3d(molecule().id, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.7)).toArray() as Turn3D);
  const seen = () => seenOnPage(poseOf(molecule(), solidOf(molecule(), STYLE_3D), "primary", store.getState().turns3d[molecule().id])).map(({ x, y, z }) => ({ x, y, z }));
  const before = seen();
  await add(store, protonationOf(molecule(), atom)!);
  const after = seen();
  expect(after.length).toBeGreaterThan(before.length);
  expect(molecule().at).not.toEqual({ x: 40, y: -7, z: 90 });
  return Math.max(...before.map((a, i) => Math.hypot(a.x - after[i].x, a.y - after[i].y, a.z - after[i].z)));
}

describe("a molecule whose orders were estimated from distances, protonated as chosen", () => {
  it("is given nothing where the hydrogens that come back are not those chosen, and the atom is named", async () => {
    const { store, molecule } = editor(glycine);
    const before = molecule();
    const p = protonationOf(before, null)!;
    short = 1;
    try {
      await expect(addHydrogensAsChosen(store, p, { forms: p.sites.map(() => 0), charges: new Map() })).rejects.toThrow(/^Atom \d would not have the hydrogens chosen for it: nothing was added\.$/);
    } finally {
      short = 0;
    }
    expect(molecule()).toBe(before);
  });

  it("has every atom that was there where it was seen", async () => {
    const off = await seenOff(glycine, (store, p) => addHydrogensAsChosen(store, p, { forms: p.sites.map(() => 0), charges: new Map() }), null);
    expect(off).toBeLessThan(1e-3);
  });

  it("starts with no site chosen, and adds no hydrogen until each is", () => {
    const { molecule } = editor(glycine);
    const p = protonationOf(molecule(), null)!;
    expect(p.sites.map((s) => s.kind)).toEqual(["carboxyl", "amine"]);
    expect(p.start).toEqual([null, null]);
    expect(protonatedSpecies(p, { forms: p.start, charges: new Map() })).toEqual({ why: "Choose how each site is protonated." });
    const form = (k: number, name: string) => p.sites[k].forms.findIndex((f) => f.name === name);
    // (the zwitterion; the neutral molecule; the anion: each by its charge, a singlet)
    expect(protonatedSpecies(p, { forms: [form(0, "Carboxylate"), form(1, "Ammonium")], charges: new Map() })).toEqual({ charge: 0, multiplicity: 1 });
    expect(protonatedSpecies(p, { forms: [form(0, "Carboxylic acid"), form(1, "Amine")], charges: new Map() })).toEqual({ charge: 0, multiplicity: 1 });
    expect(protonatedSpecies(p, { forms: [form(0, "Carboxylate"), form(1, "Amine")], charges: new Map() })).toEqual({ charge: -1, multiplicity: 1 });
  });

  it("is drawn as the forms chosen and given their hydrogens, as one undo step, said to have been added", async () => {
    const { doc, store, molecule } = editor(glycine);
    const p = protonationOf(molecule(), null)!;
    const forms = [p.sites[0].forms.findIndex((f) => f.name === "Carboxylate"), p.sites[1].forms.findIndex((f) => f.name === "Ammonium")];
    await addHydrogensAsChosen(store, p, { forms, charges: new Map() });
    const m = molecule();
    // (H3N+-CH2-COO-: five hydrogens, NH3 and CH2)
    expect(m.atoms.filter((a) => a.el === "H")).toHaveLength(5);
    // (the carboxylate drawn one way of its two: its charge on the oxygen its single bond is to)
    expect(m.atoms.slice(0, 5).map((a) => a.charge ?? 0)).toEqual([1, 0, 0, -1, 0]);
    expect([m.bonds[2].order, m.bonds[3].order]).toEqual([1, 2]);
    expect(m.hydrogensAdded).toEqual([{ by: "chosen", atoms: [0, 1, 2, 3, 4] }]);
    expect(isSkeleton(m)).toBe(false);
    expect(doc.history().undoLabel).toBe("add hydrogens");
    doc.undo();
    expect(molecule().atoms).toHaveLength(5);
    expect(molecule().atoms.every((a) => !a.charge)).toBe(true);
    expect(molecule().hydrogensAdded).toBeUndefined();
  });

  it("starts from the form a SMILES gave it", () => {
    const { molecule } = editor({
      ...glycine,
      atoms: glycine.atoms.map((a, i) => (i === 0 ? { ...a, charge: 1 } : i === 4 ? { ...a, charge: -1 } : a)),
      bondOrders: "assigned",
    });
    const p = protonationOf(molecule(), null)!;
    expect(p.start.map((f, k) => p.sites[k].forms[f!].name)).toEqual(["Carboxylate", "Ammonium"]);
  });

  it("is not changed where the molecule changed while the card was open - a charge, a bond's order - and says so", async () => {
    for (const change of [
      (m: Molecule3D) => ({ ...m, atoms: m.atoms.map((a, i) => (i === 0 ? { ...a, charge: 1 } : a)) }),
      (m: Molecule3D) => ({ ...m, bonds: m.bonds.map((b, k) => (k === 2 ? { ...b, order: 1 } : k === 3 ? { ...b, order: 2 } : b)) }),
    ]) {
      const { store, molecule } = editor(glycine);
      const p = protonationOf(molecule(), null)!;
      store.getState().changeMolecule3d("meanwhile", molecule().id, change);
      const before = molecule();
      const forms = [p.sites[0].forms.findIndex((f) => f.name === "Carboxylic acid"), p.sites[1].forms.findIndex((f) => f.name === "Amine")];
      await expect(addHydrogensAsChosen(store, p, { forms, charges: new Map() })).rejects.toThrow("The molecule changed while this was open: nothing was added. Ask for its hydrogens again.");
      expect(molecule()).toBe(before);
    }
  });

  it("is not changed where an atom was moved, or the molecule given other frames, while its hydrogens were being placed - and says so", async () => {
    // (the hydrogens come back placed for the atoms where they were: on an atom moved meanwhile they would be in the wrong place)
    for (const [change, why] of [
      [(m: Molecule3D) => ({ ...m, atoms: m.atoms.map((a, i) => (i === 1 ? { ...a, x: a.x + 0.5 } : a)) }), "The molecule changed while this was open: nothing was added. Ask for its hydrogens again."],
      [(m: Molecule3D) => ({ ...m, frames: [m.atoms.flatMap((a) => [a.x, a.y, a.z + 0.1])] }), "It has 2 frames, and hydrogens are put on one geometry: nothing was added."],
    ] as const) {
      const { store, molecule } = editor(glycine);
      const p = protonationOf(molecule(), null)!;
      const forms = [p.sites[0].forms.findIndex((f) => f.name === "Carboxylic acid"), p.sites[1].forms.findIndex((f) => f.name === "Amine")];
      let before: Molecule3D | null = null;
      meanwhile = () => {
        store.getState().changeMolecule3d("meanwhile", molecule().id, change);
        before = molecule();
      };
      try {
        await expect(addHydrogensAsChosen(store, p, { forms, charges: new Map() })).rejects.toThrow(why);
      } finally {
        meanwhile = null;
      }
      expect(molecule()).toBe(before);
    }
  });

  it("is given its hydrogens where an atom moved by less than any file writes while they were placed", async () => {
    const { store, molecule } = editor(glycine);
    const p = protonationOf(molecule(), null)!;
    const forms = [p.sites[0].forms.findIndex((f) => f.name === "Carboxylic acid"), p.sites[1].forms.findIndex((f) => f.name === "Amine")];
    meanwhile = () => store.getState().changeMolecule3d("meanwhile", molecule().id, (m) => ({ ...m, atoms: m.atoms.map((a, i) => (i === 1 ? { ...a, x: a.x + 1e-6 } : a)) }));
    try {
      await addHydrogensAsChosen(store, p, { forms, charges: new Map() });
    } finally {
      meanwhile = null;
    }
    expect(molecule().atoms.filter((a) => a.el === "H")).toHaveLength(5);
  });
});

describe("a molecule whose file gives its rings as aromatic", () => {
  /** A ring of five atoms, its bonds aromatic (a molfile's bond type 4), as a file of imidazole - or, all carbons, of cyclopentadienyl - without its hydrogens gives it. */
  const ring = (els: string[]): Omit<Molecule3D, "id"> => ({
    atoms: els.map((el, k) => ({ el, x: 1.2 * Math.cos((2 * Math.PI * k) / 5), y: 1.2 * Math.sin((2 * Math.PI * k) / 5), z: 0 })),
    bonds: els.map((_, k) => ({ a1: k, a2: (k + 1) % 5, order: 4 })),
    at: { x: 0, y: 0 },
  });

  it("is drawn with single and double bonds, its hydrogens as many as its formula's - which nitrogen carries one waiting for the chemist", async () => {
    const { store, molecule } = editor(ring(["N", "C", "N", "C", "C"]));
    const p = protonationOf(molecule(), null)!;
    expect(p.aromatic).toBe(true);
    expect(p.sites.map((s) => [s.kind, s.forms.map((f) => `${f.name}: ${f.where}`)])).toEqual([["azole", ["Imidazolium: H on atom 1, H on atom 3", "Imidazole: H on atom 1", "Imidazole: H on atom 3", "Imidazolate: no H"]]]);
    expect(p.start).toEqual([null]);
    await addHydrogensAsChosen(store, p, { forms: [1], charges: new Map() });
    const m = molecule();
    // (C3H4N2: an N-H and three C-H)
    expect(m.atoms.filter((a) => a.el === "H")).toHaveLength(4);
    expect(m.bonds.slice(0, 5).map((b) => b.order).sort()).toEqual([1, 1, 1, 2, 2]);
  });

  it("is not given hydrogens where its aromatic bonds cannot be drawn with single and double ones, and says where", async () => {
    const { store, molecule } = editor(ring(["C", "C", "C", "C", "C"]));
    const p = protonationOf(molecule(), null)!;
    expect(p.why).toMatch(/^Atom \d cannot be drawn with single and double bonds as its aromatic bonds are: nothing can be added\.$/);
    expect(protonatedSpecies(p, { forms: p.start, charges: new Map() })).toEqual({ why: p.why });
    const before = molecule();
    await expect(addHydrogensAsChosen(store, p, { forms: p.start, charges: new Map() })).rejects.toThrow(p.why!);
    expect(molecule()).toBe(before);
  });
});

describe("a molecule bonded to a metal", () => {
  /** Methylamine on zinc, or methoxide on iron: their bonds to the metal the metal's. */
  const onMetal = (metal: string, el: string, charge = 0): Omit<Molecule3D, "id"> => ({
    atoms: [
      { el: metal, x: 0, y: 0, z: 0 },
      { el, x: 2.1, y: 0, z: 0, ...(charge ? { charge } : {}) },
      { el: "C", x: 3.5, y: 0.3, z: 0 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 1 },
    ],
    at: { x: 0, y: 0 },
    bondOrders: "estimated",
  });

  it("an amine on it given an amine's hydrogens where its bond is chosen dative - not an amido's", async () => {
    const { store, molecule } = editor(onMetal("Zn", "N"));
    const p = protonationOf(molecule(), null)!;
    expect(p.sites.map((s) => s.forms.map((f) => `${f.name}: ${f.where}`))).toEqual([["Covalent bond to Zn: H on atom 2", "Dative bond to Zn: 2 H on atom 2"]]);
    expect(p.start).toEqual([null]);
    await addHydrogensAsChosen(store, p, { forms: [1], charges: new Map() });
    const m = molecule();
    const on = (i: number) => m.bonds.filter((b) => (b.a1 === i && m.atoms[b.a2].el === "H") || (b.a2 === i && m.atoms[b.a1].el === "H")).length;
    expect([on(0), on(1), on(2)]).toEqual([0, 2, 3]);
  });

  it("a methanethiolate and a hydroxide between two metals: asked, none added unasked; the hydroxide's one hydrogen away from both", async () => {
    const between = (metal: string, el: string, far: number, carbon: boolean): Omit<Molecule3D, "id"> => ({
      atoms: [
        { el, x: 0, y: 0, z: 0 },
        { el: metal, x: far * Math.cos(0.9), y: far * Math.sin(0.9), z: 0 },
        { el: metal, x: far * Math.cos(0.9), y: -far * Math.sin(0.9), z: 0 },
        ...(carbon ? [{ el: "C", x: -1.0, y: 0, z: 1.5 }] : []),
      ],
      bonds: [...(carbon ? [1, 2, 3] : [1, 2])].map((a2) => ({ a1: 0, a2, order: 1 })),
      at: { x: 0, y: 0 },
      bondOrders: "estimated",
    });
    const thiolate = editor(between("Zn", "S", 2.35, true));
    const p = protonationOf(thiolate.molecule(), null)!;
    expect([p.start, p.sites[0].title, p.sites[0].forms.map((f) => f.where)]).toEqual([[null], "Bond to Zn", ["no H", "H on atom 1"]]);
    await expect(addHydrogensAsChosen(thiolate.store, p, { forms: p.start, charges: new Map() })).rejects.toThrow("Choose how each site is protonated.");
    await addHydrogensAsChosen(thiolate.store, p, { forms: [0], charges: new Map() });
    expect(thiolate.molecule().bonds.filter((b) => b.a2 > 3).map((b) => b.a1)).toEqual([3, 3, 3]);
    const hydroxide = editor(between("Cu", "O", 1.95, false));
    const q = protonationOf(hydroxide.molecule(), null)!;
    expect([q.start, q.sites[0].forms.map((f) => f.where)]).toEqual([[null], ["no H", "H on atom 1", "2 H on atom 1"]]);
    await addHydrogensAsChosen(hydroxide.store, q, { forms: [1], charges: new Map() });
    const m = hydroxide.molecule();
    expect(m.atoms.length).toBe(4);
    expect(m.atoms[3].x).toBeLessThan(m.atoms[0].x);
    // (with its hydrogen in the file there is nothing to add)
    expect(protonationOf(m, null)).toBeNull();
  });

  it("an amine that lends it a pair: covalent chosen, a single bond and an amido's hydrogens - one undo step", async () => {
    const lent = onMetal("Zn", "N");
    lent.bonds[0] = { a1: 1, a2: 0, order: 9 };
    for (const [form, order, hs] of [[0, 1, 1], [1, 9, 2]] as const) {
      const { doc, store, molecule } = editor(lent);
      const before = JSON.stringify(molecule());
      const p = protonationOf(molecule(), null)!;
      expect([p.start, p.sites[0].now]).toEqual([[null], 1]);
      await addHydrogensAsChosen(store, p, { forms: [form], charges: new Map() });
      const m = molecule();
      expect(m.bonds.find((b) => [b.a1, b.a2].every((i) => i < 2))!.order).toBe(order);
      expect(m.bonds.filter((b) => [b.a1, b.a2].includes(1) && [b.a1, b.a2].some((i) => m.atoms[i].el === "H")).length).toBe(hs);
      doc.undo();
      expect(JSON.stringify(molecule())).toBe(before);
    }
  });

  it("carbons that lend it a pair, however their orders were given: a double bond's and a ring's with their hydrogens, carbon monoxide's, a carbene's and a phenyl's with none", () => {
    const hydrogens = (m: Omit<Molecule3D, "id">) => {
      const p = protonationOf(editor(m).molecule(), null)!;
      const r = protonated(p.part.atoms, p.part.bonds, p.sites, { forms: p.sites.map((s) => s.now), charges: new Map() });
      return "why" in r ? r.why : r.hydrogens.join(" ");
    };
    const mol = (atoms: string, bonds: string, orders: readonly number[]): Omit<Molecule3D, "id"> => {
      const f = byLengths(atoms, bonds);
      return { atoms: f.atoms, bonds: f.bonds.map((b, k) => ({ ...b, order: orders[k] })), at: { x: 0, y: 0 }, bondOrders: "estimated" };
    };
    expect(hydrogens(mol("C C Pt", "1-2:1.40 1-3:2.15 2-3:2.15", [2, 9, 9]))).toBe("2 2 0");
    // (benzene by two of its carbons, neither beside the other by a double bond; phenyl by its one, its bonds aromatic or not)
    const benzene = "1-2:1.40 2-3:1.40 3-4:1.40 4-5:1.40 5-6:1.40 6-1:1.40";
    expect(hydrogens(mol("C C C C C C Pt", `${benzene} 1-7:2.15 2-7:2.15`, [1, 2, 1, 2, 1, 2, 9, 9]))).toBe("1 1 1 1 1 1 0");
    expect(hydrogens(mol("C C C C C C Pt", `${benzene} 1-7:2.0`, [1, 2, 1, 2, 1, 2, 9]))).toBe("0 1 1 1 1 1 0");
    expect(hydrogens(mol("C C C C C C Pt", `${benzene} 1-7:2.0`, [4, 4, 4, 4, 4, 4, 9]))).toBe("0 1 1 1 1 1 0");
    expect(hydrogens(mol("C O Fe", "1-2:1.15 1-3:1.80", [2, 9]))).toBe("0 0 0");
    expect(hydrogens(mol("C O Fe", "1-2:1.15 1-3:1.80", [3, 9]))).toBe("0 0 0");
    expect(hydrogens(mol("C N C C N Ag", "1-2:1.36 2-3:1.39 3-4:1.34 4-5:1.39 5-1:1.36 1-6:2.08", [1, 1, 2, 1, 1, 9]))).toBe("0 1 1 1 1 0");
    expect(hydrogens(mol("C O Ni", "1-2:1.32 1-3:1.95 2-3:1.90", [2, 9, 9]))).toBe("2 0 0");
    // (the metal's bond written from the metal)
    const from = (f: Omit<Molecule3D, "id">) => ({ ...f, bonds: f.bonds.map((b) => (b.order === 9 ? { ...b, a1: b.a2, a2: b.a1 } : b)) });
    expect(hydrogens(from(mol("C O Fe", "1-2:1.15 1-3:1.80", [2, 9])))).toBe("0 0 0");
    expect(hydrogens(from(mol("C C Pt", "1-2:1.40 1-3:2.15 2-3:2.15", [2, 9, 9])))).toBe("2 2 0");
    // (a methyl whose charge, or unpaired electron, is written: what that leaves it)
    const methyl = mol("C Zn", "1-2:1.95", [9]);
    for (const has of [{ charge: -1 }, { radical: "doublet" as const }]) expect(hydrogens({ ...methyl, atoms: methyl.atoms.map((a, i) => (i ? a : { ...a, ...has })) }), JSON.stringify(has)).toBe("3 0");
  });

  it("phenylpyridine on iridium, its orders from a SMILES: eight hydrogens, none on the carbon that the metal holds", async () => {
    // (the phenyl's C1-C6, C2 on the metal and C6 as near the pyridine; the pyridine's C7, N8 and C9-C12)
    const six = Array.from({ length: 6 }, (_, k) => ({ x: 1.39 * Math.cos((k * Math.PI) / 3), y: 1.39 * Math.sin((k * Math.PI) / 3), z: 0 }));
    const round = [0, 1, 2, 3, 4, 5].map((k) => [k, (k + 1) % 6]);
    const phenylpyridine: Omit<Molecule3D, "id"> = {
      atoms: [...six.map((p) => ({ el: "C", ...p })), ...six.map((p, k) => ({ el: k === 1 ? "N" : "C", ...p, x: 4.25 - p.x })), { el: "Ir", x: 2.05, y: 2.6, z: 0 }],
      bonds: [...round, ...round.map(([a, b]) => [a + 6, b + 6]), [0, 6], [1, 12], [7, 12]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
      at: { x: 0, y: 0 },
      bondOrders: "unknown",
    };
    for (const smiles of ["[Ir+3].[c-]1ccccc1-c1ccccn1", "c1ccc(nc1)-c1cccc[c-]1.[Ir+3]"]) {
      const { store, molecule } = editor(phenylpyridine);
      expect(await ordersFromSmiles(store, molecule().id, null, smiles), smiles).toBeNull();
      const p = protonationOf(molecule(), null)!;
      await addHydrogensAsChosen(store, p, { forms: p.start, charges: new Map() });
      const m = molecule();
      const on = (i: number) => m.bonds.filter((b) => [b.a1, b.a2].includes(i) && [b.a1, b.a2].some((k) => m.atoms[k].el === "H")).length;
      expect(Array.from({ length: 13 }, (_, i) => on(i)), smiles).toEqual([0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0]);
      expect(m.atoms.map((a) => a.charge ?? 0).filter(Boolean), smiles).toEqual([-1, 3]);
    }
  });

  it("an atom charged as its bonds leave no room for: its own charge still among those offered, as the card shows it", () => {
    // (an ether's oxygen drawn with a charge of -1, as a file may give it)
    const { molecule } = editor({
      atoms: [
        { el: "C", x: 0, y: 0, z: 0 },
        { el: "O", x: 1.4, y: 0, z: 0, charge: -1 },
        { el: "C", x: 2.1, y: 1.2, z: 0 },
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 1 },
      ],
      at: { x: 0, y: 0 },
    });
    expect(protonationOf(molecule(), null)!.others).toEqual([{ atom: 1, label: "Oxygen, atom 2", charges: [-1, 0, 1], now: -1 }]);
  });

  it("an oxygen on it charged as it is drawn, offered the charges its other bonds leave room for", () => {
    const { molecule } = editor(onMetal("Fe", "O", -1));
    const p = protonationOf(molecule(), null)!;
    expect(p.others).toEqual([{ atom: 1, label: "Oxygen, atom 2", charges: [-1, 0, 1], now: -1 }]);
  });
});

// A component made up for the test, written as the dictionary's files are:
// a glycine-like residue whose OXT, HXT and H2 leave as it bonds to
// another, with each atom's place in its ideal shape.
const ZZG = readComponent(`data_ZZG
_chem_comp.id ZZG
loop_
_chem_comp_atom.comp_id
_chem_comp_atom.atom_id
_chem_comp_atom.type_symbol
_chem_comp_atom.charge
_chem_comp_atom.pdbx_leaving_atom_flag
_chem_comp_atom.pdbx_model_Cartn_x_ideal
_chem_comp_atom.pdbx_model_Cartn_y_ideal
_chem_comp_atom.pdbx_model_Cartn_z_ideal
ZZG N   N 0 N  1.931  0.090 -0.034
ZZG CA  C 0 N  0.761 -0.799 -0.008
ZZG C   C 0 N -0.498  0.029 -0.005
ZZG O   O 0 N -0.429  1.235 -0.023
ZZG OXT O 0 Y -1.697 -0.574  0.018
ZZG H   H 0 N  1.910  0.738  0.738
ZZG H2  H 0 Y  1.877  0.659 -0.864
ZZG HA2 H 0 N  0.783 -1.420  0.888
ZZG HA3 H 0 N  0.788 -1.437 -0.891
ZZG HXT H 0 Y -2.507 -0.042  0.020
loop_
_chem_comp_bond.comp_id
_chem_comp_bond.atom_id_1
_chem_comp_bond.atom_id_2
_chem_comp_bond.value_order
ZZG N   CA  SING
ZZG N   H   SING
ZZG N   H2  SING
ZZG CA  C   SING
ZZG CA  HA2 SING
ZZG CA  HA3 SING
ZZG C   O   DOUB
ZZG C   OXT SING
ZZG OXT HXT SING
`)!;
const at = (name: string) => ZZG.atoms.find((a) => a.name === name)!.at!;

/** A PDB entry of the residue alone, as a ligand, its heavy atoms where the component's ideal shape has them, its orders given from the CCD. */
function entryOf(names: string[], charges: Record<string, number> = {}): Omit<Molecule3D, "id"> {
  const atoms = names.map((name) => ({ el: name[0], ...at(name), ...(charges[name] ? { charge: charges[name] } : {}) }));
  const pairs: [string, string, number][] = [
    ["N", "CA", 1],
    ["CA", "C", 1],
    ["C", "O", 2],
    ["C", "OXT", 1],
  ];
  return {
    atoms,
    bonds: pairs.filter(([a, b]) => names.includes(a) && names.includes(b)).map(([a, b, order]) => ({ a1: names.indexOf(a), a2: names.indexOf(b), order })),
    at: { x: 0, y: 0 },
    bondOrders: "dictionary",
    ligandOrders: { 0: "dictionary" },
    biopolymer: { names, residueOf: names.map(() => 0), residues: [{ name: "ZZG", chain: "A", seq: 1, iCode: "", standard: false }], structure: [null] },
  };
}

describe("a PDB entry's ligand whose orders the CCD gave", () => {
  it("has every atom that was there where it was seen, given the CCD's hydrogens", async () => {
    looked = { components: new Map([["ZZG", ZZG]]), absent: [] };
    expect(await seenOff(entryOf(["N", "CA", "C", "O", "OXT"]), addHydrogensFromDictionary, 0)).toBeLessThan(1e-3);
  });

  it("starts as the CCD defines it, and is given the CCD's own hydrogens - by their names, where its shape puts them - as one undo step", async () => {
    const { doc, store, molecule } = editor(entryOf(["N", "CA", "C", "O", "OXT"]));
    looked = { components: new Map([["ZZG", ZZG]]), absent: [] };
    const p = protonationOf(molecule(), 0)!;
    expect(p.dictionary).toBe(true);
    expect(p.start.map((f, k) => p.sites[k].forms[f!].name)).toEqual(["Carboxylic acid", "Amine"]);
    const chosen = { forms: p.start, charges: new Map<number, number>() };
    expect(keptAsDictionary(p, chosen)).toBe(true);
    await addHydrogensFromDictionary(store, p);
    const m = molecule();
    expect(m.biopolymer!.names.slice(5)).toEqual(["H", "H2", "HA2", "HA3", "HXT"]);
    const hxt = m.atoms[m.biopolymer!.names.indexOf("HXT")];
    expect(Math.hypot(hxt.x - at("HXT").x, hxt.y - at("HXT").y, hxt.z - at("HXT").z)).toBeLessThan(1e-9);
    expect(m.hydrogensAdded).toEqual([{ by: "dictionary", atoms: [0, 1, 2, 3, 4] }]);
    expect(doc.history().undoLabel).toBe("add hydrogens");
    // (a form changed on the card: not the CCD's any more)
    expect(keptAsDictionary(p, { forms: [p.start[0] === 0 ? 1 : 0, p.start[1]], charges: new Map() })).toBe(false);
  });

  it("is not changed where an atom of its component is missing, and says which", async () => {
    const { store, molecule } = editor(entryOf(["N", "C", "O", "OXT"]));
    looked = { components: new Map([["ZZG", ZZG]]), absent: [] };
    const before = molecule();
    // (the part pointed at: its C, O and OXT, the N apart from them)
    const p = protonationOf(molecule(), 1)!;
    await expect(addHydrogensFromDictionary(store, p)).rejects.toThrow("CA of ZZG is not in the entry, so its hydrogens cannot all be given. Nothing was added.");
    expect(molecule()).toBe(before);
  });

  it("is not changed where the CCD's hydrogens do not fit its bonds and charges as drawn", async () => {
    // (its nitrogen charged, as the CCD's is not: room for three hydrogens, the CCD gives two)
    const { store, molecule } = editor(entryOf(["N", "CA", "C", "O", "OXT"], { N: 1 }));
    looked = { components: new Map([["ZZG", ZZG]]), absent: [] };
    const before = molecule();
    const p = protonationOf(molecule(), 0)!;
    await expect(addHydrogensFromDictionary(store, p)).rejects.toThrow("The CCD's hydrogens do not fit N as its bonds are drawn: nothing was added.");
    expect(molecule()).toBe(before);
  });
});

describe("a PDB entry's ligand bonded to a metal ion of its own residue", () => {
  it("keeps the hydrogen on the atom the metal is bonded to: that bond is the metal's, in place of no hydrogen", async () => {
    // (a zinc ion bonded to ZZG's OXT: its HXT, which leaves as the residue bonds to another, stays)
    const ligand = entryOf(["N", "CA", "C", "O", "OXT"]);
    const oxt = at("OXT");
    const bp = ligand.biopolymer!;
    const { store, molecule } = editor({
      ...ligand,
      atoms: [...ligand.atoms, { el: "Zn", x: oxt.x - 2, y: oxt.y, z: oxt.z }],
      bonds: [...ligand.bonds, { a1: 4, a2: 5, order: 1 }],
      ligandOrders: { 0: "dictionary", 1: "dictionary" },
      biopolymer: { ...bp, names: [...bp.names, "ZN"], residueOf: [...bp.residueOf, 1], residues: [...bp.residues, { name: "ZN", chain: "A", seq: 2, iCode: "", standard: false }], structure: [null, null] },
    });
    const zn = readComponent(`data_ZN
_chem_comp.id ZN
loop_
_chem_comp_atom.comp_id
_chem_comp_atom.atom_id
_chem_comp_atom.type_symbol
_chem_comp_atom.charge
_chem_comp_atom.pdbx_leaving_atom_flag
_chem_comp_atom.pdbx_model_Cartn_x_ideal
_chem_comp_atom.pdbx_model_Cartn_y_ideal
_chem_comp_atom.pdbx_model_Cartn_z_ideal
ZN ZN ZN 2 N 0.000 0.000 0.000
`)!;
    looked = { components: new Map([["ZZG", ZZG], ["ZN", zn]]), absent: [] };
    const p = protonationOf(molecule(), 0)!;
    await addHydrogensFromDictionary(store, p);
    expect(molecule().biopolymer!.names.slice(6)).toEqual(["H", "H2", "HA2", "HA3", "HXT"]);
  });

  it("carbon monoxide on an iron, its orders from the CCD or a SMILES: no hydrogen, as the CCD has it, fits the carbon that lends its pair", async () => {
    const component = (id: string, atoms: string[], bonds = "") =>
      readComponent(`data_${id}
_chem_comp.id ${id}
loop_
_chem_comp_atom.comp_id
_chem_comp_atom.atom_id
_chem_comp_atom.type_symbol
_chem_comp_atom.charge
_chem_comp_atom.pdbx_leaving_atom_flag
_chem_comp_atom.pdbx_model_Cartn_x_ideal
_chem_comp_atom.pdbx_model_Cartn_y_ideal
_chem_comp_atom.pdbx_model_Cartn_z_ideal
${atoms.map((a) => `${id} ${a}\n`).join("")}${bonds}`)!;
    looked = {
      components: new Map([
        ["ZZM", component("ZZM", ["C C 0 N 0.000 0.000 0.000", "O O 0 N 1.150 0.000 0.000"], "loop_\n_chem_comp_bond.comp_id\n_chem_comp_bond.atom_id_1\n_chem_comp_bond.atom_id_2\n_chem_comp_bond.value_order\nZZM C O DOUB\n")],
        ["FE", component("FE", ["FE FE 2 N 0.000 0.000 0.000"])],
      ]),
      absent: [],
    };
    const residue = (name: string, seq: number) => ({ name, chain: "A", seq, iCode: "", standard: false });
    for (const from of ["dictionary", "assigned"] as const) {
      const { doc, store, molecule } = editor({
        atoms: [{ el: "C", x: 0, y: 0, z: 0, ...(from === "assigned" ? { valence: 2 } : {}) }, { el: "O", x: 1.15, y: 0, z: 0 }, { el: "Fe", x: -1.8, y: 0, z: 0, charge: 2 }],
        bonds: [{ a1: 0, a2: 1, order: 2 }, { a1: 0, a2: 2, order: 9 }],
        at: { x: 0, y: 0 },
        bondOrders: from,
        ligandOrders: { 0: from, 1: from },
        biopolymer: { names: ["C", "O", "FE"], residueOf: [0, 0, 1], residues: [residue("ZZM", 1), residue("FE", 2)], structure: [null, null] },
      });
      const p = protonationOf(molecule(), 0)!;
      expect(p.by, from).toBe(from);
      await addHydrogensFromDictionary(store, p);
      expect([molecule().atoms.length, doc.history().undoLabel], from).toEqual([3, "add hydrogens"]);
    }
  });
});

/**
 * A PDB entry of a chain of two residues and a ligand bonded to the second's side chain: `side`, the side chain, and `ligand`, each
 * atom's name (its element its first letter, or as given), place and bonds back to atoms named before it ("C1=1.5" by name and order).
 */
function boundEntry(side: [string, [number, number, number], string][], ligand: [string, [number, number, number], string][], el: Record<string, string> = {}): Omit<Molecule3D, "id"> {
  const rows = [["CA", [0, 0, 0], ""], ["CA", [3.8, 0, 0], ""], ...side, ...ligand] as [string, [number, number, number], string][];
  const names = rows.map(([name]) => name);
  return {
    atoms: rows.map(([name, [x, y, z]]) => ({ el: el[name] ?? name[0], x, y, z })),
    bonds: rows.flatMap(([, , to], i) => to.split(" ").filter(Boolean).map((t) => ({ a1: names.lastIndexOf(t.replace(/[=:]$/, ""), i - 1), a2: i, order: t.endsWith("=") ? 2 : t.endsWith(":") ? 4 : 1 }))),
    at: { x: 0, y: 0 },
    bondOrders: "assigned",
    biopolymer: {
      names,
      residueOf: rows.map((_, i) => (i < 2 ? i : i < 2 + side.length ? 1 : 2)),
      residues: [
        { name: "GLY", chain: "A", seq: 1, iCode: "", standard: true },
        { name: "ASN", chain: "A", seq: 2, iCode: "", standard: true },
        { name: "LIG", chain: "A", seq: 101, iCode: "", standard: false },
      ],
      structure: [null, null, null],
    },
  };
}
/** An asparagine's side chain, its amide's nitrogen at the origin's height: C=O 1.23 angstroms, as the entry gives it - no orders. */
const asparagine: [string, [number, number, number], string][] = [["CB", [4.3, 1.45, 0], "CA"], ["CG", [5.8, 1.5, 0], "CB"], ["OD1", [6.45, 0.46, 0], "CG"], ["ND2", [6.4, 2.7, 0], "CG"]];

describe("a PDB entry's ligand bonded to a residue of a chain", () => {
  /** What the card would add to it: each of its atoms' hydrogens, by name, those with none left out; its sites; its charge and spin. */
  const adds = async (m: Omit<Molecule3D, "id">, atom = "C1") => {
    const { store, molecule } = editor(m);
    const p = protonationOf(molecule(), m.biopolymer!.names.indexOf(atom))!;
    const chosen = { forms: p.sites.map((s, k) => p.start[k] ?? s.now ?? 0), charges: new Map<number, number>() };
    const species = protonatedSpecies(p, chosen);
    if ("why" in species) return { p, why: species.why, refused: await addHydrogensAsChosen(store, p, chosen).then(() => null, (e: Error) => e.message), same: molecule().atoms.length === m.atoms.length };
    await addHydrogensAsChosen(store, p, chosen);
    const now = molecule();
    const hydrogens: Record<string, number> = {};
    for (const b of now.bonds) if (now.atoms[b.a2].el === "H") hydrogens[now.biopolymer!.names[b.a1]] = (hydrogens[now.biopolymer!.names[b.a1]] ?? 0) + 1;
    return { p, species, hydrogens, sites: p.sites.map((s) => `${s.kind} ${s.changing.map((k) => p.labels[k]).join(" ")}`), now };
  };
  /** A sugar's ring (its C1 to C5 and O5 alone: 2-aminotetrahydropyran's) on an asparagine's nitrogen. */
  const sugar = (side = asparagine) =>
    boundEntry(side, [["C1", [7.8, 2.9, 0], "ND2"], ["C2", [8.4, 4.2, 0.4], "C1"], ["C3", [9.9, 4.2, 0.1], "C2"], ["C4", [10.5, 2.9, 0.5], "C3"], ["C5", [9.8, 1.8, -0.2], "C4"], ["O5", [8.4, 1.8, 0.1], "C5 C1"]]);

  it("a sugar on an asparagine: one hydrogen on the carbon that holds the bond, none on the chain's atoms, no unpaired electron", async () => {
    const entry = sugar();
    const got = await adds(entry);
    expect(got.hydrogens).toEqual({ C1: 1, C2: 2, C3: 2, C4: 2, C5: 2 });
    expect(got.species).toEqual({ charge: 0, multiplicity: 1 });
    // (the chain as it was: its atoms, its bonds and their orders)
    expect(got.now!.atoms.slice(0, 6)).toEqual(entry.atoms.slice(0, 6));
    expect(got.now!.bonds.slice(0, entry.bonds.length)).toEqual(entry.bonds);
  });

  it("no hydrogen is put where an atom the ligand is bonded to stands, nor on one, nor in the way of the chain's others", async () => {
    asked.length = 0;
    const { now } = await adds(sugar());
    const [atoms, bonds, hydrogens, others] = asked[0];
    expect(atoms.map((a) => a.el).join("")).toBe("CCCCCONC");
    expect(hydrogens).toEqual([1, 2, 2, 2, 2, 0, 0, 0]);
    expect(bonds).toHaveLength(8);
    // (the chain's CA, CB and O of that residue; the CA of the one before is too far to matter)
    expect(others!.map((a) => a.el).join("")).toBe("CCO");
    // (the angle at C1 between its hydrogen and the nitrogen that holds it: about a tetrahedron's, though the chain's bond is not the ligand's own)
    const { atoms: all, bonds: its } = now!;
    const c1 = all.findIndex((_, i) => now!.biopolymer!.names[i] === "C1");
    const h = all[its.find((b) => b.a1 === c1 && all[b.a2].el === "H")!.a2];
    const n = all[5];
    const [u, v] = [h, n].map((q) => [q.x - all[c1].x, q.y - all[c1].y, q.z - all[c1].z]);
    const angle = (Math.acos((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI;
    expect(angle).toBeGreaterThan(95);
    expect(angle).toBeLessThan(125);
  });

  it("an ester's oxygen on a residue's carbon: no hydrogen, and no alcohol; an acid's bonded there no acid any more", async () => {
    // (methanol's oxygen on a carbonyl: a methyl ester)
    const got = await adds(boundEntry([["CB", [4.3, 1.45, 0], "CA"], ["CG", [5.8, 1.5, 0], "CB"], ["OD1", [6.45, 0.46, 0], "CG"]], [["O1", [6.4, 2.7, 0], "CG"], ["C1", [7.8, 2.8, 0], "O1"]]));
    expect(got.hydrogens).toEqual({ C1: 3 });
    // (acetate on a serine's CB: its other oxygen alone is left, and it is C=O)
    const acid = await adds(boundEntry([["CB", [4.3, 1.45, 0], "CA"]], [["O1", [5.7, 1.6, 0], "CB"], ["C1", [6.4, 2.8, 0], "O1"], ["O2", [5.8, 3.9, 0], "C1="], ["C2", [7.9, 2.7, 0], "C1"]]));
    expect(acid.sites).toEqual([]);
    expect(acid.hydrogens).toEqual({ C2: 3 });
  });

  it("a nitrogen on a chain's carbonyl is an amide's, one on a chain's CH2 an amine's", async () => {
    // (methylamine on CG, whose C=O the entry gives no order; and on CB, no oxygen there)
    const amide = await adds(boundEntry(asparagine.slice(0, 3), [["N1", [6.4, 2.7, 0], "CG"], ["C1", [7.8, 2.8, 0], "N1"]]));
    expect(amide.sites).toEqual([]);
    expect(amide.hydrogens).toEqual({ N1: 1, C1: 3 });
    const amine = await adds(boundEntry(asparagine.slice(0, 1), [["N1", [5.8, 1.5, 0], "CB"], ["C1", [6.4, 2.8, 0], "N1"]]));
    expect(amine.sites).toEqual(["amine N1"]);
    expect(amine.hydrogens).toEqual({ N1: 1, C1: 3 });
    // (a long C-O there, an alcohol's 1.43 angstroms: no amide)
    const long = boundEntry(asparagine.slice(0, 3), [["N1", [6.4, 2.7, 0], "CG"], ["C1", [7.8, 2.8, 0], "N1"]]);
    long.atoms[4] = { ...long.atoms[4], x: 5.8, y: 0.07 };
    expect((await adds(long)).sites).toEqual(["amine N1"]);
    // (a short one of a carbon with four neighbours, and an ether's: neither is a C=O)
    const held = (more: [string, [number, number, number], string]) => boundEntry([...asparagine.slice(0, 3), more], [["N1", [6.4, 2.7, 0], "CG"], ["C1", [7.8, 2.8, 0], "N1"]]);
    for (const more of [["CD", [5.9, 1.4, 1.5], "CG"], ["CE", [7.8, 0.4, 0], "OD1"]] as [string, [number, number, number], string][]) expect((await adds(held(more))).sites, more[0]).toEqual(["amine N1"]);
    // (the chain keeps the orders it had: the C=O is for the count alone)
    expect(amide.now!.bonds.slice(0, 3).map((b) => b.order)).toEqual([1, 1, 1]);
  });

  it("a chain's orders that are known are gone by: an acid's one C=O, whatever the length of its other C-O", async () => {
    asked.length = 0;
    // (methylamine on a carboxylate's carbon, both its C-O 1.25 angstroms or so, the second given as the double one)
    const { p } = await adds(boundEntry([["CB", [4.3, 1.45, 0], "CA"], ["CG", [5.8, 1.5, 0], "CB"], ["OD1", [6.45, 0.46, 0], "CG"]], [["N1", [6.4, 2.7, 0], "CG"], ["C1", [7.8, 2.8, 0], "N1"]]));
    expect(p.sites).toEqual([]);
    const two = boundEntry([["CG", [5.8, 1.5, 0], ""], ["OD1", [6.45, 0.46, 0], "CG"], ["OD2", [4.6, 1.3, 0], "CG="]], [["N1", [6.4, 2.7, 0], "CG"], ["C1", [7.8, 2.8, 0], "N1"]]);
    expect((await adds(two)).sites).toEqual([]);
    expect(asked.map(([, bonds]) => bonds.filter((b) => b.order === 2).length)).toEqual([1, 1]);
  });

  it("a hydrogen bond to the chain takes no hydrogen's place", async () => {
    const entry = boundEntry([["CB", [4.3, 1.45, 0], "CA"], ["OG", [5.7, 1.6, 0], "CB"]], [["O1", [8.4, 1.7, 0], ""], ["C1", [9.1, 2.9, 0], "O1"]]);
    entry.bonds.push({ a1: 3, a2: 4, order: 10 });
    const got = await adds(entry);
    expect(got.hydrogens).toEqual({ O1: 1, C1: 3 });
    expect(got.p.out).toEqual([]);
  });

  it("is not given hydrogens where the atom that holds it moved while they were being placed", async () => {
    const { store, molecule } = editor(sugar());
    const p = protonationOf(molecule(), 6)!;
    meanwhile = () => store.getState().changeMolecule3d("meanwhile", molecule().id, (m) => ({ ...m, atoms: m.atoms.map((a, i) => (i === 5 ? { ...a, z: a.z + 0.4 } : a)) }));
    try {
      await expect(addHydrogensAsChosen(store, p, { forms: [], charges: new Map() })).rejects.toThrow(/changed while this was open/);
    } finally {
      meanwhile = null;
    }
    expect(molecule().atoms.some((a) => a.el === "H")).toBe(false);
  });

  it("a carbon that would have five bonds with the one to the chain: said, by its name and the residue's, and nothing added", async () => {
    // (acetaldehyde drawn as it was before a residue's CB took hold of its carbon)
    const entry = boundEntry([["CB", [4.3, 1.45, 0], "CA"], ["OG", [5.7, 1.6, 0], "CB"]], [["C1", [6.4, 2.8, 0], "OG"], ["O1", [5.8, 3.9, 0], "C1="], ["C2", [7.9, 2.7, 0], "C1"], ["C3", [8.4, 4.1, 0], "C2 C1"]]);
    const why = "C1 has 5 bonds with the one to OG of ASN 2 (A), and can have 4 with no charge. Its bond orders or its charge must be those of the bound ligand.";
    expect(await adds(entry)).toMatchObject({ why, refused: why, same: true });
    // (a hemiketal, as it is when bound)
    const bound = { ...entry, bonds: entry.bonds.map((b) => ({ ...b, order: 1 })) };
    expect((await adds(bound)).hydrogens).toEqual({ O1: 1, C2: 2, C3: 2 });
  });

  it("a nitrogen with four bonds, one of them to the chain: once it is charged", async () => {
    const { store, molecule } = editor(boundEntry([["CB", [4.3, 1.45, 0], "CA"]], [["N1", [5.8, 1.5, 0], "CB"], ["C1", [6.4, 2.8, 0], "N1"], ["C2", [6.4, 0.8, 1.1], "N1"], ["C3", [6.4, 0.8, -1.1], "N1"]]));
    const p = protonationOf(molecule(), 3)!;
    expect(protonatedSpecies(p, { forms: [], charges: new Map() })).toMatchObject({ why: expect.stringMatching(/^N1 has 4 bonds with the one to CB of ASN 2 \(A\), and can have 3 with no charge\./) });
    expect(p.others).toEqual([{ atom: 0, label: "Atom N1", charges: [0, 1], now: 0 }]);
    const charged = { forms: [], charges: new Map([[0, 1]]) };
    expect(protonatedSpecies(p, charged)).toEqual({ charge: 1, multiplicity: 1 });
    await addHydrogensAsChosen(store, p, charged);
    expect(molecule().atoms.filter((a) => a.el === "H")).toHaveLength(9);
  });

  it("a ring aromatic in its file, one of its atoms on the chain", async () => {
    // (benzene on an oxygen of the chain: five hydrogens)
    const ring = [0, 1, 2, 3, 4, 5].map((k): [string, [number, number, number], string] => [`C${k + 1}`, [7.1 + 1.39 * Math.cos((k * Math.PI) / 3 + Math.PI), 1.6 + 1.39 * Math.sin((k * Math.PI) / 3 + Math.PI), 0], [k ? `C${k}:` : "OG", k === 5 ? "C1:" : ""].join(" ")]);
    const got = await adds(boundEntry([["CB", [4.3, 1.45, 0], "CA"], ["OG", [4.4, 1.6, 1.3], "CB"]], ring));
    expect(got.hydrogens).toEqual({ C2: 1, C3: 1, C4: 1, C5: 1, C6: 1 });
    expect(got.species).toEqual({ charge: 0, multiplicity: 1 });
    // (and an ethyl on a ring of the chain's, aromatic there: that ring is not drawn anew)
    const chain: [string, [number, number, number], string][] = [["CG", [4.3, 1.45, 0], "CA"], ["CD1", [5.0, 2.6, 0], "CG:"], ["NE1", [6.3, 2.2, 0], "CD1:"], ["CE2", [6.3, 0.9, 0], "NE1:"], ["CD2", [5.0, 0.4, 0], "CE2: CG:"]];
    const ethyl = await adds(boundEntry(chain, [["C1", [7.5, 3.0, 0], "NE1"], ["C2", [8.8, 2.2, 0], "C1"]]));
    expect(ethyl.hydrogens).toEqual({ C1: 2, C2: 3 });
    expect(ethyl.p.aromatic).toBe(false);
  });

  it("a metal of the ligand held by the chain: a lent pair, no hydrogen's place and no unpaired electron", async () => {
    // (ammonia on a zinc that a histidine's nitrogen holds)
    const entry = boundEntry([["CB", [4.3, 1.45, 0], "CA"], ["NE2", [5.8, 1.5, 0], "CB"]], [["ZN", [7.8, 1.6, 0], "NE2"], ["N1", [9.8, 1.7, 0], "ZN"]], { ZN: "Zn" });
    entry.atoms[4] = { ...entry.atoms[4], charge: 2 };
    entry.bonds = entry.bonds.map((b) => (b.a2 === 5 ? { a1: 5, a2: 4, order: 9 } : b));
    const { molecule } = editor(entry);
    const p = protonationOf(molecule(), 5)!;
    expect(protonatedSpecies(p, { forms: p.sites.map((s) => s.forms.findIndex((f) => f.name.startsWith("Dative"))), charges: new Map() })).toEqual({ charge: 2, multiplicity: 1 });
  });

  it("is not changed where its bond to the chain went while the card was open", async () => {
    for (const change of [
      (m: Molecule3D) => ({ ...m, bonds: m.bonds.filter((b) => !(b.a1 === 5 && b.a2 === 6)) }),
      (m: Molecule3D) => ({ ...m, bonds: [...m.bonds, { a1: 2, a2: 8, order: 1 }] }),
      (m: Molecule3D) => ({ ...m, bonds: m.bonds.map((b) => (b.a1 === 5 && b.a2 === 6 ? { ...b, order: 2 } : b)) }),
    ]) {
      const { store, molecule } = editor(sugar());
      const p = protonationOf(molecule(), 6)!;
      store.getState().changeMolecule3d("meanwhile", molecule().id, change);
      const before = molecule();
      await expect(addHydrogensAsChosen(store, p, { forms: [], charges: new Map() })).rejects.toThrow(/changed while this was open/);
      expect(molecule()).toBe(before);
    }
  });
});

describe("what a workspace file keeps of it", () => {
  it("the hydrogens added, and where a ligand's orders came from", () => {
    const m = { ...entryOf(["N", "CA", "C", "O", "OXT"]), hydrogensAdded: [{ by: "dictionary" as const, atoms: [0, 1, 2, 3, 4] }] };
    const read = readCarried3D(JSON.parse(JSON.stringify(m)))!;
    expect(read.hydrogensAdded).toEqual([{ by: "dictionary", atoms: [0, 1, 2, 3, 4] }]);
    expect(read.ligandOrders).toEqual({ 0: "dictionary" });
    // (what does not read as either: left out)
    expect(readCarried3D({ ...JSON.parse(JSON.stringify(m)), hydrogensAdded: [{ by: "guessed", atoms: [0] }], ligandOrders: { 9: "dictionary" } })!.hydrogensAdded).toBeUndefined();
  });
});
