import { readMolfile } from "../../../../lib/chem/ctfile";
import { HEXAGON } from "../../../../lib/chem/testdata/v3000";
import { drawnGroupsOf } from "../../../../lib/chem/stereoOpen";
import { describe, expect, it, vi } from "vitest";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { layoutOptionsFor, MENO } from "../../../../lib/chem/style";
import type { ChemClient, Conformers } from "../../../../lib/roles/client";
import { writeMolfile3d } from "../../../../lib/chem/molWriter";
import { factor } from "../../../../lib/units";
import type { Model } from "../store/types";
import { PARTS_ALONE_WHY, sharesOf, sharesWithheld, solidOf } from "../utils/molecule3d";
import { joinedStructures } from "../utils/joinedParts";
import { MOST_CONFORMERS, RING_CONFORMERS } from "../../../../lib/chem/conformersSought";
import { WITHIN_3D, type ChemistrySettings } from "../../../../lib/settings/appSettings";
import { covalentLength } from "../../../../lib/chem/metalHolds";
import { vdwRadius } from "../../../../lib/chem/elements";
import { growingJudge } from "./growing";
import { blocksRead } from "./menoIsomers";
import { biarylWedged } from "./testdata/axesDrawn";
import { axesBeside, conformersGrowing, conformersOf, conformersOnPage, firstLookOf, growOn, LOOK_FROM, LOOK_MOST, pageCount, pageRounds, drawnBlocksOf, formulaOf, moleculeOf, placeRow, rowFrom, turnedOver, withinWindow, type Turned } from "./make3d";
import { linkOf, signatureOf } from "../utils/drawnLink";
import { formulaSaid, onlyAdded } from "./formulaSaid";
import { askWords, asksFirst, bareAtomsOf, bareWords, blockOf, blocksOf, blocksStill, standsForMolecule, likeOf, takenOnPage, type Box } from "./blocks3d";

/** Ethanol drawn: C1-C2-O3, a bond's length apart. */
const ethanol: Model = {
  atoms: [
    { id: 11, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 12, x: 1.56, y: 0.9, r: 0.9, el: "C" },
    { id: 13, x: 3.12, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [
    { id: 21, a: 11, b: 12, order: 1 },
    { id: 22, a: 12, b: 13, order: 1 },
  ],
};

/** What Sketchkit answers for it: the drawn atoms, then two of the hydrogens, two conformers. */
const answer: Conformers = {
  atoms: [{ el: "C", charge: 0 }, { el: "C", charge: 0 }, { el: "O", charge: 0 }, { el: "H", charge: 0 }, { el: "H", charge: 0 }],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 0, a2: 3, order: 1 },
    { a1: 2, a2: 4, order: 1 },
  ],
  frames: [
    [0, 0, 0, 1.3, 0.75, 0.1, 2.6, 0, -0.1, -0.9, 0.5, 0, 3.4, 0.5, 0],
    [0, 0, 0.1, 1.3, 0.75, 0, 2.6, 0, 0.2, -0.9, 0.5, 0, 3.4, 0.5, 0],
  ],
  energies: [-0.001, 0.002],
  field: "KF1",
  cip: { atoms: {}, bonds: {} },
  chosen: { atoms: {}, bonds: {} },
  smiles: "CCO",
};

describe("a lone atom made in 3D", () => {
  // (the maintainer, 2026-10-13: a lone atom that stands for a molecule is made in 3D - it was left
  // out, and nothing said; a bare atom is not, and Meno says so in words)
  const lone = (el: string, charge?: number): Model => ({ atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el, ...(charge ? { charge } : {}) }], bonds: [] });

  it("stands for a molecule where it carries H, or is a label Meno knows: CH4, H2O, NH3, THF, Et3N", () => {
    for (const el of ["C", "O", "N", "Cl", "THF", "DMSO", "MeOH", "Et3N"]) expect(standsForMolecule(lone(el)), el).toBe(true);
    // (bare: an ion with no H, a lone metal, a label of nothing known)
    expect(standsForMolecule(lone("Na", 1))).toBe(false);
    expect(standsForMolecule(lone("Cl", -1))).toBe(false);
    expect(standsForMolecule(lone("Fe"))).toBe(false);
    expect(standsForMolecule(lone("R"))).toBe(false);
    expect(standsForMolecule(ethanol)).toBe(true);
  });

  it("is a structure to ask the plugin about where it stands for a molecule, and none where it is bare", () => {
    const [methane] = blocksOf(lone("C"), [1]);
    expect(methane.atoms).toEqual([1]);
    expect(methane.molblock).toContain("V3000");
    expect(blocksOf(lone("Na", 1), [1])).toEqual([]);
  });

  it("is a part of a structure drawn as a step on structures drawn is asked about it, where it is an element's - with no hydrogens a reader would add", () => {
    // (Na+, Cl-, a lone metal: each a block of its own, its valence written as none - a lone Na read as NaH otherwise)
    for (const [el, charge] of [["Na", 1], ["Cl", -1], ["Fe", 0], ["Ca", 2]] as const) {
      const [block, ...more] = drawnBlocksOf(lone(el, charge), [1]);
      expect(more, el).toEqual([]);
      expect(block.molblock, el).toMatch(new RegExp(`M {2}V30 1 ${el} 0\\.0000 0\\.0000 0 0${charge ? ` CHG=${charge}` : ""} VAL=-1\\n`));
    }
    // (one that stands for a molecule as before - HCl - and a label of nothing known, none)
    expect(drawnBlocksOf(lone("Cl"), [1])[0].molblock).not.toContain("VAL=");
    expect(drawnBlocksOf(lone("R"), [1])).toEqual([]);
    // (a water and a methane beside an iron(II) and its chlorides, as a text gives them: H2O and CH4, the ions with none)
    const beside: Model = { atoms: (["O", "C", "Fe", "Cl"] as const).map((el, i) => ({ id: i + 1, x: 4 * i, y: 0, r: 0.9, el, ...(el === "Fe" ? { charge: 2 } : el === "Cl" ? { charge: -1 } : {}) })), bonds: [] };
    expect(blockOf(beside).molblock.split("\n").filter((l) => /^M {2}V30 [1-4] (O|C|Fe|Cl) /.test(l)).map((l) => /VAL=(-?\d+)/.exec(l)?.[1] ?? "")).toEqual(["", "", "-1", "-1"]);
    // (a salt drawn as its ions: each a part, the cation's and the anion's)
    const salt: Model = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: 1.5, y: 0, r: 0.9, el: "N", charge: 1 },
        { id: 3, x: 4, y: 0, r: 0.9, el: "Cl", charge: -1 },
      ],
      bonds: [{ id: 11, a: 1, b: 2, order: 1 }],
    };
    expect(drawnBlocksOf(salt, [1, 2, 3]).map((b) => b.atoms)).toEqual([[1, 2], [3]]);
    expect(blocksOf(salt, [1, 2, 3]).map((b) => b.atoms)).toEqual([[1, 2]]);
  });

  it("is told of, where bare: by itself alone, and named beside others made", () => {
    // (sodium acetate drawn as ions, and chloride beside it)
    const salt: Model = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: 1.5, y: 0, r: 0.9, el: "C" },
        { id: 3, x: 2.3, y: 1.2, r: 0.9, el: "O" },
        { id: 4, x: 2.3, y: -1.2, r: 0.9, el: "O", charge: -1 },
        { id: 5, x: 5, y: 0, r: 0.9, el: "Na", charge: 1 },
        { id: 6, x: 7, y: 0, r: 0.9, el: "Cl", charge: -1 },
        { id: 7, x: 9, y: 0, r: 0.9, el: "Ca", charge: 2 },
      ],
      bonds: [
        { id: 11, a: 1, b: 2, order: 1 },
        { id: 12, a: 2, b: 3, order: 2 },
        { id: 13, a: 2, b: 4, order: 1 },
      ],
    };
    const all = [1, 2, 3, 4, 5, 6, 7];
    expect(blocksOf(salt, all)).toHaveLength(1);
    const bare = bareAtomsOf(salt, all);
    expect(bare.map((a) => a.id)).toEqual([5, 6, 7]);
    // (beside others made: named, and the way to take them along - Make one structure, as the menu names it)
    expect(bareWords(bare, true)).toBe("Na+, Cl\u2212 and Ca2+ were left out: one atom alone has no 3D structure. To take them with their counter-ions, select them together, right-click and choose Make one structure first.");
    expect(bareWords(bare.slice(0, 1), true)).toBe("Na+ was left out: one atom alone has no 3D structure. To take it with its counter-ion, select both, right-click and choose Make one structure first.");
    expect(bareWords(bare.slice(0, 1), false)).toBe("One atom alone has no 3D structure.");
    // (a lone atom of no charge beside others made - a metal - is no counter-ion)
    expect(bareWords([{ id: 8, x: 12, y: 0, r: 0.9, el: "Pd" }], true)).toBe("Pd was left out: one atom alone has no 3D structure. To take it with the structure it belongs to, select both, right-click and choose Make one structure first.");
    // (and that way takes it: Make one structure of the acetate and the Na+ - the menu's own action - and the one block made in 3D
    //  holds every atom of both, the Na+ no bare atom; the Cl- and Ca2+ left apart are still left out, and named)
    const one = joinedStructures(salt, [1, 5]);
    expect(blocksOf(one, all).map((b) => [...b.atoms].sort((p, q) => p - q))).toEqual([[1, 2, 3, 4, 5]]);
    expect(bareAtomsOf(one, all).map((a) => a.id)).toEqual([6, 7]);
    expect(bareWords(bareAtomsOf(one, all), true)).toMatch(/^Cl\u2212 and Ca2\+ were left out/);
  });
});

describe("making a drawn structure in 3D", () => {
  it("knows whether the drawing still holds what it was asked for, as the molecules come back: an undo meanwhile adds none", () => {
    const blocks = blocksOf(ethanol, [12]);
    expect(blocksStill(blocks, ethanol)).toBe(true);
    // moved: still the same structure
    const moved = { ...ethanol, atoms: ethanol.atoms.map((a) => ({ ...a, x: a.x + 5 })) };
    expect(blocksStill(blocks, moved)).toBe(true);
    // something else drawn beside it: still the same
    expect(blocksStill(blocks, { ...ethanol, atoms: [...ethanol.atoms, { id: 99, x: 9, y: 9, r: 0.9, el: "N" }] })).toBe(true);
    // an atom of it undone away, or another element, or a bond gone: not
    expect(blocksStill(blocks, { atoms: ethanol.atoms.filter((a) => a.id !== 13), bonds: ethanol.bonds.filter((b) => b.a !== 13 && b.b !== 13) })).toBe(false);
    expect(blocksStill(blocks, { ...ethanol, atoms: ethanol.atoms.map((a) => (a.id === 13 ? { ...a, el: "N" } : a)) })).toBe(false);
    expect(blocksStill(blocks, { ...ethanol, bonds: ethanol.bonds.slice(1) })).toBe(false);
  });

  it("asks Sketchkit about each structure the atoms are in, its atoms and bonds known by their ids", () => {
    const [block] = blocksOf(ethanol, [12]);
    expect(block.atoms).toEqual([11, 12, 13]);
    expect(block.bonds).toEqual([21, 22]);
    expect(block.molblock).toContain("V3000");
  });

  it("makes the lowest conformer its atoms and the rest its frames, tied to the drawing's atoms", () => {
    const m = moleculeOf(answer, blocksOf(ethanol, [11])[0]);
    expect(m.atoms.map((a) => a.el)).toEqual(["C", "C", "O", "H", "H"]);
    expect(m.atoms[1]).toMatchObject({ x: 1.3, y: 0.75, z: 0.1 });
    expect(m.frames).toEqual([answer.frames[1]]);
    expect(m.energies).toEqual(answer.energies);
    expect(m.drawnFrom).toEqual([11, 12, 13, null, null]);
    expect(m.stereo).toEqual({ atoms: {}, bonds: {} });
    // (what its energies are: the force field the plugin named, as it named it)
    expect(m.made).toEqual({ how: [], energies: "KF1" });
    // (none named - "none" - or no energies: nothing said of them, and nothing kept where the plugin says nothing else)
    expect(moleculeOf({ ...answer, field: "none" }, blocksOf(ethanol, [11])[0]).made).toBeUndefined();
    // (each one's symmetry number, where it has one for each: not of parts searched alone, nor where the drawing says more of its atoms than the answer does)
    const block = blocksOf(ethanol, [11])[0];
    const numbers = answer.frames.map(() => 1);
    expect(moleculeOf({ ...answer, symmetryNumbers: numbers }, block).symmetryNumbers).toEqual(numbers);
    expect(moleculeOf({ ...answer, symmetryNumbers: [...numbers, 1] }, block).symmetryNumbers).toBeUndefined();
    expect(moleculeOf({ ...answer, symmetryNumbers: numbers, partsAlone: true }, block).symmetryNumbers).toBeUndefined();
    expect(moleculeOf({ ...answer, symmetryNumbers: numbers }, { ...block, coordination: [0] }).symmetryNumbers).toBeUndefined();
    expect(moleculeOf({ ...answer, energies: undefined }, blocksOf(ethanol, [11])[0]).made).toBeUndefined();
    const how = [{ label: "Optimised", text: "KF1, at most 300 steps" }];
    expect(moleculeOf({ ...answer, how }, blocksOf(ethanol, [11])[0]).made).toEqual({ how, energies: "KF1" });
    // (and its method, the one line the plugin says it in, kept with it)
    const method = "ETKDG v3 + KF1";
    expect(moleculeOf({ ...answer, how, method }, blocksOf(ethanol, [11])[0]).made).toEqual({ method, how, energies: "KF1" });
  });

  it("keeps each centre's label, and - made with the other stereoisomers - which were left open, so that they are told apart", () => {
    const iso = { ...answer, cip: { atoms: { "1": "R" }, bonds: {} }, chosen: { atoms: { "1": "R" }, bonds: {} } };
    expect(moleculeOf(iso, blocksOf(ethanol, [11])[0], true).stereo).toEqual({ atoms: { 1: "R" }, bonds: {}, chosen: { atoms: [1], bonds: [] } });
    // (made alone: R and S shown only when asked for, as on the drawing)
    expect(moleculeOf(iso, blocksOf(ethanol, [11])[0]).stereo).toEqual({ atoms: { 1: "R" }, bonds: {} });
  });

  it("made again, gives Sketchkit the atoms the one before has where it has them, by their index in the block", () => {
    const before = moleculeOf(answer, blocksOf(ethanol, [11])[0]);
    // (the drawing grown by a chlorine on the carbon, which the one before has not)
    const grown: Model = {
      atoms: [...ethanol.atoms, { id: 14, x: -1.56, y: 0.9, r: 0.9, el: "Cl" }],
      bonds: [...ethanol.bonds, { id: 23, a: 11, b: 14, order: 1 }],
    };
    const [block] = blocksOf(grown, [11]);
    const like = likeOf(block, before);
    expect(Object.keys(like).map(Number).map((k) => block.atoms[k]).sort()).toEqual([11, 12, 13]);
    expect(like[block.atoms.indexOf(12)]).toEqual([1.3, 0.75, 0.1]);
    expect(likeOf(block, { atoms: before.atoms })).toEqual({});
  });

  it("starts each atom on its drawing's atom - a hydrogen on the atom it is bonded to - and lies over the drawing", () => {
    const m = moleculeOf(answer, blocksOf(ethanol, [11])[0]);
    const t = turnedOver(m, ethanol, STYLE_3D);
    const places = solidOf({ ...m, id: 0, at: { x: 0, y: 0 } }, STYLE_3D).frames[0];
    expect(t.flat).toHaveLength(places.length);
    // the hydrogens start where their carbon and oxygen do
    expect(t.flat.slice(9, 12)).toEqual(t.flat.slice(0, 3));
    expect(t.flat.slice(12, 15)).toEqual(t.flat.slice(6, 9));
    // over the drawing: its centre near the drawn atoms' middle
    expect(Math.abs(t.start.x - 1.56)).toBeLessThan(1);
    expect(Math.abs(t.start.y - 0.3)).toBeLessThan(1);
  });
});

describe("placeRow", () => {
  const item = (w: number, height = 1): Turned => ({ turn: [0, 0, 0, 1], start: { x: 0, y: 0 }, reach: { x0: -w / 2, x1: w / 2, y0: -1, y1: 1 }, flat: [], height });
  const drawing: Box = { x0: 0, x1: 4, y0: 0, y1: 2 };

  it("rests beside the drawing, to its right, where that is in view", () => {
    const row = placeRow([item(2), item(2)], drawing, { x0: -20, x1: 20, y0: -20, y1: 20 });
    expect(row.inView).toBe(true);
    expect(row.at[0].x).toBeGreaterThan(4);
    expect(row.at[1].x).toBeGreaterThan(row.at[0].x + 2);
    expect(row.at[0].y).toBe(1);
  });

  it("goes to the left, then below, where the right is out of view", () => {
    const left = placeRow([item(2)], drawing, { x0: -10, x1: 5, y0: -10, y1: 10 });
    expect(left.inView).toBe(true);
    expect(left.at[0].x).toBeLessThan(0);
    const below = placeRow([item(2)], drawing, { x0: -0.5, x1: 4.5, y0: -10, y1: 3 });
    expect(below.inView).toBe(true);
    expect(below.at[0].y).toBeLessThan(0);
  });

  it("counts on a molecule standing up off the page being seen larger, further out, by a camera in perspective", () => {
    const view = { x0: -6, x1: 14, y0: -10, y1: 10 };
    expect(placeRow([item(6, 1)], drawing, view, 60).at[0].x).toBeGreaterThan(4);
    // (standing tall, it would be seen past the view's right edge: so it goes elsewhere)
    expect(placeRow([item(6, 12)], drawing, view, 60).at[0].x).toBeLessThan(4);
    // straight from above (the canvas's camera) it is seen as it is, however tall
    expect(placeRow([item(6, 12)], drawing, view).at[0].x).toBeGreaterThan(4);
  });

  it("keeps clear of what stands on the page: to the first side that is free, never past what is in the way while one is", () => {
    const view = { x0: -30, x1: 30, y0: -20, y1: 20 };
    // (a molecule in 3D just right of the drawing: to the left, its right edge a bond and a half from the drawing's left edge)
    const past = placeRow([item(2)], drawing, view, undefined, [{ x0: 5, x1: 12, y0: -1, y1: 3 }]);
    expect(past.inView).toBe(true);
    expect(past.box.x1).toBeCloseTo(-1.5 * NOMINAL_BOND_LENGTH);
    expect(past.at[0]).toEqual({ x: expect.closeTo(-1.5 * NOMINAL_BOND_LENGTH - 1), y: 1 });
    // (a drawing or an arrow to its right, out to the view's edge: to the left as well)
    const left = placeRow([item(2)], drawing, view, undefined, [{ x0: 5, x1: 29, y0: -1, y1: 3 }]);
    expect(left.at[0].x).toBeLessThan(0);
    // (what is not in its way - above the row - changes nothing)
    expect(placeRow([item(2)], drawing, view, undefined, [{ x0: 5, x1: 12, y0: 5, y1: 8 }]).at).toEqual(placeRow([item(2)], drawing, view).at);
  });

  it("goes on out past what is in its way where no side is free: on the side it goes out least on, a bond and a half beyond it", () => {
    const view = { x0: -30, x1: 30, y0: -20, y1: 20 };
    // (the right taken to 12, the left from -3, below from -1 and above from 3, each to the view's edge but the right)
    const all = [{ x0: 5, x1: 12, y0: -1, y1: 3 }, { x0: -29, x1: -3, y0: -1, y1: 3 }, { x0: -29, x1: 29, y0: -19, y1: -1 }, { x0: -29, x1: 29, y0: 3, y1: 19 }];
    const row = placeRow([item(2)], drawing, view, undefined, all);
    expect(row.inView).toBe(true);
    expect(row.box.x0).toBeCloseTo(12 + 1.5 * NOMINAL_BOND_LENGTH);
  });

  it("says so where it is in view nowhere, and goes to the right", () => {
    const row = placeRow([item(30)], drawing, { x0: -1, x1: 5, y0: -1, y1: 3 });
    expect(row.inView).toBe(false);
    expect(row.at[0].x).toBeGreaterThan(4);
  });
});

describe("how a molecule in 3D stands to its drawing", () => {
  const m = moleculeOf(answer, blocksOf(ethanol, [11])[0]);

  it("is its drawing's while the drawing says the same, wherever its atoms are drawn", () => {
    expect(m.drawnAs).toBe(signatureOf(ethanol, [11, 12, 13]));
    expect(linkOf(m, ethanol)).toBe("live");
    const moved = { ...ethanol, atoms: ethanol.atoms.map((a) => ({ ...a, x: a.x + 5 })) };
    expect(linkOf(m, moved)).toBe("live");
  });

  it("is changed once an atom, a bond or a wedge is, or something is added to it", () => {
    const sulfur = { ...ethanol, atoms: ethanol.atoms.map((a) => (a.id === 13 ? { ...a, el: "S" } : a)) };
    expect(linkOf(m, sulfur)).toBe("changed");
    const double = { ...ethanol, bonds: ethanol.bonds.map((b) => (b.id === 22 ? { ...b, order: 2 as const } : b)) };
    expect(linkOf(m, double)).toBe("changed");
    const wedged = { ...ethanol, bonds: ethanol.bonds.map((b) => (b.id === 21 ? { ...b, stereo: "up" as const } : b)) };
    expect(linkOf(m, wedged)).toBe("changed");
    const longer: Model = {
      atoms: [...ethanol.atoms, { id: 14, x: 4.7, y: 0.9, r: 0.9, el: "C" }],
      bonds: [...ethanol.bonds, { id: 23, a: 13, b: 14, order: 1 }],
    };
    expect(linkOf(m, longer)).toBe("changed");
  });

  it("is gone with its drawing, and is nothing for a molecule made from none", () => {
    expect(linkOf(m, { atoms: [], bonds: [] })).toBe("gone");
    expect(linkOf({ drawnFrom: undefined }, ethanol)).toBeNull();
  });

  it("is made again in a row from where the one before stood", () => {
    const t = (w: number): Turned => ({ turn: [0, 0, 0, 1], start: { x: 0, y: 0 }, reach: { x0: -w / 2, x1: w / 2, y0: -1, y1: 1 }, flat: [], height: 1 });
    const at = rowFrom([t(2), t(4)], { x: 10, y: 3 });
    expect(at[0]).toEqual({ x: 10, y: 3 });
    expect(at[1].x).toBeGreaterThan(10 + 1 + 2);
    expect(at[1].y).toBe(3);
  });
});

describe("takenOnPage", () => {
  it("is each other structure drawn, each arrow and \"+\", and the molecules in 3D given", () => {
    const atom = (id: number, x: number, y: number) => ({ id, x, y, r: 0.9, el: "C" });
    const model = {
      atoms: [atom(1, 0, 0), atom(2, 1.5, 0), atom(3, 10, 0), atom(4, 11.5, 0), atom(5, 20, 0)],
      bonds: [
        { id: 6, a: 1, b: 2, order: 1 as const, stereo: "none" as const },
        { id: 7, a: 3, b: 4, order: 1 as const, stereo: "none" as const },
      ],
    };
    const solid = { x0: 30, x1: 35, y0: -2, y1: 2 };
    const boxes = takenOnPage({ model: model as never, arrows: [{ id: 1, x: 5, y: 5, angle: 0, length: 4 } as never], pluses: [{ id: 1, x: 5, y: -5 } as never] }, [1, 2], [solid]);
    // (the drawing it was made from left out; the other two structures, the arrow, the "+" and the molecule)
    expect(boxes).toHaveLength(5);
    // (each structure as far as its ink: the C-C its bond, from atom to atom, half its line's width round it - no room added; the lone carbon its letters, CH4, written to the right of it)
    const half = layoutOptionsFor(MENO, NOMINAL_BOND_LENGTH, { units: "world" }).lineWidthPx / 2;
    for (const [got, want] of [[boxes[0].x0, 10 - half], [boxes[0].x1, 11.5 + half], [boxes[0].y0, -half], [boxes[0].y1, half]]) expect(got).toBeCloseTo(want, 9);
    expect(boxes[1].x0).toBeLessThan(20);
    expect(boxes[1].x1 - 20).toBeGreaterThan(NOMINAL_BOND_LENGTH / 2);
    // (an arrow and a "+" kept as they were)
    const pad = 0.4 * NOMINAL_BOND_LENGTH;
    expect(boxes[2].x0).toBeCloseTo(3 - pad);
    expect(boxes[2].x1).toBeCloseTo(7 + pad);
    expect(boxes[4]).toBe(solid);
  });
});

describe("a molecule in 3D drawn as a formula", () => {
  /** The worker as these tests have it: what it was asked, and ethane drawn back - its orders found, or not. */
  const worker = (perceived: boolean) => {
    const asked: { perceive?: boolean; molblock?: string }[] = [];
    const ethane = writeMolfile3d([{ el: "C", x: 0, y: 0, z: 0 }, { el: "C", x: 1.5, y: 0, z: 0 }], [{ a1: 0, a2: 1, order: 1 }]);
    const chem = { request: async (_op: string, args: { perceive?: boolean; molblock?: string }) => (asked.push(args), { molblock: ethane, perceived }) } as unknown as ChemClient;
    return { chem, asked };
  };
  /** A chain of carbons, every bond single, as a file of coordinates gives it - said whole without hydrogens, so that these tests are of how a formula is drawn (a skeleton is not: below). */
  const chain = (n: number) => ({
    id: 1,
    atoms: Array.from({ length: n }, (_, i) => ({ el: "C", x: 1.5 * i, y: 0, z: 0 })),
    bonds: Array.from({ length: n - 1 }, (_, i) => ({ a1: i, a2: i + 1, order: 1 })),
    at: { x: 0, y: 0 },
    wholeWithoutH: true as const,
  });

  /** An atom with four oxygens round it, each `d` along the three axes, by single bonds and with no charge. */
  const oxides = (el: string, d: number) => ({
    ...chain(1),
    atoms: [{ el, x: 0, y: 0, z: 0 }, ...[[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(([x, y, z]) => ({ el: "O", x: d * x, y: d * y, z: d * z }))],
    bonds: [1, 2, 3, 4].map((a2) => ({ a1: 0, a2, order: 1 })),
  });
  /** Osmium tetroxide's five atoms, 1.71 A from its metal, whose orders are not read from its shape. */
  const unsettled = oxides("Os", 0.99);

  it("is drawn of one without its hydrogens that can take them in one way only, which is said: of the frame shown, tied by the atoms it has", async () => {
    const asked = worker(true);
    const { wholeWithoutH: _said, ...bent } = chain(3);
    const frame = [0, 0, 0, 1.25, 0.85, 0, 2.5, 0, 0];
    const propane = { ...bent, frames: [frame] };
    const drawn = await formulaOf(async () => asked.chem, propane, 1);
    expect([drawn.model.atoms.map((a) => a.el), drawn.model.bonds.map((b) => b.order), drawn.link.length, drawn.ordersUnknown, drawn.doubtful]).toEqual([["C", "C", "C"], [1, 1], 3, false, []]);
    expect([drawn.added, drawn.unsaid, onlyAdded(drawn)]).toEqual(["Hydrogens added: C3H8.", [], true]);
    expect(formulaSaid(propane as never, drawn)).toBe("Hydrogens added: C3H8.");
    // (in its other frame, in a line, it is not)
    await expect(formulaOf(async () => asked.chem, propane, 0)).rejects.toThrow(/no hydrogens, or lacks some/);
    expect([propane.atoms.length, asked.asked]).toEqual([3, []]);
  });

  it("is not drawn of a skeleton - its hydrogens not there - and nothing is asked", async () => {
    const asked = worker(true);
    // (three carbons in a line, their bonds single: no propane stands so)
    const { wholeWithoutH: _said, ...skeleton } = chain(3);
    await expect(formulaOf(async () => asked.chem, skeleton, 0)).rejects.toThrow(/no hydrogens, or lacks some, so its charge and spin are not known/);
    expect(asked.asked).toEqual([]);
  });

  it("asks a plugin at hand for bond orders its shape does not settle - and says where they are still unknown", async () => {
    const found = worker(true);
    const drawn = await formulaOf(async () => found.chem, unsettled, 0);
    expect([drawn.ordersUnknown, drawn.model.atoms.length]).toEqual([false, 2]);
    expect(found.asked[0].perceive).toBe(true);
    // (asked, and not found; no plugin at hand; one that fails: Meno's own drawing, its bonds single, its charge not guessed)
    for (const plugin of [async () => worker(false).chem, async () => null, () => Promise.reject(new Error("not set up"))]) {
      const own = await formulaOf(plugin, unsettled, 0);
      expect([own.ordersUnknown, own.model.atoms.length]).toEqual([true, 5]);
      expect(own.model.bonds.map((b) => b.order)).toEqual([1, 1, 1, 1]);
      expect(own.model.atoms.some((a) => a.charge)).toBe(false);
    }
    // (its file gave them: nothing to seek, nothing unknown)
    const known = worker(true);
    const given = { ...unsettled, atoms: unsettled.atoms.map((a, i) => (i === 4 ? { ...a, charge: -1 } : a)), bonds: unsettled.bonds.map((b, k) => (k < 3 ? { ...b, order: 2 } : b)) };
    expect((await formulaOf(async () => known.chem, given, 0)).ordersUnknown).toBe(false);
    expect(known.asked).toEqual([]);
  });

  it("asks nothing for a lone perchlorate, which is read as the ion it is", async () => {
    const asked = worker(true);
    const drawn = await formulaOf(async () => asked.chem, oxides("Cl", 0.83), 0);
    expect([drawn.ordersUnknown, drawn.model.atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0)]).toEqual([false, -1]);
    expect(asked.asked).toEqual([]);
  });

  it("is drawn with the bonds the frame drawn has, where they go frame by frame", async () => {
    // (two fluorines bonded, then 3 Å apart: an XYZ file's frames, bonds by distance)
    const parting = { ...chain(2), atoms: chain(2).atoms.map((a) => ({ ...a, el: "F" })), frames: [[0, 0, 0, 3, 0, 0]], bondsFrom: "distance" as const };
    const bonds = async (frame: number) => (await formulaOf(async () => null, parting, frame)).model.bonds.length;
    expect([await bonds(0), await bonds(1)]).toEqual([1, 0]);
  });

  it("is drawn with its radicals", async () => {
    const methyl = {
      ...chain(1),
      atoms: [{ el: "C", x: 0, y: 0, z: 0, radical: "doublet" as const }, ...[0, 1, 2].map((k) => ({ el: "H", x: 1.08 * Math.cos((2 * Math.PI * k) / 3), y: 1.08 * Math.sin((2 * Math.PI * k) / 3), z: 0 }))],
      bonds: [1, 2, 3].map((a2) => ({ a1: 0, a2, order: 1 })),
    };
    const { model, ordersUnknown } = await formulaOf(async () => null, methyl, 0);
    expect(model.atoms.map((a) => [a.el, a.radical])).toEqual([["C", "doublet"]]);
    expect(ordersUnknown).toBe(false);
  });
});

describe("the isotopes of a drawing", () => {
  it("are its 3D structure's, a label's too: CD3-CH2-OH typed as CD3 on a carbon has three deuteriums, no other atom one", () => {
    const block = blockOf({ ...ethanol, atoms: ethanol.atoms.map((a) => (a.id === 11 ? { ...a, el: "CD3" } : a)) });
    const written = readMolfile(block.molblock)!.atoms;
    // (the plugin's answer: the block's atoms in the block's order and the H's it made, each an element alone)
    const atoms = [...written.map((a) => a.symbol), "H", "H", "H"].map((el) => ({ el, charge: 0 }));
    const made = moleculeOf({ ...answer, atoms, bonds: [], frames: [atoms.flatMap((_, i) => [i, 0, 0])] }, block);
    expect(made.atoms.map((a) => `${a.isotope ?? ""}${a.el}`).sort()).toEqual(["2H", "2H", "2H", "C", "C", "H", "H", "H", "O"]);
  });
});

describe("withinWindow", () => {
  // (four conformers, lowest first, as the plugin gives them: 0, 1.2, 66 and 77 kcal/mol up - cyclooctane's two trapped KF1 minima)
  const kcal = factor("kcal/mol", "Eh");
  const made = (energies?: number[]): Conformers => ({
    atoms: [{ el: "C", charge: 0 }],
    bonds: [],
    frames: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]],
    ...(energies ? { energies } : {}),
    field: energies ? "KF1" : "none",
    how: [{ label: "Embedded", text: "ETKDG v3" }],
    cip: { atoms: {}, bonds: {} },
    chosen: { atoms: {}, bonds: {} },
    smiles: "C",
  });
  const four = [-0.1, -0.1 + 1.2 * kcal, -0.1 + 66 * kcal, -0.1 + 77 * kcal];

  it("keeps those within the window of the lowest, in their order, and says what it set aside", () => {
    const kept = withinWindow(made(four), 30);
    expect(kept.frames).toEqual([[0, 0, 0], [1, 0, 0]]);
    expect(kept.energies).toEqual(four.slice(0, 2));
    expect(kept.how).toEqual([
      { label: "Embedded", text: "ETKDG v3" },
      { label: "Energy window", text: "within 30 kcal/mol of the lowest, 2 above it set aside" },
    ]);
    // (each one's symmetry number with it; those of other frames than its own, none of its)
    expect(withinWindow({ ...made(four), symmetryNumbers: [2, 1, 3, 4] }, 30).symmetryNumbers).toEqual([2, 1]);
    expect(withinWindow({ ...made(four), symmetryNumbers: [2, 1, 3] }, 66).symmetryNumbers).toBeUndefined();
    // (wide enough: none set aside, the window still said)
    const all = withinWindow(made(four), 100);
    expect(all.frames).toHaveLength(4);
    expect(all.how?.[1]).toEqual({ label: "Energy window", text: "within 100 kcal/mol of the lowest" });
    // (one just at the edge is kept; nothing below the lowest is lost at 0)
    expect(withinWindow(made(four), 66).frames).toHaveLength(3);
    expect(withinWindow(made(four), 0).frames).toEqual([[0, 0, 0]]);
  });

  it("sets none aside without energies, and says so; a conformer whose energy is not a number is kept", () => {
    const none = withinWindow(made(), 30);
    expect(none.frames).toHaveLength(4);
    expect(none.how?.[1]).toEqual({ label: "Energy window", text: "none: no energies" });
    const odd = withinWindow(made([-0.1, Number.NaN, -0.1 + 66 * kcal, -0.1]), 30);
    expect(odd.frames).toEqual([[0, 0, 0], [1, 0, 0], [3, 0, 0]]);
  });

  it("is said with how the molecule in 3D was made", () => {
    const [block] = blocksOf(ethanol, [12]);
    const m = moleculeOf(withinWindow(made(four), 30), block);
    expect(m.made?.how[1]).toEqual({ label: "Energy window", text: "within 30 kcal/mol of the lowest, 2 above it set aside" });
    expect(m.frames).toHaveLength(1);
  });
});

describe("conformers made for the page", () => {
  it("asks the plugin for them as the page shows them, the stereoisomers Meno chose, and for nothing else", async () => {
    const asked: { op: string; args: Record<string, unknown> }[] = [];
    const chem = { request: async (op: string, args: Record<string, unknown>) => (asked.push({ op, args }), { isomers: [] }) } as unknown as ChemClient;
    // (the plugin that finds stereoisomers: nothing that could be stereogenic, so nothing to choose)
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const none = { centres: [], doubles: [] };
    await conformersOf(chem, stereo, block, "one", { count: 3 });
    expect(asked).toEqual([{ op: "conformers", args: { molblock: block.molblock, isomers: [none], options: { count: 3 } } }]);
    // (how many to try, as the page works it out, sent beside the plugin's options)
    asked.length = 0;
    await conformersOf(chem, stereo, block, "one", {}, 40);
    expect(asked[0].args).toEqual({ molblock: block.molblock, isomers: [none], count: 40, options: {} });
  });

  it("sends beside each block the axes it states, as Meno reads them from its wedges - the only ones the plugin holds - and none where it states none", async () => {
    const asked: Record<string, unknown>[] = [];
    const chem = { request: async (_op: string, args: Record<string, unknown>) => (asked.push(args), { isomers: [] }) } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    // (a biaryl wedged: its axis by the block's places, its sense as drawn - testdata/axesDrawn, hand-derived)
    const [ethanolBlock] = blocksOf(ethanol, [12]);
    const block = { ...ethanolBlock, molblock: biarylWedged(1) };
    await conformersOf(chem, stereo, block, "one", {}, 40);
    expect(asked).toEqual([{ molblock: block.molblock, isomers: [{ centres: [], doubles: [] }], axes: [{ atoms: [0, 6], refs: [1, 7], sense: -1 }], count: 40, options: {} }]);
    // (in rounds: every round told)
    asked.length = 0;
    await conformersOf(chem, stereo, block, "one", {}, 50, { window: 3, first: 10, most: MOST_CONFORMERS }).catch(() => undefined);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((a) => JSON.stringify(a.axes) === JSON.stringify([{ atoms: [0, 6], refs: [1, 7], sense: -1 }]))).toBe(true);
    // (a block asked of that is not the drawing - its mirror image, wedges turned over - its own axes, the other sense)
    const axesOf = axesBeside(biarylWedged(1), blocksRead([biarylWedged(1)]));
    expect(axesOf(biarylWedged(1))).toEqual({ axes: [{ atoms: [0, 6], refs: [1, 7], sense: -1 }] });
    expect(axesOf(biarylWedged(6))).toEqual({ axes: [{ atoms: [0, 6], refs: [1, 7], sense: 1 }] });
    // (none stated: no axes said at all, as a plugin that never heard of them is asked)
    asked.length = 0;
    await conformersOf(chem, stereo, ethanolBlock, "one", {}, 40);
    expect("axes" in asked[0]).toBe(false);
  });

  it("tells the plugin how many threads it may use beside its options, in one asking and in rounds, the options themselves left as they are - and none where none is given", async () => {
    const asked: { options: Record<string, unknown>; count?: number; draw?: number }[] = [];
    const chem = { request: async (_op: string, args: { options: Record<string, unknown>; count?: number; draw?: number }) => (asked.push(args), { isomers: [] }) } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const options = { field: "UFF" };
    await conformersOf(chem, stereo, block, "one", options, 40, null, 6);
    expect(asked.map((a) => a.options)).toEqual([{ field: "UFF", threads: 6 }]);
    expect(options).toEqual({ field: "UFF" });
    // (none given: the options as they were, so that a plugin that never heard of threads is asked as it was)
    asked.length = 0;
    await conformersOf(chem, stereo, block, "one", options, 40);
    expect(asked.map((a) => a.options)).toEqual([{ field: "UFF" }]);
    expect(asked[0].options).toBe(options);
    // (in rounds: every round told)
    asked.length = 0;
    await conformersOf(chem, stereo, block, "one", options, 50, { window: 3, first: 10, most: MOST_CONFORMERS }, 3).catch(() => undefined);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((a) => a.options.threads === 3 && a.options.field === "UFF" && a.draw != null)).toBe(true);
  });

  it("asks as the page does - how many to try from Chemistry and the cores from Calculations - in one place that both the 3D structure and the atom map use", async () => {
    const asked: { options: Record<string, unknown>; count?: number; draw?: number }[] = [];
    const chem = { request: async (_op: string, args: { options: Record<string, unknown>; count?: number; draw?: number }) => (asked.push(args), { isomers: [] }) } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    // (a computer of eight cores, whatever this one is)
    vi.stubGlobal("navigator", { hardwareConcurrency: 8 });
    const settings = { chemistry: { sought3d: "fixed", count3d: 25 } as ChemistrySettings, calculations: { cores: 5, coresAll: 8 } };
    await conformersOnPage(chem, stereo, block, "one", { field: "UFF" }, settings);
    expect(asked).toEqual([{ molblock: block.molblock, isomers: [{ centres: [], doubles: [] }], count: 25, options: { field: "UFF", threads: 5 } }]);
    // (where Settings gives no number: all that jobs may use but one, left to the page - every core but one, where it limits none)
    asked.length = 0;
    await conformersOnPage(chem, stereo, block, "one", {}, { ...settings, calculations: { coresAll: 3 } as typeof settings.calculations });
    expect(asked[0].options.threads).toBe(2);
    asked.length = 0;
    await conformersOnPage(chem, stereo, block, "one", {}, { ...settings, calculations: {} as typeof settings.calculations });
    expect(asked[0].options.threads).toBe(7);
    // (asked in rounds: each told)
    asked.length = 0;
    await conformersOnPage(chem, stereo, block, "one", {}, settings, { window: 3, first: 10, most: MOST_CONFORMERS }).catch(() => undefined);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((a) => a.options.threads === 5 && a.draw != null)).toBe(true);
    // (and a search that grows on the page after its first round: the same threads, each round - one core left to the page
    //  where Settings sets none)
    for (const [calculations, threads] of [[settings.calculations, 5], [{ coresAll: 3 }, 2], [{}, 7]] as const) {
      asked.length = 0;
      const growth = await conformersGrowing(chem, stereo, block, "one", { field: "UFF" }, { calculations: calculations as typeof settings.calculations }, { window: 3, first: 10, most: MOST_CONFORMERS }, () => false).catch(() => null);
      await growth?.rest(() => {}).catch(() => undefined);
      expect(asked.length, JSON.stringify(calculations)).toBeGreaterThan(0);
      expect(asked.every((a) => a.options.threads === threads && a.options.field === "UFF"), JSON.stringify(calculations)).toBe(true);
    }
    vi.unstubAllGlobals();
  });

  it("sends a metal complex's holds, and sets aside what Meno's checks find in what came back, saying so after the plugin's rows", async () => {
    // (Cl-Pd-P drawn; the plugin's answer its three atoms then the P's two H: a conformer at the bonds' lengths, then one with its P at 1.3)
    const pdModel: Model = {
      atoms: [
        { id: 31, x: 0, y: 0, r: 0.9, el: "Cl" },
        { id: 32, x: 1.5, y: 0, r: 0.9, el: "Pd" },
        { id: 33, x: 3, y: 0, r: 0.9, el: "P" },
      ],
      bonds: [
        { id: 41, a: 31, b: 32, order: 1 },
        { id: 42, a: 32, b: 33, order: 1 },
      ],
    };
    const [pdCl, pdP] = [covalentLength("Pd", "Cl", 1)!, covalentLength("Pd", "P", 1)!];
    const frame = (p: number) => [-pdCl, 0, 0, 0, 0, 0, p * pdP, 0, 0, p * pdP + 0.8, 1.1, 0, p * pdP + 0.8, -1.1, 0];
    const answer: Omit<Conformers, "chosen"> = {
      atoms: ["Cl", "Pd", "P", "H", "H"].map((el) => ({ el, charge: 0 })),
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 1 },
        { a1: 2, a2: 3, order: 1 },
        { a1: 2, a2: 4, order: 1 },
      ],
      frames: [frame(1), frame(1.3)],
      energies: [-0.01, -0.005],
      field: "UFF",
      how: [{ label: "Kept", text: "2 of 2 embedded (2 sought)" }],
      cip: { atoms: {}, bonds: {} },
      smiles: "P[Pd]Cl",
    };
    const asked: Record<string, unknown>[] = [];
    const chem = { request: async (_op: string, args: Record<string, unknown>) => (asked.push(args), { isomers: [answer] }) } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(pdModel, [32]);
    const [made] = await conformersOf(chem, stereo, block, "one", {});
    expect(asked[0].holds).toMatchObject({ bonds: [{ i: 0, j: 1 }, { i: 1, j: 2 }] });
    expect(made.frames).toHaveLength(1);
    // (the plugin's own row as it wrote it; Meno's after it)
    expect(made.how?.filter((r) => r.label === "Kept")).toEqual([{ label: "Kept", text: "2 of 2 embedded (2 sought)" }]);
    expect(made.how?.filter((r) => r.label === "Set aside")).toEqual([{ label: "Set aside", text: expect.stringMatching(/^1 of 2: a bond to a metal far from its length \(the worst: Pd-P at /) }]);
  });

  it("sets a salt's parts side by side, not on one another as the plugin gives them, and says so", async () => {
    // (methylammonium chloride drawn; the plugin's answer its three heavy atoms, the chloride 0.7 Å from the N)
    const salt: Model = {
      atoms: [
        { id: 51, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 52, x: 1.5, y: 0, r: 0.9, el: "N", charge: 1 },
        { id: 53, x: 4, y: 0, r: 0.9, el: "Cl", charge: -1 },
      ],
      bonds: [{ id: 61, a: 51, b: 52, order: 1 }],
    };
    const answer: Omit<Conformers, "chosen"> = {
      atoms: [
        { el: "C", charge: 0 },
        { el: "N", charge: 1 },
        { el: "Cl", charge: -1 },
      ],
      bonds: [{ a1: 0, a2: 1, order: 1 }],
      frames: [[0, 0, 0, 1.47, 0, 0, 1.47, 0.7, 0]],
      energies: [-0.01],
      field: "KF1",
      how: [{ label: "Kept", text: "1 of 1 embedded (1 sought)" }],
      cip: { atoms: {}, bonds: {} },
      smiles: "C[NH3+].[Cl-]",
    };
    const chem = { request: async () => ({ isomers: [answer] }) } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(salt, [51, 53]);
    const [made] = await conformersOf(chem, stereo, block, "one", {});
    const [f] = made.frames;
    const apart = (i: number) => Math.hypot(f[3 * i] - f[6], f[3 * i + 1] - f[7], f[3 * i + 2] - f[8]);
    // (the chloride no nearer either atom of the cation than their van der Waals contact)
    for (const i of [0, 1]) expect(apart(i)).toBeGreaterThanOrEqual(vdwRadius(made.atoms[i].el) + vdwRadius("Cl") - 1e-3);
    expect(made.how?.filter((r) => r.label === "Parts")).toEqual([{ label: "Parts", text: "2, side by side: where they lie against each other is not modelled" }]);
  });

  it("asks in rounds where Settings seeks as many as the molecule needs and its search takes draws - with fresh Settings too, its window Meno's until the chemist gives one", () => {
    const [block] = blocksOf(ethanol, [12]);
    expect(pageRounds(block, { within3d: 2.5 }, false)).toBeNull();
    expect(pageRounds(block, { sought3d: "fixed", within3d: 2.5 }, true)).toBeNull();
    // (fresh Settings: nothing asked first - Meno's window for new conformers, the chemist's where given)
    expect(pageRounds(block, {}, true)).toEqual({ window: WITHIN_3D, first: 50, most: MOST_CONFORMERS });
    // (ethanol's first round its own fifty - lib/chem/conformersSought - or the chemist's)
    expect(pageRounds(block, { within3d: 2.5 }, true)).toEqual({ window: 2.5, first: 50, most: MOST_CONFORMERS });
    expect(pageRounds(block, { within3d: 2.5, first3d: 120, most3d: 1000 }, true)).toEqual({ window: 2.5, first: 120, most: 1000, firstChosen: true });
  });

  it("makes a 3D structure from fresh Settings, in rounds, no window asked - Meno's window for new conformers its own", async () => {
    const chem = { request: async () => ({ isomers: [answer] }) } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const rounds = pageRounds(block, {}, true);
    expect(rounds && "needs" in rounds).toBe(false);
    const made = await conformersOf(chem, stereo, block, "one", {}, 50, rounds as Exclude<typeof rounds, { needs: string } | null>);
    expect(made).toHaveLength(1);
    expect(made[0].how?.find((r) => r.label === "Rounds")?.text).toBe(`2 rounds, 100 tried: the last brought no new conformer within ${WITHIN_3D} kcal/mol of the lowest`);
  });

  it("asks each stereoisomer alone in rounds, each with a draw of its own, until one brings no new conformer - and says how it ended", async () => {
    const asked: Record<string, unknown>[] = [];
    // (each draw the same two conformers: the second round brings none new)
    const chem = { request: async (_op: string, args: Record<string, unknown>) => (asked.push(args), { isomers: [answer] }) } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const [made] = await conformersOf(chem, stereo, block, "one", {}, 50, { window: 3, first: 10, most: MOST_CONFORMERS });
    expect(asked.map((a) => [a.count, a.draw, (a.isomers as unknown[]).length])).toEqual([
      [10, 0, 1],
      [10, 1, 1],
    ]);
    expect(made.how?.filter((r) => r.label === "Rounds")).toEqual([{ label: "Rounds", text: "2 rounds, 20 tried: the last brought no new conformer within 3 kcal/mol of the lowest" }]);
  });

  it("stops its rounds at the time a search takes at most, and says so", async () => {
    let clock = 0;
    const now = vi.spyOn(Date, "now").mockImplementation(() => clock);
    try {
      // (the first round takes nine and a half minutes: the next, as long, would end past ten)
      const chem = { request: async () => ((clock += 570_000), { isomers: [answer] }) } as unknown as ChemClient;
      const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
      const [block] = blocksOf(ethanol, [12]);
      const [made] = await conformersOf(chem, stereo, block, "one", {}, 50, { window: 3, first: 10, most: MOST_CONFORMERS });
      expect(made.how?.filter((r) => r.label === "Rounds")).toEqual([{ label: "Rounds", text: "1 round, 10 tried: the 10 minutes a search takes at most" }]);
    } finally {
      now.mockRestore();
    }
  });

  it("growing: answers once its first round is in, and goes on after - ending as conformersOf ends, round for round", async () => {
    // (each draw two conformers: the first two, then each round one new one further along - a conformer of its own - then none new)
    const roundOf = (draw: number): Conformers =>
      draw < 3 ? { ...answer, frames: [answer.frames[0], answer.frames[0].map((v, i) => (i === 13 ? v + 0.6 * (draw + 1) : v))], energies: [-0.001, 0.0005 + draw * 0.0001] } : answer;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const chem = { request: async (_op: string, args: Record<string, unknown>) => ({ isomers: [roundOf(Number(args.draw))] }) } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const rounds = { window: 3, first: 10, most: MOST_CONFORMERS };
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, rounds, () => false);
    // (at once: the first round's, as the page shows them - its search going on, said)
    expect(growth.first).toHaveLength(1);
    expect(growth.first[0].frames).toHaveLength(2);
    expect(growth.first[0].how?.find((r) => r.label === "Rounds")?.text).toBe("1 round, 10 tried so far: searching on");
    // (after: each round as it lands, then how it ended - as conformersOf, asked the same, ends)
    const grown: Conformers[] = [];
    await growth.rest((k, c) => {
      expect(k).toBe(0);
      grown.push(c);
    });
    const [whole] = await conformersOf(chem, stereo, block, "one", {}, 50, rounds);
    const last = grown[grown.length - 1];
    expect(last.how?.find((r) => r.label === "Rounds")?.text).toBe(whole.how?.find((r) => r.label === "Rounds")?.text);
    expect(last.frames.length).toBe(whole.frames.length);
    expect(last.energies).toEqual(whole.energies);
    expect(grown.slice(0, -1).map((c) => c.how?.find((r) => r.label === "Rounds")?.text)).toEqual(["2 rounds, 20 tried so far: searching on", "3 rounds, 40 tried so far: searching on", "4 rounds, 80 tried so far: searching on"]);
    expect(last.how?.find((r) => r.label === "Rounds")?.text).toBe("5 rounds, 160 tried: the last brought no new conformer within 3 kcal/mol of the lowest");
    // (run once)
    await growth.rest(() => grown.push(answer));
    expect(grown[grown.length - 1]).toBe(last);
  });

  it("growing: asks each round after the first as one that gives way to another 3D structure's first - the first round, and a look, never", async () => {
    const roundOf = (draw: number): Conformers =>
      draw < 3 ? { ...answer, frames: [answer.frames[0], answer.frames[0].map((v, i) => (i === 13 ? v + 0.6 * (draw + 1) : v))], energies: [-0.001, 0.0005 + draw * 0.0001] } : answer;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const asked: [unknown, unknown][] = [];
    const chem = {
      request: async (_op: string, args: Record<string, unknown>, ask: { yields?: boolean }) => (asked.push([args.draw, !!ask.yields]), { isomers: [roundOf(Number(args.draw))] }),
    } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, { window: 3, first: 10, most: MOST_CONFORMERS }, () => false, growingJudge, 2);
    await growth.rest(() => {});
    expect(asked).toEqual([
      [0, false],
      [0, false],
      [1, true],
      [2, true],
      [3, true],
      [4, true],
    ]);
  });

  it("growing, with a first look: a few of the first round's own draw shown at once, then each round as without it - the look neither judged nor counted", async () => {
    // (as above: each draw two conformers, then each round one new one, then none new - a first look of k, the first k of the round's own draw)
    const roundOf = (draw: number): Conformers =>
      draw < 3 ? { ...answer, frames: [answer.frames[0], answer.frames[0].map((v, i) => (i === 13 ? v + 0.6 * (draw + 1) : v))], energies: [-0.001, 0.0005 + draw * 0.0001] } : answer;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const asked: [unknown, unknown][] = [];
    const chem = {
      request: async (_op: string, args: Record<string, unknown>) => {
        asked.push([args.count, args.draw]);
        const r = roundOf(Number(args.draw));
        const n = Number(args.count);
        return { isomers: [n < r.frames.length ? { ...r, frames: r.frames.slice(0, n), energies: r.energies!.slice(0, n) } : r] };
      },
    } as unknown as ChemClient;
    // (what the judges are given: each round's frames)
    const judged: number[] = [];
    const counted: typeof growingJudge = (c, w, s, onto) => {
      const j = growingJudge(c, w, s, onto);
      return { ...j, add: (frames, energies, got) => (judged.push(frames.length), j.add(frames, energies, got)) };
    };
    const [block] = blocksOf(ethanol, [12]);
    const rounds = { window: 3, first: 10, most: MOST_CONFORMERS };
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, rounds, () => false, counted, 1);
    // (at once: the look alone, of the first round's draw - no round yet, nothing judged)
    expect(asked).toEqual([[1, 0]]);
    expect(judged).toEqual([]);
    expect(growth.first[0].frames).toHaveLength(1);
    expect(growth.first[0].how?.find((r) => r.label === "Rounds")?.text).toBe("a first look: searching on");
    const grown: Conformers[] = [];
    await growth.rest((_k, c) => grown.push(c));
    // (then the first round, its own count on the same draw, laid over the look: the look's conformer where it stood)
    expect(asked[1]).toEqual([10, 0]);
    expect(grown[0].how?.find((r) => r.label === "Rounds")?.text).toBe("1 round, 10 tried so far: searching on");
    grown[0].frames[0].forEach((v, i) => expect(v).toBeCloseTo(growth.first[0].frames[0][i], 6));
    // (and the rest as the search goes without a look: the same rounds, the same words, the same conformers)
    const plainJudged = judged.splice(0);
    const plain = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, rounds, () => false, counted, 0);
    const plainGrown: Conformers[] = [plain.first[0]];
    await plain.rest((_k, c) => plainGrown.push(c));
    expect(plainJudged).toEqual(judged);
    const rows = (cs: Conformers[]) => cs.map((c) => c.how?.find((r) => r.label === "Rounds")?.text);
    expect(rows(grown)).toEqual(rows(plainGrown));
    expect(grown[grown.length - 1].energies).toEqual(plainGrown[plainGrown.length - 1].energies);
  });

  it("begins a search with a first look only where the structure is not small: one conformer for each thread, eight at most", () => {
    // (a chain of n carbons, as a molfile)
    const chain = (n: number) =>
      [
        "",
        "  Meno",
        "",
        `${String(n).padStart(3)}${String(n - 1).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`,
        ...Array.from({ length: n }, (_, i) => `${(i * 1.5).toFixed(4).padStart(10)}    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0`),
        ...Array.from({ length: n - 1 }, (_, i) => `${String(i + 1).padStart(3)}${String(i + 2).padStart(3)}  1  0`),
        "M  END",
      ].join("\n");
    expect(firstLookOf(chain(LOOK_FROM), 9, 300)).toBe(LOOK_MOST);
    expect(firstLookOf(chain(LOOK_FROM), 4, 300)).toBe(4);
    expect(firstLookOf(chain(LOOK_FROM - 1), 9, 300)).toBe(0);
    // (a first round no larger than the look: none)
    expect(firstLookOf(chain(LOOK_FROM), 9, LOOK_MOST)).toBe(0);
  });

  it("growing, of several parts: a water drawn as its one O is searched as a water, its hydrogens kept (found in the chemistry check)", async () => {
    // (acetic acid with a water beside it, drawn as one structure: the O alone is H2O, no bare atom)
    const wet = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C", joined: 1 },
        { id: 2, x: 1.3, y: 0.75, r: 0.9, el: "C", joined: 1 },
        { id: 3, x: 1.3, y: 2.25, r: 0.9, el: "O", joined: 1 },
        { id: 4, x: 2.6, y: 0, r: 0.9, el: "O", joined: 1 },
        { id: 5, x: 5, y: 0, r: 0.9, el: "O", joined: 1 },
      ],
      bonds: [
        { id: 1, a: 1, b: 2, order: 1 },
        { id: 2, a: 2, b: 3, order: 2 },
        { id: 3, a: 2, b: 4, order: 1 },
      ],
    } as Model;
    const acid: Conformers = {
      atoms: ["C", "C", "O", "O", "H", "H", "H", "H"].map((el) => ({ el, charge: 0 })),
      bonds: [[0, 1, 1], [1, 2, 2], [1, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1], [3, 7, 1]].map(([a1, a2, order]) => ({ a1, a2, order: order as 1 | 2 })),
      frames: [[0, 0, 0, 1.5, 0, 0, 2.1, 1.1, 0, 2.1, -1.1, 0, -0.4, 1, 0, -0.4, -0.5, -0.9, -0.4, -0.5, 0.9, 3, -1.2, 0]],
      energies: [-0.05],
      field: "MMFF94",
      cip: { atoms: {}, bonds: {} },
      chosen: { atoms: {}, bonds: {} },
      smiles: "CC(=O)O",
    };
    const water: Conformers = { ...acid, atoms: ["O", "H", "H"].map((el) => ({ el, charge: 0 })), bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], frames: [[0, 0, 0, 0.96, 0, 0, -0.24, 0.93, 0]], energies: [-0.01], smiles: "O" };
    const asked: number[] = [];
    const chem = {
      request: async (_op: string, args: Record<string, unknown>) => {
        const n = readMolfile(String(args.molblock))!.atoms.length;
        asked.push(n);
        return { isomers: [n === 1 ? water : acid] };
      },
    } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(wet, [1]);
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, { window: 5, first: 10, most: MOST_CONFORMERS }, () => false);
    const [first] = growth.first;
    expect(asked).toContain(1);
    expect(first.atoms.filter((a) => a.el === "H")).toHaveLength(6);
    expect(first.how?.find((r) => r.label === "Part 2")).toBeUndefined();
    await growth.rest(() => {});
  });

  it("growing, of several parts: each part searched alone - a one-atom part not at all - the whole put together of them, no shares of it", async () => {
    // (sodium acetate as one structure: its acetate searched, two conformers, then none new; Na+ never asked about)
    const salt = {
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C", joined: 1 },
        { id: 2, x: 1.3, y: 0.75, r: 0.9, el: "C", joined: 1 },
        { id: 3, x: 1.3, y: 2.25, r: 0.9, el: "O", joined: 1 },
        { id: 4, x: 2.6, y: 0, r: 0.9, el: "O", charge: -1, joined: 1 },
        { id: 5, x: 5, y: 0, r: 0.9, el: "Na", charge: 1, joined: 1 },
      ],
      bonds: [
        { id: 1, a: 1, b: 2, order: 1 },
        { id: 2, a: 2, b: 3, order: 2 },
        { id: 3, a: 2, b: 4, order: 1 },
      ],
    } as Model;
    const frame = (twist: number) => [0, 0, 0, 1.5, 0, 0, 2.1, 1.1, 0, 2.1, -1.1, 0, -0.4, 1, twist, -0.4, -0.5, -0.9, -0.4, -0.5, 0.9];
    const acetateIs = (draw: number): Conformers => ({
      atoms: ["C", "C", "O", "O", "H", "H", "H"].map((el, i) => ({ el, charge: i === 3 ? -1 : 0 })),
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 2 },
        { a1: 1, a2: 3, order: 1 },
        { a1: 0, a2: 4, order: 1 },
        { a1: 0, a2: 5, order: 1 },
        { a1: 0, a2: 6, order: 1 },
      ],
      frames: draw === 0 ? [frame(0)] : [frame(0), frame(0.6)],
      energies: draw === 0 ? [-0.05] : [-0.05, -0.0495],
      field: "MMFF94",
      cip: { atoms: {}, bonds: {} },
      chosen: { atoms: {}, bonds: {} },
      smiles: "CC(=O)[O-]",
    });
    const asked: string[] = [];
    const chem = {
      request: async (_op: string, args: Record<string, unknown>) => {
        asked.push(String(args.molblock));
        return { isomers: [acetateIs(Number(args.draw))] };
      },
    } as unknown as ChemClient;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const [block] = blocksOf(salt, [1]);
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, { window: 5, first: 10, most: MOST_CONFORMERS }, () => false);
    const [first] = growth.first as (Conformers & { partsAlone?: true })[];
    expect(first.partsAlone).toBe(true);
    expect(first.atoms.map((a) => a.el)).toEqual(["C", "C", "O", "O", "Na", "H", "H", "H"]);
    expect(first.frames).toHaveLength(1);
    expect(first.how?.filter((r) => ["Searched", "Part 1: Rounds", "Part 2", "Parts"].includes(r.label))).toEqual([
      { label: "Searched", text: "each of its 2 parts alone" },
      { label: "Part 1: Rounds", text: "1 round, 10 tried so far: searching on" },
      { label: "Part 2", text: "Na+: one atom, no search" },
      { label: "Parts", text: "2, side by side: where they lie against each other is not modelled" },
    ]);
    // (never Na+ asked about: one atom; every asking the acetate alone - no Na in it)
    expect(asked.every((m) => !/\bNa\b/.test(m))).toBe(true);
    const grown: Conformers[] = [];
    await growth.rest((_, c) => grown.push(c));
    const last = grown[grown.length - 1];
    expect(last.frames).toHaveLength(2);
    expect(last.how?.find((r) => r.label === "Part 1: Rounds")?.text).toMatch(/: the last brought no new conformer within 5 kcal\/mol of the lowest$/);
    expect(last.how?.some((r) => r.label === "Energies")).toBe(true);
    // (on the page: no shares of the whole)
    const m = moleculeOf(last, block);
    expect(m.partsAlone).toBe(true);
    expect(sharesOf({ ...m, conformerSet: true })).toBeUndefined();
    expect(sharesWithheld(m)).toBe(PARTS_ALONE_WHY);
  });

  it("growing: stopped, ends where it is, what came kept and said", async () => {
    let stop = false;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const chem = {
      request: async (_op: string, args: Record<string, unknown>) => ({ isomers: [{ ...answer, frames: [answer.frames[0].map((v, i) => (i === 13 ? v + 0.5 * (Number(args.draw) + 1) : v))], energies: [-0.001 - 0.0016 * Number(args.draw)] }] }),
    } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, { window: 3, first: 10, most: MOST_CONFORMERS }, () => stop);
    const said: string[] = [];
    await growth.rest((_, c) => {
      said.push(c.how?.find((r) => r.label === "Rounds")?.text ?? "");
      if (said.length === 2) stop = true;
    });
    expect(said).toEqual(["2 rounds, 20 tried so far: searching on", "3 rounds, 40 tried so far: searching on", "3 rounds, 40 tried: stopped, what came kept"]);
  });

  it("growing: a round that fails ends it failed, saying why, what came kept - never taken for Stop", async () => {
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const chem = {
      request: async (_op: string, args: Record<string, unknown>) =>
        Number(args.draw) > 0 ? Promise.reject(new Error("the plugin could not read its answer")) : { isomers: [{ ...answer, energies: [-0.001, 0.002] }] },
    } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, { window: 3, first: 10, most: MOST_CONFORMERS }, () => false);
    const said: string[] = [];
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      await growth.rest((_, c) => said.push(c.how?.find((r) => r.label === "Rounds")?.text ?? ""));
      // (said failed; why logged, as Meno's log keeps an error)
      expect(said).toEqual(["1 round, 10 tried: a round failed, what came kept"]);
      expect(warned).toHaveBeenCalledWith("Meno: a 3D structure's search ended: a round failed.", expect.objectContaining({ message: "the plugin could not read its answer" }));
    } finally {
      warned.mockRestore();
    }
  });

  it("growing: Stop asked while a round is out - its plugin stopping with it - ends it stopped, nothing logged as an error", async () => {
    let stop = false;
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const chem = {
      request: async (_op: string, args: Record<string, unknown>) => {
        if (Number(args.draw) === 0) return { isomers: [{ ...answer, energies: [-0.001, 0.002] }] };
        stop = true;
        throw new Error("the plugin was stopped");
      },
    } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, { window: 3, first: 10, most: MOST_CONFORMERS }, () => stop);
    const said: string[] = [];
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      await growth.rest((_, c) => said.push(c.how?.find((r) => r.label === "Rounds")?.text ?? ""));
      expect(said).toEqual(["1 round, 10 tried: stopped, what came kept"]);
      expect(warned).not.toHaveBeenCalled();
    } finally {
      warned.mockRestore();
    }
  });

  it("growing: runs its rest once, asked twice at once; lets each judge go as its search ends, or all of them where the rest is not run", async () => {
    const stereo = { request: async (op: string) => (op === "stereo_elements" ? { read: true, elements: [] } : Promise.reject(new Error(`no ${op} here`))) } as unknown as ChemClient;
    const chem = { request: async (_op: string, args: Record<string, unknown>) => ({ isomers: [{ ...answer, frames: [answer.frames[Number(args.draw) % 2]], energies: [-0.001] }] }) } as unknown as ChemClient;
    const [block] = blocksOf(ethanol, [12]);
    let ended = 0;
    const counted: typeof growingJudge = (c, w, s) => {
      const j = growingJudge(c, w, s);
      return { ...j, end: () => void ended++ };
    };
    const rounds = { window: 3, first: 10, most: MOST_CONFORMERS };
    const growth = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, rounds, () => false, counted);
    const grown: Conformers[] = [];
    await Promise.all([growth.rest((_, c) => grown.push(c)), growth.rest((_, c) => grown.push(c))]);
    expect(grown.filter((c) => !c.how?.some((r) => r.text.endsWith("searching on")))).toHaveLength(1);
    expect(ended).toBe(1);
    ended = 0;
    const dropped = await conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, rounds, () => false, counted);
    dropped.drop();
    expect(ended).toBe(1);
    // (one whose first round's judging failed: its judge let go, the failure said)
    ended = 0;
    const failing: typeof growingJudge = (c, w, s) => ({ ...counted(c, w, s), add: async () => Promise.reject(new Error("its worker could not judge it")) });
    await expect(conformersGrowing(chem, stereo, block, "one", {}, { calculations: {} }, rounds, () => false, failing)).rejects.toThrow("its worker could not judge it");
    expect(ended).toBe(1);
  });

  it("grows each search in turn, written as each ends - every one of them, one failing among them", async () => {
    const grown: number[] = [];
    const settled: number[] = [];
    const growth = (fail: boolean) => ({ rest: async (g: (k: number, c: Conformers) => void) => (g(0, answer), fail ? Promise.reject(new Error("gone")) : undefined) });
    const shownAs = (c: Conformers) => ({ atoms: [], energies: c.energies });
    await expect(
      growOn(
        [
          { growth: growth(true), ids: [1], shownAs },
          { growth: growth(false), ids: [2, 3], shownAs },
        ],
        { grow: (id) => grown.push(id), settle: (id) => settled.push(id) },
      ),
    ).rejects.toThrow("gone");
    expect(grown).toEqual([1]);
    expect([...new Set(settled)].sort()).toEqual([1, 2, 3]);
    // (each written as it ends, before the next one goes on)
    const order: string[] = [];
    await growOn(
      [
        { growth: { rest: async () => void order.push("rest 1") }, ids: [1], shownAs },
        { growth: { rest: async () => void order.push("rest 2") }, ids: [2], shownAs },
      ],
      { grow: () => undefined, settle: (id) => order.push(`settle ${id}`) },
    );
    expect(order.slice(0, 3)).toEqual(["rest 1", "settle 1", "rest 2"]);
  });

  it("tries as many as Settings says: the chemist's number, or as many as the molecule needs", () => {
    const [block] = blocksOf(ethanol, [12]);
    // (ethanol: its OH turns, the rule's fifty - lib/chem/conformersSought)
    expect(pageCount(block, {})).toBe(50);
    expect(pageCount(block, { sought3d: "fixed", count3d: 40 })).toBe(40);
    expect(pageCount(block, { sought3d: "fixed" })).toBe(RING_CONFORMERS);
  });
});

describe("a hydrogen bond drawn, made in 3D", () => {
  // ((Z)-4-hydroxypent-3-en-2-one, its O-H...O=C hydrogen bond drawn (a file's type 10), and a water whose H it binds - when `water`)
  const L = NOMINAL_BOND_LENGTH;
  const at = (id: number, deg: number, r: number, el = "C") => ({ id, x: r * L * Math.cos((deg * Math.PI) / 180), y: -r * L * Math.sin((deg * Math.PI) / 180), r: 0.9, el });
  const drawn = (water: boolean): Model => ({
    atoms: [at(1, 150, 2), at(2, 150, 1), at(3, -150, 1, "O"), at(4, 90, 1), at(5, 30, 1), at(6, -30, 1, "O"), at(7, 30, 2), at(8, -90, 1, "H"), ...(water ? [at(9, -90, 2, "O")] : [])],
    bonds: [
      { id: 11, a: 1, b: 2, order: 1 },
      { id: 12, a: 2, b: 3, order: 2 },
      { id: 13, a: 2, b: 4, order: 1 },
      { id: 14, a: 4, b: 5, order: 2 },
      { id: 15, a: 5, b: 6, order: 1 },
      { id: 16, a: 5, b: 7, order: 1 },
      { id: 17, a: 6, b: 8, order: 1 },
      { id: 18, a: 8, b: 3, order: 1, hydrogen: true },
      ...(water ? [{ id: 19, a: 9, b: 3, order: 1 as const, hydrogen: true as const }] : []),
    ],
  });
  /** A V3000 MOL block's bonds, as its lines say them: type, first atom, second. */
  const bondsIn = (molblock: string) => {
    const lines = molblock.split("\n");
    const [from, to] = [lines.indexOf("M  V30 BEGIN BOND"), lines.indexOf("M  V30 END BOND")];
    return lines.slice(from + 1, to).map((l) => l.split(/\s+/).slice(3, 6).map(Number));
  };

  it("hands the embedding no hydrogen bond: the enol's block holds its seven bonds, none of them the hydrogen bond (type 10)", () => {
    const blocks = blocksOf(drawn(false), [1]);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].bonds).toEqual([11, 12, 13, 14, 15, 16, 17]);
    const bonds = bondsIn(blocks[0].molblock);
    expect(bonds).toHaveLength(7);
    expect(bonds.some(([type]) => type === 10)).toBe(false);
  });

  it("makes what a hydrogen bond alone joins two structures, side by side - the one asked of first - and counts two parts", () => {
    const blocks = blocksOf(drawn(true), [1]);
    expect(blocks.map((b) => b.atoms)).toEqual([[1, 2, 3, 4, 5, 6, 7, 8], [9]]);
    expect(drawnBlocksOf(drawn(true), [9]).map((b) => b.atoms.length)).toEqual([1, 8]);
    expect(drawnBlocksOf(drawn(true), drawn(true).atoms.map((a) => a.id))).toHaveLength(2);
  });

  it("keeps a molecule made so its drawing's: a hydrogen bond drawn or taken away since changes nothing made", () => {
    const blocks = blocksOf(drawn(true), [1]);
    expect(blocksStill(blocks, drawn(true))).toBe(true);
    const without = { ...drawn(true), bonds: drawn(true).bonds.filter((b) => !b.hydrogen) };
    expect(blocksStill(blocks, without)).toBe(true);
    expect(signatureOf(blocks[0].part, blocks[0].atoms)).toBe(signatureOf(drawn(true), blocks[0].atoms));
    expect(signatureOf(blocks[0].part, blocks[0].atoms)).toBe(signatureOf(without, blocks[0].atoms));
  });

  it("tells of a counter-ion a hydrogen bond alone holds, as of one drawn apart: Cl- left out, and still a part of what was drawn", () => {
    // (methylammonium, one N-H drawn, and a chloride held to that H by a hydrogen bond - a salt drawn with its hydrogen bond)
    const salt = (bond: boolean): Model => ({
      atoms: [at(1, 180, 1), at(2, 0, 0, "N"), at(3, 0, 1, "H"), at(4, 0, 2, "Cl")].map((a) => (a.id === 2 ? { ...a, charge: 1 } : a.id === 4 ? { ...a, charge: -1 } : a)),
      bonds: [
        { id: 11, a: 1, b: 2, order: 1 },
        { id: 12, a: 2, b: 3, order: 1 },
        ...(bond ? [{ id: 13, a: 3, b: 4, order: 1 as const, hydrogen: true as const }] : []),
      ],
    });
    for (const bond of [true, false]) {
      expect(blocksOf(salt(bond), [1]).map((b) => b.atoms)).toEqual([[1, 2, 3]]);
      const bare = bareAtomsOf(salt(bond), bond ? [1] : [1, 4]);
      expect(bare.map((a) => a.id)).toEqual([4]);
      expect(bareWords(bare, true)).toBe("Cl\u2212 was left out: one atom alone has no 3D structure. To take it with its counter-ion, select both, right-click and choose Make one structure first.");
    }
    expect(drawnBlocksOf(salt(true), [1]).map((b) => b.atoms)).toEqual([[1, 2, 3], [4]]);
  });
});

describe("a configuration's groups on the page (foundation part 7)", () => {
  it("says on the card that asks what a group stands for, and what is drawn without a configuration, each once, nothing before them", () => {
    const and1 = { kind: "and" as const, name: "and1" };
    const or1 = { kind: "or" as const, name: "or1" };
    expect(askWords([{ atoms: [], bonds: [], groups: [and1], isomers: 2 }])).toEqual({ title: "Which stereoisomer?", said: "and1 stands for both of its forms, so this structure can be either of 2 stereoisomers.", isomers: 2, all: true });
    expect(askWords([{ atoms: [], bonds: [], groups: [or1], isomers: 2 }]).said).toBe("or1 is one of two forms, not known which, so this structure can be either of 2 stereoisomers.");
    expect(askWords([{ atoms: [4], bonds: [], groups: [and1], isomers: 4 }])).toEqual({
      title: "Which stereoisomer?",
      said: "1 stereocentre is drawn without a configuration; and1 stands for both of its forms, so this structure can be any of 4 stereoisomers.",
      isomers: 4,
      all: true,
    });
  });

  it("asks first, one or all, for a group with more than one half; not for one with one and nothing open", () => {
    const and1 = { kind: "and" as const, name: "and1" };
    expect(asksFirst({ atoms: [], bonds: [], groups: [and1], isomers: 2 })).toBe(true);
    expect(asksFirst({ atoms: [], bonds: [], groups: [and1], isomers: 1 })).toBe(false);
    expect(asksFirst({ atoms: [3], bonds: [], groups: [], isomers: 2 })).toBe(true);
    expect(asksFirst({ atoms: [], bonds: [], groups: [], isomers: 1 })).toBe(false);
  });

  // (trans-2-methylcyclohexan-1-ol, its two centres and1: a racemate)
  const hexagon = HEXAGON.map((p, k) => ({ id: 100 + k, ...p, r: 0.9, el: "C", stereoGroup: k < 2 ? { kind: "and" as const, n: 1 } : undefined }));
  const racemate: Model = {
    atoms: [...hexagon.map(({ stereoGroup, ...a }) => (stereoGroup ? { ...a, stereoGroup } : a)), { id: 106, x: 0, y: 3, r: 0.9, el: "O" }, { id: 107, x: 2.598, y: 1.5, r: 0.9, el: "C" }],
    bonds: [
      ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 200 + k, a: 100 + k, b: 100 + ((k + 1) % 6), order: 1 as const })),
      { id: 206, a: 100, b: 106, order: 1 as const, stereo: "up" as const },
      { id: 207, a: 101, b: 107, order: 1 as const, stereo: "down" as const },
    ],
  };
  // (one conformer of the half as drawn, as Meno reads its wedges - read back so, chem/pageMirror `notKept`: the ring a little puckered,
  //  the OH and the methyl on its two faces)
  const zs = [-0.25, 0.25, -0.25, 0.25, -0.25, 0.25, -1.2, 1.2];
  const frame = [...HEXAGON, { x: 0, y: 3 }, { x: 2.598, y: 1.5 }].flatMap((p, i) => [p.x, p.y, zs[i]]);
  const volume = (f: number[], c: number, [a, b, d]: number[]) => {
    const v = (i: number) => [f[3 * i] - f[3 * c], f[3 * i + 1] - f[3 * c + 1], f[3 * i + 2] - f[3 * c + 2]];
    const [p, q, r] = [v(a), v(b), v(d)];
    return Math.sign(p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]));
  };

  it("makes the half that is the mirror image of the one before it as that one's reflection, never asked for: its energies kept, said so", async () => {
    const [block] = blocksOf(racemate, racemate.atoms.map((a) => a.id));
    const read = drawnGroupsOf([block.molblock])!.read;
    const centres = [...read.values()];
    const asIs = { centres, doubles: [] };
    const turned = { centres: centres.map((c) => ({ ...c, sense: c.sense > 0 ? (-1 as const) : (1 as const) })), doubles: [] };
    const stereo = {
      request: async (op: string) =>
        op === "stereo_elements"
          ? { read: true, elements: centres.map((c) => ({ kind: "centre", at: c.atom, state: "specified" })) }
          : { isomers: [{ configured: turned, smiles: "b" }, { configured: asIs, smiles: "a" }], free: false },
    } as unknown as ChemClient;
    const asked: { isomers: unknown[] }[] = [];
    const chem = {
      request: async (_op: string, args: { isomers: unknown[] }) => (
        asked.push(args),
        {
          isomers: args.isomers.map(() => ({
            atoms: racemate.atoms.map((a) => ({ el: a.el, charge: 0 })),
            bonds: racemate.bonds.map((b) => ({ a1: b.a - 100, a2: b.b - 100, order: 1 })),
            frames: [frame],
            energies: [-0.25],
            field: "MMFF94",
            how: [{ label: "Field", text: "MMFF94" }],
            cip: { atoms: {}, bonds: {} },
            smiles: "C[C@@H]1CCCC[C@H]1O",
          })),
        }
      ),
    } as unknown as ChemClient;
    const made = await conformersOf(chem, stereo, block, "all");
    // (one search, of the half as drawn; the other made of it)
    expect(asked).toHaveLength(1);
    expect(asked[0].isomers).toEqual([{ centres: asIs.centres, doubles: [] }]);
    expect(made).toHaveLength(2);
    expect(made[1].energies).toEqual(made[0].energies);
    expect(made[0].how?.filter((h) => h.label === "Stereo").map((h) => h.text)).toEqual(["and1 as drawn"]);
    expect(made[1].how?.filter((h) => h.label === "Stereo").map((h) => h.text)).toEqual([
      "and1 turned over: the mirror image of the half as drawn (same energies)",
      "made as the mirror image of and1 as drawn: not calculated",
    ]);
    // (each centre the other way round in it: its mirror image, by its places)
    for (const c of centres) {
      const ns = c.neighbours.slice(0, 3);
      expect(volume(made[1].frames[0], c.atom, ns)).toBe(-volume(made[0].frames[0], c.atom, ns));
    }
    // (its SMILES the mirror image's)
    expect(made[1].smiles).toBe("C[C@H]1CCCC[C@@H]1O");
  });
});
