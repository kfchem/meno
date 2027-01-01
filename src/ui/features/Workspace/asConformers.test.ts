import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { constitutionKey } from "../../../lib/chem/identity";
import { forgetIdentities, IN_PLACE_MOST, useIdentitiesAnswered } from "./chem/identityOff";
import { forgetStereo, type Asker } from "./workflow/configurations";
import { connectStoreToDocument, createEditorStore } from "./store";
import * as ops from "./document";
import { createWorkspaceDocument } from "./document";
import { readStructures } from "../../../lib/io/structures";
import { conformersOffered, framesAlike, joinable, joined, joinKnownNot, joinOffered, notOneCompound, oneCompound, sameAtomsInOrder } from "./utils/asConformers";
import { lowestFrame } from "./utils/barsAbove";
import { setEntries } from "./workflow/entries";
import { runMeno } from "./workflow/meno";
import { copiesMeasured, measuredOf, withCopiesKnown } from "./workflow/copies";
import { frameXyz } from "./workflow/entries";
import { byShareOffered, sharesOf, sharesWithheld } from "./utils/molecule3d";
import { processFileContent } from "./utils/io";
import type { Molecule3D } from "./store/types";
import type { Molecule } from "../../../lib/chem/molecule";
import { chiral, listed, meso } from "../../../lib/chem/atomOrder.fixtures";
import { setChipRuns } from "./utils/chipSaid";
import { chipWide, hasChip } from "./workflow/selectionSet";
import { xyzFileText } from "./fileActions";
import { readWorkspace, workspaceText } from "./utils/workspace";

/** Invented water, three frames: each with both O-H joins, the third's energy the lowest; one O-H of each its own, far enough from the others' that no two are one conformer. */
const block = (comment: string, x: number) => `3\n${comment}\nO 0 0 0\nH ${x} 0 0\nH -0.24 0.93 0\n`;
const alike = block("E = -76.40 Eh a", 0.96) + block("E = -76.41 Eh b", 1.0) + block("E = -76.42 Eh c", 0.92);
/** The same, its second frame's hydrogen gone 3 Å away: a join broken - a path, not conformers. */
const broken = block("a", 0.96) + block("b", 3.5) + block("c", 0.95);

const fromFile = (text: string): Omit<Molecule3D, "id"> => ({ ...(readStructures("xyz", "made-up.xyz", text).molecules3d![0] as unknown as Molecule3D), at: { x: 0, y: 0 } });

/** An SD record of water, invented: its title, its energy. */
const record = (title: string, energy: number, hx = 0.96) =>
  `${title}\n  Invented01012612003D\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0\n    ${hx.toFixed(4)}    0.0000    0.1000 H   0  0  0  0  0  0  0  0  0  0  0  0\n   -0.2400    0.9300   -0.1000 H   0  0  0  0  0  0  0  0  0  0  0  0\n  1  2  1  0  0  0  0\n  1  3  1  0  0  0  0\nM  END\n> <Energy (Eh)>\n${energy}\n\n$$$$\n`;
/** The same as a hydroxide: another compound. */
const hydroxide = `hydroxide, made up\n  Invented01012612003D\n\n  2  1  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0\n    0.9600    0.0000    0.1000 H   0  0  0  0  0  0  0  0  0  0  0  0\n  1  2  1  0  0  0  0\nM  CHG  1   1  -1\nM  END\n$$$$\n`;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const state = () => store.getState();
  const add = (m: Omit<Molecule3D, "id">) => {
    doc.edit("add", (d) => ops.addMolecule3d(d, m));
    return state().molecules3d[state().molecules3d.length - 1].id;
  };
  return { doc, state, add };
}

/** A set as the page has it once it has measured whether copies of one conformer are in it (workflow/copiesWatch): its shares come then. */
function measured<M extends Parameters<typeof withCopiesKnown>[0] & Parameters<typeof frameXyz>[0] & { bonds: { a1: number; a2: number; order: number }[] }>(m: M): M {
  copiesMeasured(m.frames!, measuredOf({ atoms: m.atoms, bonds: m.bonds, frames: [frameXyz(m, 0), ...m.frames!] }));
  return withCopiesKnown(m);
}

describe("frames taken as conformers, on purpose", () => {
  it("is offered where every frame has the same atoms and joins; not for a broken join, differing elements, or one frame", () => {
    expect(conformersOffered(fromFile(alike))).toBe(true);
    expect(framesAlike(fromFile(broken))).toBe(false);
    const swapped = "3\nx\nO 0 0 0\nH 0.96 0 0\nH -0.24 0.93 0\n3\ny\nH 0 0 0\nO 0.96 0 0\nH -0.24 0.93 0\n";
    expect(conformersOffered(fromFile(swapped))).toBe(false);
    expect(conformersOffered(fromFile(block("one", 0.96)))).toBe(false);
  });

  it("offers their paleness by share while a set's conformers are shown together: not one at a time, nor of a file's frames, a set without every energy, or one conformer", () => {
    const set = measured({ ...fromFile(alike), conformerSet: true });
    expect(sharesOf(set)).toHaveLength(3);
    expect(byShareOffered(set, true)).toBe(true);
    expect(byShareOffered(set, false)).toBe(false);
    expect(byShareOffered({ ...set, conformerSet: undefined }, true)).toBe(false);
    expect(byShareOffered({ ...set, energies: undefined }, true)).toBe(false);
    expect(byShareOffered({ ...set, energies: [set.energies![0], NaN, set.energies![2]] }, true)).toBe(false);
    expect(byShareOffered({ ...set, frames: undefined, energies: [set.energies![0]] }, true)).toBe(false);
  });

  it("marks the molecule a conformer set, shows its lowest, and is undone", () => {
    const { doc, state, add } = editor();
    const id = add(fromFile(alike));
    expect(state().molecules3d[0].conformerSet).toBeUndefined();
    state().setFramesConformers(id, true);
    expect(state().molecules3d[0].conformerSet).toBe(true);
    expect(state().frames3d[id]).toBe(2);
    // (a conformer set with every energy: shares)
    expect(sharesOf(state().molecules3d[0])).toBeUndefined();
    expect(sharesOf(measured(state().molecules3d[0]))).toHaveLength(3);
    doc.undo();
    expect(state().molecules3d[0].conformerSet).toBeUndefined();
    doc.redo();
    expect(state().molecules3d[0].conformerSet).toBe(true);
    // (undone, the frame it showed before the mark - the first - is shown again; redone, the lowest)
    doc.undo();
    expect(state().frames3d[id] ?? 0).toBe(0);
    doc.redo();
    expect(state().frames3d[id]).toBe(2);
    // (chosen again: the mark taken off)
    state().setFramesConformers(id, false);
    expect(state().molecules3d[0].conformerSet).toBeUndefined();
  });

  it("marks a file's frames, one with no energy, as opened: no lowest, the frame shown stays, no shares, saying why", async () => {
    const text = block("E = -76.40 Eh a", 0.96) + block("b, no energy", 0.97) + block("E = -76.42 Eh c", 0.95);
    const opened = (await processFileContent("three.xyz", text)).molecules3d![0];
    const { state, add } = editor();
    const id = add({ ...(opened as unknown as Molecule3D), at: { x: 0, y: 0 } });
    expect(conformersOffered(state().molecules3d[0])).toBe(true);
    state().setFramesConformers(id, true);
    const m = state().molecules3d[0];
    expect(m.conformerSet).toBe(true);
    expect(state().frames3d[id] ?? 0).toBe(0);
    expect(sharesOf(m)).toBeUndefined();
    expect(sharesWithheld(m)).toBe("#2 has no energy, so no shares are given");
  });

  it("finds no lowest where a frame has no energy", () => {
    expect(lowestFrame({ frames: [[], []], energies: [-1, NaN, -2] })).toBeNull();
    expect(lowestFrame({ frames: [[], []], energies: [-1, -3, -2] })).toBe(1);
  });
});

/** An invented plugin that tells stereoisomers apart: every geometry one stereoisomer, or - `apart` - the one whose hydrogen stands at 0.97 another. */
const teller = (apart = false): Asker => ({ plugin: "invented", version: "1.0.0", ask: async (blocks) => blocks.map((b) => ({ elements: [], key: apart && b.includes("0.9700") ? "B" : "A" })) });

afterEach(() => forgetStereo());

/** The molecules joined, which they can be. */
function setOf(ms: readonly Molecule3D[]) {
  const made = joined(ms);
  if ("why" in made) throw new Error(made.why);
  return made;
}

describe("molecules joined as conformers", () => {
  const records = readStructures("sdf", "two.sdf", record("alpha, made up", -76.1) + record("beta, made up", -76.3, 0.97)).molecules3d!;
  const placed = records.map((m, i) => ({ ...(m as never as Molecule3D), id: i + 1, at: { x: 0, y: 0 } }));

  it("are one compound by the same-constitution check; not where they differ", () => {
    expect(joinable(placed)).toBe(true);
    const other = { ...(readStructures("sdf", "oh.sdf", hydroxide).molecules3d![0] as never as Molecule3D), id: 3, at: { x: 0, y: 0 } };
    expect(joinable([placed[0], other])).toBe(false);
    expect(joinable([placed[0]])).toBe(false);
  });

  it("make one set: each record a frame, its title the frame's name, its energy kept", () => {
    const { set: one, said } = setOf(placed);
    expect(said).toBeNull();
    expect(one.conformerSet).toBe(true);
    expect(one.frames).toHaveLength(1);
    expect(one.frames![0][3]).toBeCloseTo(0.97, 6);
    expect(one.energies).toEqual([-76.1, -76.3]);
    expect(one.frameNames).toEqual(["alpha, made up", "beta, made up"]);
    expect(one.title).toBeUndefined();
  });

  it("are not joined where they are two stereoisomers, saying why in plain words", async () => {
    expect(await notOneCompound(placed, teller(true))).toBe("Not joined as conformers: the selected molecules are not all the same stereoisomer.");
    // (what each geometry is, once told, is kept: told afresh)
    forgetStereo();
    expect(await notOneCompound(placed, teller())).toBeNull();
    forgetStereo();
    const { state, add } = editor();
    const a = add({ ...(records[0] as unknown as Molecule3D), at: { x: 0, y: 0 } });
    const b = add({ ...(records[1] as unknown as Molecule3D), at: { x: 7, y: 2 } });
    expect(await state().joinAsConformers([a, b], teller(true))).toBe("Not joined as conformers: the selected molecules are not all the same stereoisomer.");
    expect(state().molecules3d).toHaveLength(2);
    // (nothing to tell stereoisomers apart)
    forgetStereo();
    expect(await state().joinAsConformers([a, b], { none: "Nothing added tells stereoisomers apart" })).toBe("Not joined as conformers: no plugin added tells which stereoisomer the selected molecules are.");
    expect(state().molecules3d).toHaveLength(2);
  });

  it("are not joined where a stereoisomer is not told, left unspecified, or they are made unlike: each said in its own plain sentence", async () => {
    // (the plugin gives an error of its own for a molecule: its words after the sentence, by its name)
    const told = "Not joined as conformers: the stereoisomer of one of the selected molecules could not be worked out.";
    const erring: Asker = { plugin: "invented", version: "1.0.0", name: "Invented Stereo", ask: async (blocks) => blocks.map(() => ({ error: "Invented Stereo: made-up failure" }) as never) };
    expect(await notOneCompound(placed, erring)).toBe(`${told} Invented Stereo: made-up failure.`);
    forgetStereo();
    // (it could not be asked at all: what went wrong, by its name)
    const failing: Asker = { plugin: "invented", version: "1.0.0", name: "Invented Stereo", ask: async () => Promise.reject(new Error("Invented Stereo: made-up crash")) };
    expect(await notOneCompound(placed, failing)).toBe(`${told} Invented Stereo: made-up crash.`);
    forgetStereo();
    // (it gave no answer for the molecule: said so)
    const silent: Asker = { plugin: "invented", version: "1.0.0", name: "Invented Stereo", ask: async () => [] };
    expect(await notOneCompound(placed, silent)).toBe(`${told} Invented Stereo gave no answer for this molecule.`);
    forgetStereo();
    // (an element whose configuration it leaves open)
    const open: Asker = { plugin: "invented", version: "1.0.0", name: "Invented Stereo", ask: async (blocks) => blocks.map(() => ({ elements: [{ kind: "centre", atoms: [0], specified: false }], key: "A" }) as never) };
    expect(await notOneCompound(placed, open)).toBe("Not joined as conformers: in one of the selected molecules, Invented Stereo does not tell the configuration of a stereocentre.");
    forgetStereo();
    // (made unlike: two calculations; energies from two sources; stereo labels that differ)
    const withCalc = (method: string) => placed.map((m) => ({ ...m, calc: { program: "invented", method } as never }));
    expect(await notOneCompound([withCalc("one")[0], withCalc("two")[1]], teller())).toBe("Not joined as conformers: the selected molecules come from different calculations.");
    const made = (energies: string) => ({ how: [], energies });
    expect(await notOneCompound([{ ...placed[0], made: made("made-up field A") }, { ...placed[1], made: made("made-up field B") }], teller())).toBe(
      "Not joined as conformers: the selected molecules' energies come from different sources.",
    );
    const labelled = (label: string) => ({ atoms: { 0: label } }) as never;
    expect(await notOneCompound([{ ...placed[0], stereo: labelled("R") }, { ...placed[1], stereo: labelled("S") }], teller())).toBe(
      "Not joined as conformers: the selected molecules' stereo labels differ, so they may be different stereoisomers.",
    );
  });

  it("is one step: the lowest shown, and undone they are as they were, at their places", async () => {
    const { doc, state, add } = editor();
    const a = add({ ...(records[0] as unknown as Molecule3D), at: { x: 0, y: 0 } });
    const b = add({ ...(records[1] as unknown as Molecule3D), at: { x: 7, y: 2 } });
    const before = state().molecules3d;
    expect(await state().joinAsConformers([a, b], teller())).toBeNull();
    expect(state().molecules3d).toHaveLength(1);
    expect(state().molecules3d[0].id).toBe(a);
    expect(state().molecules3d[0].at).toEqual({ x: 0, y: 0 });
    expect(state().frames3d[a]).toBe(1);
    doc.undo();
    expect(state().molecules3d).toEqual(before);
  });

  it("undone, each molecule shows again the frame it showed; redone, the joined one its lowest", async () => {
    const { doc, state, add } = editor();
    const a = add({ ...(records[0] as unknown as Molecule3D), at: { x: 0, y: 0 } });
    const b = add({ ...(records[1] as unknown as Molecule3D), at: { x: 7, y: 2 } });
    expect(await state().joinAsConformers([a, b], teller())).toBeNull();
    expect(state().frames3d[a]).toBe(1);
    doc.undo();
    expect(state().frames3d[a] ?? 0).toBe(0);
    expect(state().frames3d[b] ?? 0).toBe(0);
    doc.redo();
    expect(state().frames3d[a]).toBe(1);
  });

  it("is offered with two such molecules selected: on either, or on the page beside them; not on a molecule outside the selection", () => {
    const { state, add } = editor();
    const a = add({ ...(records[0] as unknown as Molecule3D), at: { x: 0, y: 0 } });
    const b = add({ ...(records[1] as unknown as Molecule3D), at: { x: 7, y: 2 } });
    state().selectAll();
    const sel = state().sel3d;
    const ms = state().molecules3d;
    expect(joinOffered(ms, sel, { kind: "molecule3d", id: b, selection: "here" })).toEqual([a, b]);
    expect(joinOffered(ms, sel, { kind: "molecule3d", id: a, selection: "here" })).toEqual([a, b]);
    expect(joinOffered(ms, sel, { kind: null, id: null, selection: "here" })).toEqual([a, b]);
    expect(joinOffered(ms, new Set([a]), { kind: null, id: null, selection: "here" })).toEqual([]);
    expect(joinOffered(ms, sel, { kind: "molecule3d", id: 99, selection: "here" })).toEqual([]);
    expect(joinOffered(ms, sel, { kind: null, id: null, selection: "none" })).toEqual([]);
  });
});

/**
 * Toluene, invented: the methyl carbon (0), the ring's six carbons (1 to 6, 1 the ipso carbon), then the eight hydrogens - three
 * on the methyl, one on each ring carbon but the ipso. `kekule` 0 or 1 puts the ring's double bonds on its 1-2, 3-4, 5-6 bonds
 * or on its 2-3, 4-5, 6-1 bonds: the two Kekule structures of one ring. `order`, where given, lists the atoms anew - its k-th
 * atom the k-th of that list - each bond still between the same two atoms.
 */
function toluene(id: number, kekule: 0 | 1, order?: number[]): Molecule3D {
  const atoms: { el: string; x: number; y: number; z: number }[] = [];
  const bonds: { a1: number; a2: number; order: number }[] = [];
  const add = (el: string, x: number, y: number) => atoms.push({ el, x, y, z: 0 }) - 1;
  const methyl = add("C", 0, 2.9);
  const ring = [0, 1, 2, 3, 4, 5].map((k) => add("C", 1.4 * Math.sin((k * Math.PI) / 3), 1.4 * Math.cos((k * Math.PI) / 3)));
  bonds.push({ a1: methyl, a2: ring[0], order: 1 });
  ring.forEach((c, k) => bonds.push({ a1: c, a2: ring[(k + 1) % 6], order: (k + kekule) % 2 === 0 ? 2 : 1 }));
  for (const [x, y] of [[0.9, 3.3], [-0.5, 3.3], [0, 3.3]]) bonds.push({ a1: methyl, a2: add("H", x, y), order: 1 });
  for (const k of [1, 2, 3, 4, 5]) bonds.push({ a1: ring[k], a2: add("H", 2.5 * Math.sin((k * Math.PI) / 3), 2.5 * Math.cos((k * Math.PI) / 3)), order: 1 });
  const placed = (as: typeof atoms, bs: typeof bonds) => ({ id, at: { x: 0, y: 0 }, atoms: as, bonds: bs }) as unknown as Molecule3D;
  if (!order) return placed(atoms, bonds);
  const now = new Map(order.map((was, k) => [was, k]));
  return placed(
    order.map((was) => atoms[was]),
    bonds.map((b) => ({ ...b, a1: now.get(b.a1)!, a2: now.get(b.a2)! })),
  );
}

/**
 * Naphthalene, invented, flat: its ten carbons - C1 to C4 (0 to 3), C4a (4), C5 to C8 (5 to 8), C8a (9) - then a hydrogen on each
 * carbon but C4a and C8a; eighteen atoms, more than are worked out on the drawing thread. `kekule` 0 puts its double bonds on
 * C1-C2, C3-C4, C4a-C8a, C5-C6 and C7-C8; 1 on C2-C3, C4-C4a, C8a-C1, C5-C6 and C7-C8: two of its Kekule structures, one molecule.
 */
function naphthalene(id: number, kekule: 0 | 1): Molecule3D {
  const at: [number, number][] = [[1.24, 1.4], [2.43, 0.7], [2.43, -0.7], [1.24, -1.4], [0, -0.71], [-1.24, -1.4], [-2.43, -0.7], [-2.43, 0.7], [-1.24, 1.4], [0, 0.71]];
  const atoms = at.map(([x, y]) => ({ el: "C", x, y, z: 0 }));
  const doubles = kekule === 0 ? ["0-1", "2-3", "4-9", "5-6", "7-8"] : ["1-2", "3-4", "0-9", "5-6", "7-8"];
  const joins: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 9], [0, 9], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]];
  const bonds = joins.map(([a1, a2]) => ({ a1, a2, order: doubles.includes(`${a1}-${a2}`) ? 2 : 1 }));
  for (const k of [0, 1, 2, 3, 5, 6, 7, 8]) {
    const [x, y] = at[k];
    const r = Math.hypot(x, y);
    bonds.push({ a1: k, a2: atoms.push({ el: "H", x: x + (1.08 * x) / r, y: y + (1.08 * y) / r, z: 0 }) - 1, order: 1 });
  }
  return { id, at: { x: 0, y: 0 }, atoms, bonds } as unknown as Molecule3D;
}
/** Toluene's atoms listed backwards: the same molecule, numbered another way. */
const backwards = Array.from({ length: 15 }, (_, k) => 14 - k);

describe("one compound for a join, as Group by constitution takes one", () => {
  it("two files of toluene, its ring in either Kekule structure and the atoms in the same order: one compound, joined as conformers", async () => {
    // (a benzene ring's two Kekule structures are one molecule - its six ring bonds are alike - so toluene drawn with either is toluene)
    const [a, b] = [toluene(1, 0), toluene(2, 1)];
    expect(sameAtomsInOrder(a, b)).toBe(true);
    expect(oneCompound([a, b])).toBe(true);
    expect(joinable([a, b])).toBe(true);
    expect(await notOneCompound([a, b], teller())).toBeNull();
    const { state, add } = editor();
    const ids = [add(a), add({ ...b, at: { x: 7, y: 0 } })];
    expect(await state().joinAsConformers(ids, teller())).toBeNull();
    expect(state().molecules3d).toHaveLength(1);
    expect(state().molecules3d[0].frames).toHaveLength(1);
  });

  it("two files in one order by their bonds, a CH2's hydrogens or a meso compound's two halves the other way round in one: joined, each atom at its own place", () => {
    const placed = (m: Molecule, id: number) => ({ ...m, id, at: { x: 0, y: 0 } }) as unknown as Molecule3D;
    const cases: [Molecule, Molecule, number[], number][] = [
      [chiral(60, 60), chiral(180, 75), [0, 1, 2, 3, 4, 5, 7, 6, 8, 9, 10], 11],
      // (its methyls' hydrogens each other's as well: its other eight atoms)
      [meso(180, 60), meso(70, 60), [3, 2, 1, 0, 6, 7, 4, 5, 11, 12, 13, 8, 9, 10], 8],
    ];
    for (const [first, own, order, sure] of cases) {
      const ms = [placed(first, 1), placed(listed(own, order), 2)];
      expect(sameAtomsInOrder(ms[0], ms[1])).toBe(true);
      expect(setOf(ms).set.frames![0].slice(0, 3 * sure)).toEqual(own.atoms.slice(0, sure).flatMap((a) => [a.x, a.y, a.z]));
    }
  });

  it("toluene with its atoms listed in another order: one compound, but the same atoms in the same order it is not, so no join is offered", async () => {
    // (the same molecule, numbered backwards: the methyl carbon last, the hydrogens first - a frame joined atom by atom would put
    //  a hydrogen where the other file has its methyl carbon)
    const [a, b] = [toluene(1, 0), toluene(2, 0, backwards)];
    expect(oneCompound([a, b])).toBe(true);
    expect(sameAtomsInOrder(a, b)).toBe(false);
    expect(joinable([a, b])).toBe(false);
    const { state, add } = editor();
    const ids = [add(a), add({ ...b, at: { x: 7, y: 0 } })];
    state().selectAll();
    expect(joinOffered(state().molecules3d, state().sel3d, { kind: null, id: null, selection: "here" })).toEqual([]);
    expect(await state().joinAsConformers(ids, teller())).toBeNull();
    expect(state().molecules3d).toHaveLength(2);
  });

  it("the same atoms in the same order, joined otherwise, are not the same atoms in the same order", () => {
    // (the methyl moved from ring carbon 1 to ring carbon 2 in the list's bonds, every element still in its place: toluene still,
    //  but its atom 1 is no longer the ipso carbon, so no frame of it lines up atom by atom with the first)
    const a = toluene(1, 0);
    const moved = { ...a, id: 2, bonds: a.bonds.map((b) => (b.a1 === 0 && b.a2 === 1 ? { ...b, a2: 2 } : b.a1 === 2 && b.a2 > 6 ? { ...b, a1: 1 } : b)) } as Molecule3D;
    expect(sameAtomsInOrder(a, moved)).toBe(false);
    expect(joinable([a, moved])).toBe(false);
  });

  it("water and its radical anion, read from calculations, the same atoms in the same order: not one compound, said so", async () => {
    // (an anion with one electron unpaired is another species - never a conformer of its neutral - whatever its atoms)
    const placed = readStructures("sdf", "two.sdf", record("alpha, made up", -76.1) + record("beta, made up", -76.3, 0.97)).molecules3d!.map((m, i) => ({ ...(m as never as Molecule3D), id: i + 1, at: { x: 0, y: 0 } }));
    const neutral = { ...placed[0], calc: { program: "invented", charge: 0, multiplicity: 1 } as never };
    const anion = { ...placed[1], calc: { program: "invented", charge: -1, multiplicity: 2 } as never };
    expect(sameAtomsInOrder(neutral, anion)).toBe(true);
    expect(oneCompound([neutral, anion])).toBe(false);
    expect(joinable([neutral, anion])).toBe(false);
    expect(await notOneCompound([neutral, anion], teller())).toBe("Not joined as conformers: the selected molecules are not all one compound.");
  });

  it("As conformers takes toluene in its two Kekule structures as one compound's conformers, and in another atom order too", () => {
    const told = (m: Molecule3D) => setEntries([m], "molecules").map((e) => ({ ...e, stereo: { perceived: true as const, elements: [], key: "A", by: { plugin: "invented", version: "1.0.0" } } }));
    for (const [other, said] of [[toluene(2, 1), "1 compound · 2"], [toluene(2, 0, backwards), "1 compound · 2 · atoms of 1 put in the first's order"]] as const) {
      const out = runMeno("as-conformers", [...told(toluene(1, 0)), ...told(other)].map((e, i) => ({ ...e, compound: i })), "molecules");
      expect(out.ok && out.kept.map((e) => [e.compound, e.number])).toEqual([
        [0, 1],
        [0, 2],
      ]);
      expect(out.said).toBe(said);
      // (each atom at its own place, the ring turned over or not: the methyl's carbon and the one it is on where they are in both)
      expect(out.ok && out.kept[1].atoms.map((x) => x.el)).toEqual(toluene(1, 0).atoms.map((x) => x.el));
      expect(out.ok && out.kept[1].xyz.slice(0, 6)).toEqual(out.ok && out.kept[0].xyz.slice(0, 6));
    }
  });
});

describe("Join as conformers on a menu open while a large molecule's constitution is worked out", () => {
  // (the worker that works constitutions out off the drawing thread stood in for by one that answers only when the test says - as a
  //  real one answers after the menu has opened - each answer the constitution's key, as the worker writes it)
  const posted: { id: number; input: Parameters<typeof constitutionKey>[0] }[] = [];
  let answerAll = () => {};
  const withWorker = () => {
    posted.length = 0;
    (globalThis as { Worker?: unknown }).Worker = class {
      onmessage: ((e: MessageEvent) => void) | null = null;
      onerror = null;
      constructor() {
        answerAll = () => {
          for (const m of posted.splice(0)) this.onmessage?.({ data: { id: m.id, ok: true, found: { text: constitutionKey(m.input), complete: true } } } as MessageEvent);
        };
      }
      postMessage(m: (typeof posted)[number]) {
        posted.push(m);
      }
      terminate() {}
    };
    forgetIdentities();
  };
  afterEach(() => {
    delete (globalThis as { Worker?: unknown }).Worker;
    forgetIdentities();
  });
  /** The menu's answers landed: each structure asked of the worker answered, and kept. */
  const answered = async () => {
    const before = useIdentitiesAnswered.getState().answered;
    const asked = posted.length;
    answerAll();
    await vi.waitFor(() => expect(useIdentitiesAnswered.getState().answered).toBe(before + asked));
  };
  const here = { kind: null, id: null, selection: "here" as const };

  it("is offered as the menu opens, not yet known; known since to be two compounds - naphthalene and its radical anion - it says so in its place", async () => {
    withWorker();
    const neutral = naphthalene(1, 0);
    expect(neutral.atoms.length).toBeGreaterThan(IN_PLACE_MOST);
    const { state, add } = editor();
    const a = add(neutral);
    const b = add({ ...naphthalene(2, 0), at: { x: 9, y: 0 }, calc: { program: "invented", charge: -1, multiplicity: 2 } as never });
    state().selectAll();
    // (as the menu opens: the same atoms in the same order, their constitution asked of the worker - offered, not known to be two)
    const atOpen = joinOffered(state().molecules3d, state().sel3d, here);
    expect(atOpen).toEqual([a, b]);
    expect(posted).toHaveLength(1);
    expect(joinKnownNot(state().molecules3d, atOpen)).toBe(false);
    // (the answer lands with the menu open: an anion with one electron unpaired is another species - never a conformer of its neutral)
    await answered();
    expect(joinKnownNot(state().molecules3d, atOpen)).toBe(true);
    // (a menu opened now has no such item at all)
    expect(joinOffered(state().molecules3d, state().sel3d, here)).toEqual([]);
  });

  it("stays as it is once known to be one compound: naphthalene from two files, its rings in two of its Kekule structures", async () => {
    withWorker();
    const { state, add } = editor();
    const a = add(naphthalene(1, 0));
    const b = add({ ...naphthalene(2, 1), at: { x: 9, y: 0 } });
    state().selectAll();
    const atOpen = joinOffered(state().molecules3d, state().sel3d, here);
    expect(atOpen).toEqual([a, b]);
    expect(posted.length).toBeGreaterThan(0);
    await answered();
    expect(joinKnownNot(state().molecules3d, atOpen)).toBe(false);
    expect(joinOffered(state().molecules3d, state().sel3d, here)).toEqual([a, b]);
  });

  it("is worked out once as the menu opens, and the menu asks again whether it still applies: a later render never takes its row away", () => {
    const workspace = readFileSync(join(process.cwd(), "src/ui/features/Workspace/Workspace.tsx"), "utf8");
    expect(workspace).toContain("const joinIds = useMemo(() => (menu ? joinOffered(store.getState().molecules3d, store.getState().sel3d, menu) : []), [menu, store]);");
    expect(workspace).toContain("joinKnownNot={joinNotNow}");
  });
});

describe("a join keeps what each molecule held of its own geometry", () => {
  /** An invented file of water in two shapes, each frame's comment line its energy and its name. */
  const file = (lines: [string, string], hx: number) => block(lines[0], hx) + block(lines[1], hx + 0.04);
  const opened = async (name: string, text: string): Promise<Omit<Molecule3D, "id">> => ({
    ...((await processFileContent(name, text)).molecules3d![0] as unknown as Molecule3D),
    at: { x: 0, y: 0 },
  });

  it("gives each frame its name and energy, shows the lowest with shares; undone each molecule is as it was; redone joined again", async () => {
    const { doc, state, add } = editor();
    const a = add(await opened("one.xyz", file(["E = -76.40 Eh one, made up", "E = -76.41 Eh two, made up"], 0.96)));
    const b = add({ ...(await opened("two.xyz", file(["E = -76.43 Eh three, made up", "E = -76.42 Eh four, made up"], 0.88))), at: { x: 7, y: 2 } });
    const before = state().molecules3d;
    expect(await state().joinAsConformers([a, b], teller())).toBeNull();
    const m = state().molecules3d[0];
    expect(state().molecules3d).toHaveLength(1);
    expect(m.frameNames).toEqual(["one, made up", "two, made up", "three, made up", "four, made up"]);
    expect(m.energies).toEqual([-76.4, -76.41, -76.43, -76.42]);
    expect(state().frames3d[a]).toBe(2);
    expect(sharesOf(measured(m))).toHaveLength(4);
    const runs = setChipRuns({ count: 4, frame: 2, energies: m.energies, names: m.frameNames });
    expect(runs.map((r) => r.text).join("")).toBe("3 / 4three, made up · 0.00 kcal/mol");
    doc.undo();
    expect(state().molecules3d).toEqual(before);
    doc.redo();
    expect(state().molecules3d[0].frameNames).toEqual(["one, made up", "two, made up", "three, made up", "four, made up"]);
    expect(state().molecules3d[0].energies).toEqual([-76.4, -76.41, -76.43, -76.42]);
  });

  it("keeps a frame with no energy as none: no lowest, the first shown, no shares, saying which", async () => {
    const { state, add } = editor();
    const a = add(await opened("one.xyz", file(["E = -76.40 Eh one, made up", "E = -76.41 Eh two, made up"], 0.96)));
    const b = add(await opened("two.xyz", file(["E = -76.43 Eh three, made up", "four, no energy"], 0.95)));
    expect(await state().joinAsConformers([a, b], teller())).toBeNull();
    const m = state().molecules3d[0];
    expect(m.frameNames).toEqual(["one, made up", "two, made up", "three, made up", "four, no energy"]);
    expect(m.energies!.slice(0, 3)).toEqual([-76.4, -76.41, -76.43]);
    expect(m.energies![3]).toBeNaN();
    expect(state().frames3d[a] ?? 0).toBe(0);
    expect(sharesOf(m)).toBeUndefined();
    expect(sharesWithheld(m)).toBe("#4 has no energy, so no shares are given");
  });

  it("reads a one-frame file's comment line by the same rule, kept with the molecule; it shows no chip and is drawn as before", async () => {
    const one = await opened("w1.xyz", block("E = -76.42 Eh shape one, made up", 0.96));
    expect(one.frameNames).toEqual(["shape one, made up"]);
    expect(one.energies).toEqual([-76.42]);
    expect(one.title).toBeUndefined();
    expect(hasChip(one as Molecule3D)).toBe(false);
    expect(chipWide(one as Molecule3D)).toBe(0);
    // (all else as the same geometry with a comment line that gives nothing)
    const { frameNames: _n, energies: _e, ...rest } = one;
    expect(rest).toEqual(await opened("w1.xyz", block("", 0.96)));
  });

  it("joins two one-frame files into frames with their names and energies, the lowest shown, shares given; undone, two molecules without chips, each holding what it read", async () => {
    const { doc, state, add } = editor();
    const a = add(await opened("w1.xyz", block("E = -76.42 Eh shape one, made up", 0.96)));
    const b = add({ ...(await opened("w2.xyz", block("E = -76.40 Eh shape two, made up", 0.9))), at: { x: 7, y: 2 } });
    const before = state().molecules3d;
    expect(await state().joinAsConformers([a, b], teller())).toBeNull();
    const m = state().molecules3d[0];
    expect(m.frameNames).toEqual(["shape one, made up", "shape two, made up"]);
    expect(m.energies).toEqual([-76.42, -76.4]);
    expect(state().frames3d[a] ?? 0).toBe(0);
    const shares = sharesOf(measured(m))!;
    expect(shares).toHaveLength(2);
    const runs = setChipRuns({ count: 2, frame: 0, energies: m.energies, names: m.frameNames, populations: shares });
    expect(runs.map((r) => r.text).join("")).toBe(`1 / 2shape one, made up · 0.00 kcal/mol${runs[runs.length - 1].text}`);
    expect(runs[runs.length - 1].text).toBe(" · >99%");
    doc.undo();
    expect(state().molecules3d).toEqual(before);
    for (const x of state().molecules3d) expect(hasChip(x)).toBe(false);
    expect(state().molecules3d.map((x) => [x.frameNames, x.energies])).toEqual([
      [["shape one, made up"], [-76.42]],
      [["shape two, made up"], [-76.4]],
    ]);
    doc.redo();
    expect(state().molecules3d[0].frameNames).toEqual(["shape one, made up", "shape two, made up"]);
  });

  it("writes a one-frame molecule's comment line back to XYZ as a longer file's frame, and reads it again", async () => {
    const one = await opened("w1.xyz", block("E = -76.42 Eh shape one, made up", 0.96));
    const text = xyzFileText([one as never], "t", { frames: "all" });
    expect(text.split("\n")[1]).toBe("E = -76.4200000000 Eh shape one, made up");
    const back = await opened("back.xyz", text);
    expect(back.frameNames).toEqual(["shape one, made up"]);
    expect(back.energies).toEqual([-76.42]);
  });

  it("is saved to a workspace and read back: one molecule, its frames, their names and energies, marked as conformers", async () => {
    const { state, add } = editor();
    const a = add(await opened("one.xyz", file(["E = -76.40 Eh one, made up", "E = -76.41 Eh two, made up"], 0.96)));
    const b = add(await opened("two.xyz", file(["E = -76.43 Eh three, made up", "four, no energy"], 0.95)));
    expect(await state().joinAsConformers([a, b], teller())).toBeNull();
    const m = state().molecules3d[0];
    const text = workspaceText({ model: { atoms: [], bonds: [] } as never, arrows: [], pluses: [], captions: [], molecules3d: [m], turns3d: {}, frames3d: {}, lists3d: {}, aromaticEnabled: false, aromaticRings: {} });
    const back = readWorkspace(text)!.drawn.molecules3d!;
    expect(back).toHaveLength(1);
    expect(back[0].frames).toHaveLength(3);
    expect(back[0].frameNames).toEqual(["one, made up", "two, made up", "three, made up", "four, no energy"]);
    expect(back[0].energies!.slice(0, 3)).toEqual([-76.4, -76.41, -76.43]);
    expect(back[0].energies![3]).toBeNaN();
    expect(back[0].conformerSet).toBe(true);
  });
});
