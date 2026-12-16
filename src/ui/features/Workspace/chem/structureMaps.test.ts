import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { mapReaction } from "../../../../lib/chem/reactionMap";
import { dielsAlder } from "../../../../lib/chem/reactionMap.fixtures";
import * as ops from "../document";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { Atom, Bond, Model, Molecule3D } from "../store/types";
import { linkOf, signatureOf } from "../utils/drawnLink";
import { atomNumbersOf } from "../utils/atomNumbers";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { readSDfile } from "../../../../lib/chem/ctfile";
import { atomGlyphsOf, glyphCode, glyphsWidth } from "../utils/atomNumbers";
import { beforeNumbers, exportRefusal, keptMap, mappedPairSdf, mapMarks, mapShows, mapStanding, numberingSaid, NUMBERING_ATOMS_BUDGET, renumbered, renumbering, renumberedTexts, unpairedSaid } from "./atomMap";
import { cipIn3d } from "../../../../lib/chem/cip/in3d";
import { conformerPairs, conformersSaid, MOST_PAIRS, numbers3d, pairedCounts, pairedSdf, readStructureMaps, sideMolecules, sideNumbers } from "./structureMaps";

/**
 * A Diels-Alder pair drawn with no arrow - butadiene and ethylene, and the
 * cyclohexene they give - each with its molecule in 3D on the page, still
 * its drawing's (lib/chem/reactionMap.fixtures): each heavy atom the drawn
 * atom of its name, the hydrogens made for them.
 */
const R_ID: Record<string, number> = { C1: 1, C2: 2, C3: 3, C4: 4, C5: 5, C6: 6 };
const P_ID: Record<string, number> = { C1: 11, C2: 12, C3: 13, C4: 14, C5: 15, C6: 16 };
const R_NAMES = ["C1", "C2", "C3", "C4", "H2", "H3", "H1a", "H1b", "H4a", "H4b", "C5", "C6", "H5a", "H5b", "H6a", "H6b"];

let partial: ReturnType<typeof keptMap>;

/** `o`: every id moved on by it, for a second pair on one page. */
function page(o = 0): { doc: WorkspaceDocument; kept: ReturnType<typeof keptMap> } {
  const at = (id: number, x: number, y: number): Atom => ({ id: id + o, el: "C", x: x * L, y: y * L, r: 0 }) as Atom;
  const bond = (id: number, a: number, b: number, order: 1 | 2): Bond => ({ id: id + o, a: a + o, b: b + o, order }) as Bond;
  const atoms: Atom[] = [
    at(1, -9, 0), at(2, -8.5, 0.87), at(3, -7.5, 0.87), at(4, -7, 0), at(5, -5, 0), at(6, -4, 0),
    at(11, 4, 0), at(12, 4.5, 0.87), at(13, 5.5, 0.87), at(14, 6, 0), at(16, 5.5, -0.87), at(15, 4.5, -0.87),
  ];
  const bonds: Bond[] = [
    bond(21, 1, 2, 2), bond(22, 2, 3, 1), bond(23, 3, 4, 2), bond(24, 5, 6, 2),
    bond(31, 11, 12, 1), bond(32, 12, 13, 2), bond(33, 13, 14, 1), bond(34, 14, 16, 1), bond(35, 16, 15, 1), bond(36, 15, 11, 1),
  ];
  const model = { atoms, bonds } as Model;
  const da = dielsAlder();
  const rFrom = R_NAMES.map((k) => (R_ID[k] != null ? R_ID[k] + o : null));
  const pFrom = da.productOrder.map((k) => (P_ID[k] != null ? P_ID[k] + o : null));
  const in3d = (id: number, m: typeof da.product, drawnFrom: (number | null)[]): Molecule3D => ({
    id,
    atoms: m.atoms.map((a) => ({ ...a })),
    bonds: m.bonds.map((b) => ({ ...b })),
    at: { x: id * 10, y: 0 },
    drawnFrom,
    drawnAs: signatureOf(model, drawnFrom.filter((x): x is number => x != null)),
  }) as Molecule3D;
  const result = mapReaction({ reactants: [da.reactants[0]], products: [da.product] });
  if ("error" in result) throw new Error(result.message);
  const kept = keptMap(model, result, [{ molecule: da.reactants[0], drawnFrom: rFrom }], [{ molecule: da.product, drawnFrom: pFrom }]);
  // (the same, as a map that pairs all but the product's C1 - each map so cut, none complete)
  const c1 = da.productOrder.indexOf("C1");
  const cut = { ...result, maps: result.maps.map((m) => m.map((r, j) => (j === c1 ? -1 : r))), complete: result.maps.map(() => false) };
  partial = keptMap(model, cut, [{ molecule: da.reactants[0], drawnFrom: rFrom }], [{ molecule: da.product, drawnFrom: pFrom }]);
  const doc = { ...emptyWorkspaceDocument(), model, nextId: 100, molecules3d: [in3d(1 + o, da.reactants[0], rFrom), in3d(2 + o, da.product, pFrom)], nextMolecule3dId: 3 + o };
  return { doc, kept };
}

describe("an atom map between structures on the page", () => {
  it("numbers Before's drawn heavy atoms first, as the drawing does, then its hydrogens; After's atoms take their Before atoms'", () => {
    const { kept } = page();
    const n = sideNumbers(kept);
    // (C1 to C6 are Before's first six, its drawn heavy atoms: 1 to 6, then the ten hydrogens 7 to 16)
    expect(n.before.slice(0, 4)).toEqual([1, 2, 3, 4]);
    expect(n.before.slice(10, 12)).toEqual([5, 6]);
    expect([...n.before].sort((p, q) => p - q)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    const mapping = kept.maps[kept.chosen];
    n.after.forEach((k, j) => expect(k).toBe(n.before[mapping[j]]));
  });

  it("finds each side's molecules in 3D on the page, still its drawing's, where they stand in the side", () => {
    const { doc, kept } = page();
    expect([...sideMolecules(kept.reactant, doc.molecules3d!, doc.model)]).toEqual([[1, 0]]);
    expect([...sideMolecules(kept.product, doc.molecules3d!, doc.model)]).toEqual([[2, 0]]);
    // (its drawing changed since: no longer its)
    const moved = { ...doc.model, atoms: doc.model.atoms.map((a) => (a.id === 1 ? { ...a, el: "N" } : a)) };
    expect(sideMolecules(kept.reactant, doc.molecules3d!, moved).size).toBe(0);
  });

  it("is shown on the drawing as an arrow's is, and on the molecules in 3D every atom numbered - then hidden, as one step each", () => {
    const { doc, kept } = page();
    const { doc: shown } = ops.addStructureMaps(doc, [kept]);
    expect(shown.structureMaps!.map((m) => m.id)).toEqual([1]);
    expect(shown.nextStructureMapId).toBe(2);
    const marks = mapMarks(kept, doc.model);
    for (const a of shown.model.atoms) expect(a.map).toBe(marks.numbers.get(a.id));
    const n = sideNumbers(kept);
    const [before3d, after3d] = shown.molecules3d!;
    expect(before3d.atoms.map((a) => a.map)).toEqual(n.before);
    expect(after3d.atoms.map((a) => a.map)).toEqual(n.after);
    expect(before3d.atomNumbers).toEqual({ kind: "map" });
    expect(after3d.atomNumbers).toEqual({ kind: "map" });
    // (hidden: off the drawing and off the molecules)
    const hidden = ops.setStructureMaps(shown, [{ id: 1, map: { ...kept, shown: false } }]);
    expect(hidden.model.atoms.every((a) => a.map == null)).toBe(true);
    expect(hidden.molecules3d!.every((m) => m.atoms.every((a) => a.map == null) && m.atomNumbers == null)).toBe(true);
    expect(hidden.structureMaps![0].map.shown).toBe(false);
  });

  it("keeps a molecule's own numbers of another kind, and takes off only those it put", () => {
    const { doc, kept } = page();
    const ordered = { ...doc, molecules3d: doc.molecules3d!.map((m) => (m.id === 2 ? { ...m, atomNumbers: { kind: "order" as const } } : m)) };
    const shown = ops.addStructureMaps(ordered, [kept]).doc;
    const gone = ops.setStructureMaps(shown, []);
    expect(gone.molecules3d!.find((m) => m.id === 1)!.atomNumbers).toBeUndefined();
    expect(gone.structureMaps).toBeUndefined();
  });

  it("fails closed: an edit to either structure takes its numbers off the drawing and the molecules in 3D at once - undo gives them back", () => {
    const { doc, kept } = page();
    const store = createWorkspaceDocument();
    store.reset(ops.addStructureMaps(doc, [kept]).doc);
    const numbered = (d: WorkspaceDocument) => ({
      drawn: d.model.atoms.filter((a) => a.map).length,
      centres: d.model.bonds.filter((b) => b.reactingCentre).length,
      in3d: d.molecules3d!.map((m) => m.atoms.filter((a) => a.map).length),
      shown: d.molecules3d!.map((m) => m.atomNumbers?.kind ?? null),
    });
    const before = numbered(store.getState());
    expect(before.drawn).toBe(12);
    expect(before.in3d).toEqual([16, 16]);
    // (After's carbon C5 made an N: the map is of the structure before the edit)
    store.edit("element", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 15 ? { ...a, el: "N" } : a)) } }));
    expect(numbered(store.getState())).toEqual({ drawn: 0, centres: 0, in3d: [0, 0], shown: [null, null] });
    expect(store.getState().structureMaps!.length).toBe(1);
    store.undo();
    expect(numbered(store.getState())).toEqual(before);
    // (and redone: off again)
    store.redo();
    expect(numbered(store.getState())).toEqual({ drawn: 0, centres: 0, in3d: [0, 0], shown: [null, null] });
    store.undo();
    // (an edit elsewhere on the page leaves it as it is)
    store.edit("atom", (d) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, { id: 99, el: "C", x: 0, y: 9, r: 0 } as Atom] } }));
    expect(numbered(store.getState())).toEqual(before);
  });

  it("is made again in the place of the one before", () => {
    const { doc, kept } = page();
    const once = ops.addStructureMaps(doc, [kept]).doc;
    const again = ops.addStructureMaps(once, [kept], [1]);
    expect(again.doc.structureMaps!.map((m) => m.id)).toEqual([2]);
    expect(again.ids).toEqual([2]);
  });

  it("keeps a partial map where none is complete, and shows the atoms it pairs - naming the rest, telling no bond's change", () => {
    const { doc } = page();
    expect(partial.complete).toBe(false);
    expect(partial.maps.length).toBeGreaterThan(0);
    expect(mapStanding({ atomMap: partial }, doc.model)).toBe("incomplete");
    expect(mapShows("incomplete")).toBe(true);
    const marks = mapMarks(partial, doc.model);
    // (the product's C1, paired with nothing: no number; nor its reactant atom, now paired with nothing; the other ten carbons numbered)
    expect(marks.numbers.has(11)).toBe(false);
    expect(marks.numbers.size).toBe(10);
    expect(marks.centres.size).toBe(0);
    expect(unpairedSaid(partial, ["Before", "After"])).toBe("Not mapped: C of Before; C of After");
    expect(unpairedSaid(page().kept, ["Before", "After"])).toBeNull();
    const n = sideNumbers(partial);
    expect(n.after.filter((k) => k === 0).length).toBe(1);
    expect(n.before.filter((k) => k === 0).length).toBe(1);
    // (shown on the page, the molecules' numbers but the two unpaired)
    const shown = ops.addStructureMaps(doc, [partial]).doc;
    expect(shown.molecules3d!.map((m) => m.atoms.filter((a) => a.map).length)).toEqual([15, 15]);
    // (read back from a file as partial, its -1 kept; a complete map with one is no map)
    expect(readStructureMaps([{ map: partial }]).maps[0].map).toEqual(partial);
    expect(readStructureMaps([{ map: { ...partial, complete: true } }]).left).toBe(1);
  });

  it("is kept in the workspace's file and read back as it was; one that does not read is left out", () => {
    const { doc, kept } = page();
    const shown = ops.addStructureMaps(doc, [kept]).doc;
    const text = workspaceText({
      model: shown.model,
      arrows: shown.arrows,
      pluses: shown.pluses,
      captions: [],
      molecules3d: shown.molecules3d!,
      turns3d: {},
      frames3d: {},
      lists3d: {},
      aromaticEnabled: false,
      aromaticRings: {},
      structureMaps: shown.structureMaps!,
    });
    const back = readWorkspace(text)!;
    expect(back.structureMaps).toEqual(shown.structureMaps);
    const read = readStructureMaps([{ map: kept }, { map: { ...kept, maps: [[999]] } }, null]);
    expect(read.maps.map((m) => m.id)).toEqual([1]);
    expect(read.left).toBe(2);
  });
});

describe("the guards of an atom map between structures", () => {
  /** A map as a workspace's file holds it, made plain - JSON - and changed by `change`. */
  // (the map worked out once - mapping it takes a while - each bad copy made from its JSON)
  const once = JSON.stringify(page().kept);
  const saved = (change: (m: Record<string, unknown> & { reactant: { atoms: Record<string, unknown>[]; bonds: Record<string, unknown>[]; drawnFrom: unknown[] }; product: { atoms: unknown[] }; maps: number[][] }) => void) => {
    const m = JSON.parse(once);
    change(m);
    return { map: m };
  };

  it("reads a saved map only within its bounds: each one broken leaves that map out, and a good one reads", () => {
    const nR = (JSON.parse(once) as { reactant: { atoms: unknown[] } }).reactant.atoms.length;
    const bad = [
      saved((m) => (m.chosen = m.maps.length)),
      saved((m) => (m.chosen = -1)),
      saved((m) => m.maps[0].pop()),
      saved((m) => (m.maps[0][0] = nR)),
      saved((m) => (m.maps[0][0] = -1)),
      saved((m) => (m.reactant.bonds[0].a1 = nR)),
      saved((m) => m.reactant.drawnFrom.pop()),
      saved((m) => (m.reactant.atoms[0].x = "far")),
      saved((m) => (m.reactant.atoms[0].charge = 0.5)),
      saved((m) => delete m.drawnAs),
    ];
    for (const b of bad) expect(readStructureMaps([b]).left, JSON.stringify(b).slice(0, 0)).toBe(1);
    const good = readStructureMaps([saved(() => {}), saved((m) => (m.shown = false)), saved((m) => delete m.shown)]);
    expect(good.left).toBe(0);
    expect(good.maps.map((m) => m.map.shown)).toEqual([true, false, true]);
    expect(good.maps.map((m) => m.id)).toEqual([1, 2, 3]);
  });

  it("numbers by the map chosen, not the first", () => {
    const { kept } = page();
    // (a second map, the first with two of the product's hydrogens' reactant atoms swapped)
    const hs = kept.product.atoms.flatMap((a, j) => (a.el === "H" ? [j] : []));
    const other = [...kept.maps[0]];
    [other[hs[0]], other[hs[1]]] = [other[hs[1]], other[hs[0]]];
    const two = { ...kept, maps: [kept.maps[0], other], chosen: 1 };
    const n = sideNumbers(two);
    two.product.atoms.forEach((_, j) => expect(n.after[j]).toBe(n.before[other[j]]));
    expect(n.after[hs[0]]).not.toBe(sideNumbers(kept).after[hs[0]]);
  });

  it("takes a map's numbers off the drawing and its molecules once it is gone", () => {
    const { doc, kept } = page();
    const shown = ops.addStructureMaps(doc, [kept]).doc;
    const gone = ops.setStructureMaps(shown, []);
    expect(gone.model.atoms.every((a) => a.map == null)).toBe(true);
    expect(gone.model.bonds.every((b) => b.reactingCentre == null)).toBe(true);
    expect(gone.molecules3d!.every((m) => m.atoms.every((a) => a.map == null))).toBe(true);
  });

  it("finds a side's molecule only where both its elements and its drawn atoms are the side's, in order", () => {
    const { doc, kept } = page();
    const [m1] = doc.molecules3d!;
    const otherElement = { ...m1, atoms: m1.atoms.map((a, i) => (i === 4 ? { ...a, el: "D" } : a)) };
    // (C3 and C4 told by each other's drawn atoms: the same elements in order, the side's first atom where it was - only the drawn atoms differ)
    const swapped = [...m1.drawnFrom!];
    [swapped[2], swapped[3]] = [swapped[3], swapped[2]];
    const otherAtoms = { ...m1, drawnFrom: swapped };
    expect(sideMolecules(kept.reactant, [otherElement], doc.model).size).toBe(0);
    expect(sideMolecules(kept.reactant, [otherAtoms], doc.model).size).toBe(0);
    expect(sideMolecules(kept.reactant, [m1], doc.model).size).toBe(1);
  });

  it("puts no numbers on a molecule no longer its drawing's, and takes off those it had", () => {
    const { doc, kept } = page();
    const shown = ops.addStructureMaps(doc, [kept]).doc;
    // (the product's molecule tied to a drawing as it was before, not as it is: no longer its)
    const untied = { ...shown, molecules3d: shown.molecules3d!.map((m) => (m.id === 2 ? { ...m, drawnAs: "another drawing" } : m)) };
    const { numbers, touched } = numbers3d(untied.structureMaps!, untied.molecules3d!, untied.model);
    expect(numbers.has(2)).toBe(false);
    expect(touched.has(2)).toBe(true);
    const again = ops.setStructureMaps(untied, untied.structureMaps!);
    const m2 = again.molecules3d!.find((m) => m.id === 2)!;
    expect(m2.atoms.every((a) => a.map == null)).toBe(true);
    expect(m2.atomNumbers).toBeUndefined();
    expect(again.molecules3d!.find((m) => m.id === 1)!.atoms.every((a) => (a.map ?? 0) > 0)).toBe(true);
  });
});

describe("a partial atom map", () => {
  it("is put on the drawing, a page's and an arrow's alike: its paired heavy atoms numbered, the others bare, no reacting centres", () => {
    const { doc } = page();
    const shown = ops.addStructureMaps(doc, [partial]).doc;
    const numbered = shown.model.atoms.filter((a) => a.map).map((a) => a.id);
    expect(numbered.length).toBe(10);
    // (the product's C1, paired with nothing, bare - and the one Before atom it was paired with in the whole map)
    expect(numbered).not.toContain(11);
    expect(shown.model.bonds.every((b) => b.reactingCentre == null)).toBe(true);
    const arrowed = ops.setAtomMap({ ...doc, arrows: [{ id: 1, x: 0, y: 0, angle: 0, length: 3 * L }] }, 1, partial);
    expect(arrowed.model.atoms.filter((a) => a.map).map((a) => a.id).sort()).toEqual([...numbered].sort());
    expect(arrowed.model.bonds.every((b) => b.reactingCentre == null)).toBe(true);
  });

  it("is not written in 3D, said why; a complete one is", () => {
    const { doc, kept } = page();
    expect(exportRefusal(partial, doc.model)).toMatch(/Every atom must be mapped.*partial/);
    expect(exportRefusal(kept, doc.model)).toBeNull();
    expect(exportRefusal(undefined, doc.model)).toMatch(/no atom map/);
  });

  it("is not kept beside a complete one: where any map is complete, only the complete ones are", () => {
    const { doc } = page();
    const da = dielsAlder();
    const result = mapReaction({ reactants: [da.reactants[0]], products: [da.product] });
    if ("error" in result) throw new Error(result.message);
    const c1 = da.productOrder.indexOf("C1");
    // (a second map, the first's with C1 paired with none, put first: partial, beside the complete one)
    const mixed = { ...result, maps: [result.maps[0].map((r, j) => (j === c1 ? -1 : r)), result.maps[0]], complete: [false, true] };
    const rFrom = R_NAMES.map((k) => R_ID[k] ?? null);
    const pFrom = da.productOrder.map((k) => P_ID[k] ?? null);
    const k = keptMap(doc.model, mixed, [{ molecule: da.reactants[0], drawnFrom: rFrom }], [{ molecule: da.product, drawnFrom: pFrom }]);
    expect(k.complete).toBe(true);
    expect(k.maps).toEqual([result.maps[0]]);
  });

  it("counts the atoms it does not pair, by element", () => {
    const da = dielsAlder();
    const hs = da.productOrder.flatMap((n, j) => (n.startsWith("H") ? [j] : [])).slice(0, 2);
    const two = { ...partial, maps: [partial.maps[0].map((r, j) => (hs.includes(j) ? -1 : r))], chosen: 0 };
    expect(unpairedSaid(two, ["Before", "After"])).toBe("Not mapped: C, 2 H of Before; C, 2 H of After");
    // (with no carbon among them, all alphabetically, as Hill has it: H before O)
    const noCarbon = { ...two, reactant: { ...two.reactant, atoms: two.reactant.atoms.map((a) => (a.el === "C" ? { ...a, el: "O" } : a)) }, product: { ...two.product, atoms: two.product.atoms.map((a) => (a.el === "C" ? { ...a, el: "O" } : a)) } };
    expect(unpairedSaid(noCarbon, ["Before", "After"])).toBe("Not mapped: 2 H, O of Before; 2 H, O of After");
  });
});

describe("an atom map's numbers on a molecule's conformers", () => {
  it("number each frame as the geometry the map was made on: a conformer with a CH2's hydrogens in each other's places has their numbers swapped too", () => {
    const { doc, kept } = page();
    const [m1] = doc.molecules3d!;
    const h1a = R_NAMES.indexOf("H1a");
    const h1b = R_NAMES.indexOf("H1b");
    // (frame 1: as the first, the two hydrogens of C1 each where the other was)
    const xyz = m1.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const swapped = [...xyz];
    for (let d = 0; d < 3; d++) [swapped[3 * h1a + d], swapped[3 * h1b + d]] = [swapped[3 * h1b + d], swapped[3 * h1a + d]];
    const withFrames = { ...doc, molecules3d: doc.molecules3d!.map((m) => (m.id === 1 ? { ...m, frames: [xyz, swapped] } : m)) };
    const shown = ops.addStructureMaps(withFrames, [kept]).doc;
    const m = shown.molecules3d!.find((x) => x.id === 1)!;
    const first = Array.from(atomNumbersOf(m, "map", 0));
    expect(Array.from(atomNumbersOf(m, "map", 1))).toEqual(first);
    const second = Array.from(atomNumbersOf(m, "map", 2));
    expect([second[h1a], second[h1b]]).toEqual([first[h1b], first[h1a]]);
    second.forEach((k, i) => i !== h1a && i !== h1b && expect(k).toBe(first[i]));
    // (Before's three frames by After's one: three pairs, said before any is made)
    expect(conformersSaid(kept, shown.molecules3d!, shown.model)).toEqual(["Conformers: 3 × 1 = 3 pairs"]);
    // (a frame not numbered: said, of its side)
    const unresolved = { ...shown, molecules3d: shown.molecules3d!.map((x) => (x.id === 1 ? { ...x, mapFrames: [x.mapFrames![0], null] } : x)) };
    expect(conformersSaid(kept, unresolved.molecules3d!, unresolved.model)).toEqual(["Conformers: 3 × 1 = 3 pairs", "Not numbered: 1 of 3 conformers of Before"]);
  });

  it("numbers the new conformers of a mapped structure's molecule as they come, in the same step - 3D structure made again", () => {
    const { doc, kept } = page();
    const store = createWorkspaceDocument();
    store.reset(ops.addStructureMaps(doc, [kept]).doc);
    const h1a = R_NAMES.indexOf("H1a");
    const h1b = R_NAMES.indexOf("H1b");
    store.edit("conformers", (d) => ({
      ...d,
      molecules3d: d.molecules3d!.map((m) => {
        if (m.id !== 1) return m;
        const xyz = m.atoms.flatMap((a) => [a.x, a.y, a.z]);
        for (let k = 0; k < 3; k++) [xyz[3 * h1a + k], xyz[3 * h1b + k]] = [xyz[3 * h1b + k], xyz[3 * h1a + k]];
        return { ...m, frames: [xyz] };
      }),
    }));
    const m = store.getState().molecules3d!.find((x) => x.id === 1)!;
    const first = Array.from(atomNumbersOf(m, "map", 0));
    const second = Array.from(atomNumbersOf(m, "map", 1));
    expect(m.mapFrames?.length).toBe(1);
    expect([second[h1a], second[h1b]]).toEqual([first[h1b], first[h1a]]);
  });

  it("numbers a mapped structure's molecule in 3D made anew - one that was not there before - in the same step", () => {
    const { doc, kept } = page();
    const store = createWorkspaceDocument();
    store.reset(ops.addStructureMaps(doc, [kept]).doc);
    const was = store.getState().molecules3d!.find((x) => x.id === 1)!;
    const h1a = R_NAMES.indexOf("H1a");
    const h1b = R_NAMES.indexOf("H1b");
    // (3D structure made again: the old molecule gone, a new one, of another id and with no numbers, in its place - its second frame with H1a and H1b swapped)
    const xyz = was.atoms.flatMap((a) => [a.x, a.y, a.z]);
    for (let k = 0; k < 3; k++) [xyz[3 * h1a + k], xyz[3 * h1b + k]] = [xyz[3 * h1b + k], xyz[3 * h1a + k]];
    const { mapFrames: _f, ...rest } = was;
    const anew: Molecule3D = { ...rest, id: 99, atoms: was.atoms.map(({ map: _n, ...a }) => a), frames: [xyz] };
    store.edit("3d structure", (d) => ({ ...d, molecules3d: [...d.molecules3d!.filter((m) => m.id !== 1), anew] }));
    const m = store.getState().molecules3d!.find((x) => x.id === 99)!;
    const first = Array.from(atomNumbersOf(m, "map", 0));
    const second = Array.from(atomNumbersOf(m, "map", 1));
    expect(first).toEqual(Array.from(atomNumbersOf(was, "map", 0)));
    expect(m.mapFrames?.length).toBe(1);
    expect([second[h1a], second[h1b]]).toEqual([first[h1b], first[h1a]]);
  });

  it("show none on a frame whose numbering is not resolved, nor on a frame past those numbered", () => {
    const m = { atoms: [{ el: "C", x: 0, y: 0, z: 0, map: 1 }, { el: "O", x: 1, y: 0, z: 0, map: 2 }], mapFrames: [null, [2, 1]] };
    expect(Array.from(atomNumbersOf(m as never, "map", 0))).toEqual([1, 2]);
    expect(Array.from(atomNumbersOf(m as never, "map", 1))).toEqual([0, 0]);
    expect(Array.from(atomNumbersOf(m as never, "map", 2))).toEqual([2, 1]);
    expect(Array.from(atomNumbersOf(m as never, "map", 3))).toEqual([0, 0]);
    // (a frame's numbers not one for each atom: none shown)
    expect(Array.from(atomNumbersOf({ ...m, mapFrames: [[1]] } as never, "map", 1))).toEqual([0, 0]);
    // (another kind: the atoms' own, whatever the frame)
    expect(Array.from(atomNumbersOf(m as never, "order", 2))).toEqual([1, 2]);
  });
});

describe("an atom map renumbered", () => {
  /** The drawing's order of atoms, by id: as `page` draws them, or with Before's six carbons taken in reverse. */
  const drawnOrder = (reverse = false) => {
    const ids = [1, 2, 3, 4, 5, 6];
    return new Map((reverse ? [...ids].reverse() : ids).map((id, i) => [id, i]));
  };
  const named = (numbers: readonly number[]) => Object.fromEntries(R_NAMES.map((k, i) => [k, numbers[i]]));

  it("numbers Before's heavy atoms in IUPAC's order, then each one's hydrogens in its turn - every number once, however it was drawn", () => {
    const { kept } = page();
    // (Before is butadiene, C1=C2-C3=C4, and ethylene, C5=C6: each molecule numbered as IUPAC numbers it - foundation part 16a - the
    //  molecules in the drawing's order)
    const sorted = (xs: number[]) => xs.sort((p, q) => p - q);
    const n = named(renumbered(kept, drawnOrder()));
    expect(sorted([n.C1, n.C4])).toEqual([1, 4]);
    expect(sorted([n.C2, n.C3])).toEqual([2, 3]);
    expect(sorted([n.C5, n.C6])).toEqual([5, 6]);
    // (drawn the other way round: ethylene first)
    const r = named(renumbered(kept, drawnOrder(true)));
    expect(sorted([r.C5, r.C6])).toEqual([1, 2]);
    expect(sorted([r.C1, r.C4])).toEqual([3, 6]);
    // (the hydrogens after the heavy atoms, by the number of the atom each is on: those on 1 first)
    const onOne = r.C5 === 1 ? ["H5a", "H5b"] : ["H6a", "H6b"];
    expect(sorted(onOne.map((k) => r[k]))).toEqual([7, 8]);
    const all = renumbered(kept, drawnOrder(true));
    expect([...all].sort((p, q) => p - q)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    // (numbers kept on the map, but not one for each of Before's atoms: not taken - the map's own instead)
    const own = beforeNumbers({ ...kept, numbers: undefined });
    expect(beforeNumbers({ ...kept, numbers: [1, 2] })).toEqual(own);
    expect(beforeNumbers({ ...kept, numbers: [...all] })).toEqual([...all]);
  });

  it("is what the drawing, 3D and the export show, After's atoms taking their partners' - but not on a partial map", () => {
    const { kept } = page();
    const numbers = renumbered(kept, drawnOrder(true));
    const map = { ...kept, numbers };
    expect(beforeNumbers(map)).toEqual(numbers);
    const n = sideNumbers(map);
    const mapping = map.maps[map.chosen];
    n.after.forEach((k, j) => expect(k).toBe(numbers[mapping[j]]));
    // (on the drawing: the atom numbered 1 shows 1)
    const one = R_NAMES[numbers.indexOf(1)] as keyof typeof R_ID;
    expect(mapMarks(map, page().doc.model).numbers.get(R_ID[one])).toBe(1);
    // (in the export, the atom numbered 1 written first, where it is in 3D)
    const records = readSDfile(mappedPairSdf(map, "da"));
    const first = kept.reactant.atoms[numbers.indexOf(1)];
    expect([records[0].atoms[0].x, records[0].atoms[0].y, records[0].atoms[0].z]).toEqual([first.x, first.y, first.z].map((v) => Number(v.toFixed(4))));
    // (a partial map keeps its own: those it pairs, as it holds them)
    expect(beforeNumbers({ ...partial, numbers })).toEqual(beforeNumbers(partial));
  });

  it("shows a renumbered map's texts - a parent's locants where they are not the numbers - on Before's atoms and their partners", () => {
    const { kept } = page();
    const numbers = renumbered(kept, drawnOrder());
    // (butadiene and ethylene: every locant is its number, so none shown otherwise)
    expect(renumberedTexts(kept, drawnOrder()).every((t) => t == null)).toBe(true);
    // (a text given to C1: shown on it and on the product atom it becomes)
    const c1 = R_NAMES.indexOf("C1");
    const texts = kept.reactant.atoms.map((_, i) => (i === c1 ? { base: "4a" } : null));
    const marks = mapMarks({ ...kept, numbers, texts }, page().doc.model);
    expect(marks.texts.get(R_ID.C1)).toEqual({ base: "4a" });
    const mapping = kept.maps[kept.chosen];
    const j = mapping.indexOf(c1);
    expect(marks.texts.get(kept.product.drawnFrom[j]!)).toEqual({ base: "4a" });
    // (two naphthalenes in one reaction: only the first shows its letters - no text repeats)
    const twoNaphthalenes = {
      ...kept,
      reactant: {
        atoms: Array.from({ length: 20 }, (_, i) => ({ el: "C", x: i, y: 0, z: 0 })),
        bonds: [0, 10].flatMap((o) => [
          [0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 5, 2], [5, 6, 1], [6, 7, 2], [7, 8, 1], [8, 9, 2], [9, 0, 1], [4, 9, 1],
        ].map(([a, b, order]) => ({ a1: a + o, a2: b + o, order }))),
        drawnFrom: Array.from({ length: 20 }, (_, i) => i + 100),
      },
    };
    const shown = renumberedTexts(twoNaphthalenes as never, new Map()).filter((t) => t != null).map((t) => t!.base).sort();
    expect(shown).toEqual(["4a", "8a"]);
    // (not renumbered: no texts, whatever the map holds)
    expect(mapMarks({ ...kept, numbers: undefined, texts }, page().doc.model).texts.size).toBe(0);
  });

  it("says under Renumber atoms whether a rule of IUPAC's decided every number, or names those Meno's own order decided", () => {
    const { kept } = page();
    const done = { ...kept, ...renumbering(kept, drawnOrder()) };
    // (butadiene and ethylene: every number by a rule; the one pass gives what the two functions give)
    expect(done.own).toEqual([]);
    expect(done.numbers).toEqual(renumbered(kept, drawnOrder()));
    expect(done.texts).toEqual(renumberedTexts(kept, drawnOrder()));
    expect(numberingSaid(done)).toBe("IUPAC numbering");
    // (some by Meno's own order: named by the numbers they show, in order; more than six, counted)
    const heavy = kept.reactant.atoms.map((a, i) => (a.el === "H" ? -1 : i)).filter((i) => i >= 0);
    const two = [heavy[3], heavy[0]];
    const shown = two.map((i) => done.numbers![i]).sort((p, q) => p - q);
    expect(numberingSaid({ ...done, own: two })).toBe(`IUPAC numbering, except ${shown[0]} and ${shown[1]} (Meno's own order)`);
    expect(numberingSaid({ ...done, own: [heavy[2]] })).toBe(`IUPAC numbering, except ${done.numbers![heavy[2]]} (Meno's own order)`);
    const three = [heavy[0], heavy[1], heavy[2]];
    const s3 = three.map((i) => done.numbers![i]).sort((p, q) => p - q);
    expect(numberingSaid({ ...done, own: three })).toBe(`IUPAC numbering, except ${s3[0]}, ${s3[1]} and ${s3[2]} (Meno's own order)`);
    const many = kept.reactant.atoms.map((_, i) => i).slice(0, 7);
    expect(numberingSaid({ ...done, own: many })).toBe("IUPAC numbering, except 7 atoms (Meno's own order)");
    // (nothing said where it was not renumbered so - the drawing's order, a version's before this - nor of a partial map)
    expect(numberingSaid(kept)).toBeNull();
    expect(numberingSaid({ ...done, own: undefined })).toBeNull();
    expect(numberingSaid({ ...done, complete: false })).toBeNull();
  });

  it("shows the same texts on the molecules in 3D, by number, Before's and After's alike - and takes them off with the map", () => {
    const { doc, kept } = page();
    const numbers = renumbered(kept, drawnOrder());
    const c1 = R_NAMES.indexOf("C1");
    const texts = kept.reactant.atoms.map((_, i) => (i === c1 ? { base: "4a" } : null));
    const map = { ...kept, numbers, texts };
    const { doc: shown } = ops.addStructureMaps(doc, [map]);
    const [before3d, after3d] = shown.molecules3d!;
    expect(before3d.mapTexts).toEqual([[numbers[c1], { base: "4a" }]]);
    expect(after3d.mapTexts).toEqual([[numbers[c1], { base: "4a" }]]);
    // (drawn so on the balls: the atom numbered as C1 shows 4a, the rest their numbers)
    const glyphs = atomGlyphsOf(before3d, "map");
    expect(glyphsWidth(glyphs[c1])).toBe(2);
    expect(glyphs[c1]).toBe(glyphCode(numbers[c1], { base: "4a" }));
    const other = numbers.findIndex((k, i) => i !== c1 && k >= 10);
    expect(glyphs[other]).toBe(glyphCode(numbers[other]));
    // (hidden: no texts left on them)
    const hidden = ops.setStructureMaps(shown, [{ id: 1, map: { ...map, shown: false } }]);
    expect(hidden.molecules3d!.every((m) => m.mapTexts == null)).toBe(true);
  });

  it("keeps each map's texts on its own molecules in 3D: two maps on one page both number from 1", () => {
    const a = page();
    const b = page(100);
    const numbers = renumbered(a.kept, drawnOrder());
    const c1 = R_NAMES.indexOf("C1");
    const mapA = { ...a.kept, numbers, texts: a.kept.reactant.atoms.map((_, i) => (i === c1 ? { base: "4a" } : null)) };
    const doc = {
      ...a.doc,
      model: { atoms: [...a.doc.model.atoms, ...b.doc.model.atoms], bonds: [...a.doc.model.bonds, ...b.doc.model.bonds] } as Model,
      molecules3d: [...a.doc.molecules3d!, ...b.doc.molecules3d!],
      nextId: 300,
      nextMolecule3dId: 300,
    };
    const { doc: shown } = ops.addStructureMaps(doc, [mapA, b.kept]);
    const byId = new Map(shown.molecules3d!.map((m) => [m.id, m]));
    expect(byId.get(1)!.mapTexts).toEqual([[numbers[c1], { base: "4a" }]]);
    expect(byId.get(2)!.mapTexts).toEqual([[numbers[c1], { base: "4a" }]]);
    // (the second map's molecules carry the same number, its atoms their own: no 4a on them)
    expect(byId.get(101)!.atoms.some((x) => x.map === numbers[c1])).toBe(true);
    expect(byId.get(101)!.mapTexts).toBeUndefined();
    expect(byId.get(102)!.mapTexts).toBeUndefined();
  });

  it("numbers by isotopes - of a hydrogen too - and by configuration where they decide a tie (P-14.4 (i), (j))", () => {
    const { kept } = page();
    type Reactant = typeof kept.reactant;
    const withReactant = (atoms: Reactant["atoms"], bonds: [number, number][]) => ({
      ...kept,
      reactant: { atoms, bonds: bonds.map(([a1, a2]) => ({ a1, a2, order: 1 })), drawnFrom: atoms.map(() => null) },
    });
    const c = (x: number, y: number, z = 0, el = "C") => ({ el, x, y, z });
    // (propane, its last carbon 13C: that carbon is 1)
    const labelled = withReactant([c(0, 0), c(1.25, 0.8), { ...c(2.5, 0), isotope: 13 }], [[0, 1], [1, 2]]);
    const r = renumbering(labelled, new Map());
    expect(r.numbers!.slice(0, 3)).toEqual([3, 2, 1]);
    expect(r.own).toEqual([]);
    // (propane with its hydrogens, one on the last carbon 2H: that carbon is 1)
    const h = (x: number, y: number, z: number) => c(x, y, z, "H");
    const deuterated = withReactant(
      [c(0, 0), c(1.25, 0.8), c(2.5, 0), h(-0.5, 0.5, 0.8), h(-0.5, 0.5, -0.8), h(0, -1, 0), h(1.25, 1.4, 0.9), h(1.25, 1.4, -0.9), h(3, 0.5, 0.8), { ...h(3, 0.5, -0.8), isotope: 2 }, h(2.5, -1, 0)],
      [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5], [1, 6], [1, 7], [2, 8], [2, 9], [2, 10]],
    );
    expect(renumbering(deuterated, new Map()).numbers!.slice(0, 3)).toEqual([3, 2, 1]);
    // (meso-2,4-dichloropentane, drawn both ways round: its R centre is 2 - by atom order alone, one drawing would give it 4)
    const rAt: number[] = [];
    for (const side of [1, -1]) {
      const meso = withReactant(
        [c(0, 0), c(1.25, 0.75), c(2.5, 0), c(3.75, 0.75), c(5, 0), c(1.25, 1.5, side, "Cl"), c(3.75, 1.5, side, "Cl"), h(1.25, 1.5, -side), h(3.75, 1.5, -side)],
        [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [3, 6], [1, 7], [3, 8]],
      );
      const cip = cipIn3d({ atoms: meso.reactant.atoms, bonds: meso.reactant.bonds, xyz: meso.reactant.atoms.flatMap((x) => [x.x, x.y, x.z]) });
      const rCentre = [1, 3].find((i) => cip.atoms[i] === "R")!;
      expect(cip.atoms[4 - rCentre]).toBe("S");
      const done = renumbering(meso, new Map());
      expect(done.numbers![rCentre]).toBe(2);
      expect(done.own).toEqual([]);
      rAt.push(rCentre);
    }
    expect(new Set(rAt).size).toBe(2);
  });

  it("leaves a molecule too large to number while the page waits as Meno's own, at once", () => {
    const { kept } = page();
    const n = NUMBERING_ATOMS_BUDGET + 1;
    const big = {
      ...kept,
      reactant: {
        atoms: Array.from({ length: n }, (_, i) => ({ el: i % 3 ? "C" : "O", x: i, y: i % 2, z: 0 })),
        bonds: Array.from({ length: n - 1 }, (_, i) => ({ a1: i, a2: i + 1, order: 1 })),
        drawnFrom: Array.from({ length: n }, () => null),
      },
    };
    const done = renumbering(big, new Map());
    expect(done.own).toHaveLength(n);
    expect(numberingSaid({ ...big, ...done })).toBe(`IUPAC numbering, except ${n} atoms (Meno's own order)`);
  });

  it("is kept in the workspace's file, and numbers that are not each of 1 to n once are left out", () => {
    const { kept } = page();
    const numbers = renumbered(kept, drawnOrder(true));
    expect(readStructureMaps([{ map: { ...kept, numbers } }]).maps[0].map.numbers).toEqual(numbers);
    expect(readStructureMaps([{ map: { ...kept, numbers: numbers.map(() => 1) } }]).maps[0].map.numbers).toBeUndefined();
    expect(readStructureMaps([{ map: { ...kept, numbers: numbers.slice(1) } }]).maps[0].map.numbers).toBeUndefined();
  });

  it("keeps what its atoms show for their numbers and those Meno's own order numbered, with the numbers only, each read whole or left out", () => {
    const { kept } = page();
    const c1 = R_NAMES.indexOf("C1");
    const done = { ...kept, ...renumbering(kept, drawnOrder()), texts: kept.reactant.atoms.map((_, i) => (i === c1 ? { base: "3a", sup: "1" } : null)), own: [2, 0] };
    const back = readStructureMaps(JSON.parse(JSON.stringify([{ map: done }]))).maps[0].map;
    expect(back.texts).toEqual(done.texts);
    expect(back.own).toEqual([2, 0]);
    expect(numberingSaid(back)).toBe(numberingSaid(done));
    // (without numbers, neither; a text of another shape, or an atom not there, leaves that one out)
    const bare = readStructureMaps([{ map: { ...done, numbers: undefined } }]).maps[0].map;
    expect([bare.texts, bare.own]).toEqual([undefined, undefined]);
    expect(readStructureMaps([{ map: { ...done, texts: done.texts!.slice(1) } }]).maps[0].map.texts).toBeUndefined();
    expect(readStructureMaps([{ map: { ...done, texts: done.texts!.map((t) => (t ? { base: 4 } : t)) } }]).maps[0].map.texts).toBeUndefined();
    expect(readStructureMaps([{ map: { ...done, own: [kept.reactant.atoms.length] } }]).maps[0].map.own).toBeUndefined();
    expect(readStructureMaps([{ map: { ...done, own: [1, 1] } }]).maps[0].map.own).toBeUndefined();
  });
});

describe("an atom map's conformers paired", () => {
  it("pairs all of each side's conformers within the most there may be, and past it the k of each that keeps within it", () => {
    expect(MOST_PAIRS).toBe(1000);
    expect(pairedCounts(6, 3)).toEqual([6, 3]);
    expect(pairedCounts(40, 25)).toEqual([40, 25]);
    // (40 by 100: 31 of each, 961 pairs; a side of two kept whole, the other cut to 500)
    expect(pairedCounts(40, 100)).toEqual([31, 31]);
    expect(pairedCounts(2, 3000)).toEqual([2, 500]);
    expect(pairedCounts(1001, 1)).toEqual([1000, 1]);
  });

  it("says where the pairs are more than there may be at once, and not where they are just as many", () => {
    const said = (n: number) => {
      const { doc, kept } = withConformers(Array.from({ length: n }, (_, i) => -1 - i / 1000));
      return conformersSaid(kept, doc.molecules3d!, doc.model)[0];
    };
    expect(said(MOST_PAIRS)).toBe(`Conformers: ${MOST_PAIRS} × 1 = ${MOST_PAIRS} pairs`);
    expect(said(MOST_PAIRS + 1)).toBe(`Conformers: ${MOST_PAIRS + 1} × 1 = ${MOST_PAIRS + 1} pairs, more than ${MOST_PAIRS} at once`);
  });

  /** `page` with Before's molecule given frames - each the first's geometry, its energy as given, in hartrees - and After's none. */
  const withConformers = (energies: number[]) => {
    const { doc, kept } = page();
    const m1 = doc.molecules3d!.find((m) => m.id === 1)!;
    const xyz = m1.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const frames = energies.slice(1).map(() => [...xyz]);
    return { doc: { ...doc, molecules3d: doc.molecules3d!.map((m) => (m.id === 1 ? { ...m, frames, energies } : m)) }, kept };
  };

  it("takes Before's frames by After's, lowest energy first - its own first frame among them - and none where there is but one pair", () => {
    const { doc, kept } = withConformers([-1.2, -1.5, -1.1, -1.4]);
    const p = conformerPairs(kept, doc.molecules3d!, doc.model)!;
    expect(p.of).toEqual([4, 1]);
    expect(p.before).toEqual([1, 3, 0, 2]);
    expect(p.after).toEqual([0]);
    const one = page();
    expect(conformerPairs(one.kept, one.doc.molecules3d!, one.doc.model)).toBeNull();
    // (a partial map pairs none)
    expect(conformerPairs(partial, doc.molecules3d!, doc.model)).toBeNull();
  });

  it("writes each pair as the map's own two are, in the reactants' numbering - and none where a frame paired is gone", () => {
    const { doc, kept } = withConformers([-1.2, -1.5]);
    const map = { ...kept, pairs: { before: [1, 0], after: [0] } };
    const records = readSDfile(pairedSdf(map, doc.molecules3d!, doc.model, "da")!);
    expect(records.length).toBe(4);
    const own = readSDfile(mappedPairSdf(kept, "da"));
    // (each reactant record, a frame of the same geometry here, as the map's own reactant; each product, as its product)
    for (const k of [0, 2]) expect(records[k].atoms.map((a) => [a.symbol, a.x, a.y, a.z])).toEqual(own[0].atoms.map((a) => [a.symbol, a.x, a.y, a.z]));
    for (const k of [1, 3]) expect(records[k].atoms.map((a) => a.symbol)).toEqual(own[1].atoms.map((a) => a.symbol));
    expect(pairedSdf({ ...map, pairs: { before: [5], after: [0] } }, doc.molecules3d!, doc.model, "da")).toBeNull();
  });

  it("is kept in the workspace's file", () => {
    const { kept } = page();
    expect(readStructureMaps([{ map: { ...kept, pairs: { before: [1, 0], after: [0] } } }]).maps[0].map.pairs).toEqual({ before: [1, 0], after: [0] });
    expect(readStructureMaps([{ map: { ...kept, pairs: { before: [], after: [0] } } }]).maps[0].map.pairs).toBeUndefined();
  });
});

describe("an arrow's map in 3D, as a map between structures is", () => {
  const ARROW = { id: 1, x: 0, y: 0, angle: 0, length: 3 * L };

  /** Each drawn atom's number on the drawing against the one on the ball made from it, in every molecule still its drawing's: those that differ. */
  const disagree = (doc: WorkspaceDocument) => {
    const drawn = new Map(doc.model.atoms.map((a) => [a.id, a.map ?? 0]));
    return (doc.molecules3d ?? []).flatMap((m) =>
      linkOf(m, doc.model) !== "live" ? [] : m.drawnFrom!.flatMap((id, i) => (id == null || (m.atoms[i].map ?? 0) === drawn.get(id) ? [] : [`atom ${id}: drawing ${drawn.get(id)}, ball ${m.atoms[i].map ?? 0}`])),
    );
  };

  it("gives the molecules in 3D the numbers the page's route gives them: one function, one answer", () => {
    const { doc, kept } = page();
    const byPage = ops.addStructureMaps(doc, [kept]).doc;
    const byArrow = ops.setAtomMap({ ...doc, arrows: [ARROW] }, 1, kept);
    expect(byArrow.molecules3d).toEqual(byPage.molecules3d);
    expect(byArrow.model).toEqual(byPage.model);
    expect(byArrow.molecules3d!.map((m) => m.atoms.filter((a) => a.map).length)).toEqual([16, 16]);
    expect(disagree(byArrow)).toEqual([]);
  });

  it("numbers each conformer of its molecules as the geometry it was made on: a CH2's hydrogens in each other's places swap numbers, the heavy atoms keep theirs", () => {
    const { doc, kept } = page();
    const h1a = R_NAMES.indexOf("H1a");
    const h1b = R_NAMES.indexOf("H1b");
    const m1 = doc.molecules3d!.find((m) => m.id === 1)!;
    const xyz = m1.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const swapped = [...xyz];
    for (let d = 0; d < 3; d++) [swapped[3 * h1a + d], swapped[3 * h1b + d]] = [swapped[3 * h1b + d], swapped[3 * h1a + d]];
    // (a third frame with the two hydrogens on one point: no swap sets C1 as it was - not resolved)
    const squashed = [...xyz];
    for (let d = 0; d < 3; d++) squashed[3 * h1a + d] = squashed[3 * h1b + d];
    const store = createWorkspaceDocument();
    store.reset({ ...doc, arrows: [ARROW] });
    store.edit("map atoms", (d) => ops.setAtomMap(d, 1, kept));
    // (*3D structure* made again on the mapped reactant: its conformers numbered in that step)
    store.edit("conformers", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => (m.id === 1 ? { ...m, frames: [swapped, squashed] } : m)) }));
    const m = store.getState().molecules3d!.find((x) => x.id === 1)!;
    const first = Array.from(atomNumbersOf(m, "map", 0));
    const second = Array.from(atomNumbersOf(m, "map", 1));
    expect([second[h1a], second[h1b]]).toEqual([first[h1b], first[h1a]]);
    second.forEach((k, i) => i !== h1a && i !== h1b && expect(k).toBe(first[i]));
    expect(m.mapFrames![1]).toBeNull();
    expect(Array.from(atomNumbersOf(m, "map", 2)).every((k) => k === 0)).toBe(true);
    expect(conformersSaid(kept, store.getState().molecules3d!, store.getState().model)).toEqual(["Conformers: 3 × 1 = 3 pairs", "Not numbered: 1 of 3 conformers of Before"]);
  });

  it("numbers on a partial map's molecules the atoms it pairs, alike on the drawing; the rest show none on either", () => {
    const { doc } = page();
    const shown = ops.setAtomMap({ ...doc, arrows: [ARROW] }, 1, partial);
    expect(shown.molecules3d!.map((m) => m.atoms.filter((a) => a.map).length)).toEqual([15, 15]);
    expect(disagree(shown)).toEqual([]);
    // (the product's C1, paired with none: bare on the drawing and on its ball)
    const after3d = shown.molecules3d!.find((m) => m.id === 2)!;
    expect(after3d.atoms[after3d.drawnFrom!.indexOf(11)].map).toBeUndefined();
    expect(shown.model.atoms.find((a) => a.id === 11)!.map).toBeUndefined();
  });

  it("A -> B -> C: the middle structure's drawing and its 3D never show the numbers of two maps, whichever was set last, hidden or edited", () => {
    const a = page();
    const c = page(100);
    // (C: a second cyclohexene, drawn at 111 to 116, its molecule in 3D 3; B -> C mapped atom for atom)
    const cAtoms = c.doc.model.atoms.filter((x) => x.id > 110);
    const cBonds = c.doc.model.bonds.filter((x) => x.a > 110);
    const model = { atoms: [...a.doc.model.atoms, ...cAtoms], bonds: [...a.doc.model.bonds, ...cBonds] } as Model;
    const c3d = { ...c.doc.molecules3d!.find((m) => m.id === 102)!, id: 3 };
    const doc: WorkspaceDocument = { ...a.doc, model, molecules3d: [...a.doc.molecules3d!, c3d], nextMolecule3dId: 4, arrows: [ARROW, { ...ARROW, id: 2, x: 8 * L }] };
    const b3d = doc.molecules3d!.find((m) => m.id === 2)!;
    const same = mapReaction({ reactants: [b3d as never], products: [c3d as never] });
    if ("error" in same) throw new Error(same.message);
    const second = keptMap(model, same, [{ molecule: b3d as never, drawnFrom: b3d.drawnFrom! }], [{ molecule: c3d as never, drawnFrom: c3d.drawnFrom! }]);
    expect(second.complete).toBe(true);
    const store = createWorkspaceDocument();
    store.reset(doc);
    const steps: [string, (d: WorkspaceDocument) => WorkspaceDocument][] = [
      ["map A -> B", (d) => ops.setAtomMap(d, 1, a.kept)],
      ["map B -> C", (d) => ops.setAtomMap(d, 2, second)],
      ["hide B -> C", (d) => ops.setAtomMap(d, 2, { ...second, shown: false })],
      ["show A -> B", (d) => ops.setAtomMap(d, 1, { ...a.kept, shown: true })],
      ["show B -> C", (d) => ops.setAtomMap(d, 2, { ...second, shown: true })],
      ["edit C", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((x) => (x.id === 111 ? { ...x, el: "N" } : x)) } })],
    ];
    const bNumbers: string[] = [];
    for (const [label, step] of steps) {
      store.edit(label, step);
      expect(disagree(store.getState()), label).toEqual([]);
      bNumbers.push(store.getState().molecules3d!.find((m) => m.id === 2)!.atoms.map((x) => x.map ?? 0).join());
    }
    // (B numbered by each map in turn: by A -> B's, then by B -> C's, which numbers it from 1 as its reactant - none while that one is hidden)
    expect(bNumbers[1]).not.toBe(bNumbers[0]);
    expect(bNumbers[2].split(",").every((k) => k === "0")).toBe(true);
    expect(bNumbers[3]).toBe(bNumbers[0]);
    expect(bNumbers[4]).toBe(bNumbers[1]);
    expect(bNumbers[5].split(",").every((k) => k === "0")).toBe(true);
    store.undo();
    expect(disagree(store.getState())).toEqual([]);
    expect(store.getState().molecules3d!.find((m) => m.id === 2)!.atoms.map((x) => x.map ?? 0).join()).toBe(bNumbers[4]);
  });
});
