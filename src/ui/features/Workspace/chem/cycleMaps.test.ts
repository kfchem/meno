/**
 * The atom map of a catalytic cycle's arrow (chem/cycleMaps; docs/ATOM-MAPPING.md, *On a catalytic cycle*): made between the structure
 * before the arrow and the one after it, by the mapper; numbered once round the circle; its cycle's - gone with it, kept in the file.
 */
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { ontoCycle, type Cycle } from "../../../../lib/chem/cycle";
import { styleOf } from "../../../../lib/chem/style";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import * as ops from "../document";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model, Molecule3D } from "../store/types";
import { cycleThings } from "../utils/cycles";
import { signatureOf } from "../utils/drawnLink";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { exportOf, mapStanding, mappedPairSdf } from "./atomMap";
import { stepMapAt, stepOfMap } from "./cycleMaps";
import { pageSchemes, schemeOfMap } from "./structureMaps";
import { drawnAt } from "./testdata/reactionStep";
import { useAtomMaps, type MapToMake } from "./useAtomMaps";

const deg = (d: number) => (d * Math.PI) / 180;
const R = 5 * L;
/** Where the three stand, and the arrows between them, clockwise: from the top to the right, on to the left, back to the top. */
const [TOP, RIGHT, LEFT] = [90, -30, 210];
const ARROWS = { first: deg(30), second: deg(-90), last: deg(150) };

/** `smiles` drawn round a cycle at their angles, each with its molecule in 3D on the page, still its drawing's: its atoms as drawn, their hydrogens made for them. Atoms numbered from 1, 101, 201 in each SMILES's order. */
function onCycle(smiles: string[], at: number[] = [TOP, RIGHT, LEFT], more: Partial<Cycle> = {}): WorkspaceDocument {
  let d = ops.addCycle(emptyWorkspaceDocument(), { x: 0, y: 0, r: R, ...more });
  const c = d.cycles![0];
  const model: Model = { atoms: [], bonds: [] };
  const molecules3d: Molecule3D[] = [];
  smiles.forEach((s, i) => {
    const drawn = drawnAt(fromSmiles(s), 1 + 100 * i, R * Math.cos(deg(at[i])), R * Math.sin(deg(at[i])));
    const [thing] = cycleThings(drawn, [], styleOf(d.style));
    const by = ontoCycle(c, thing.box);
    drawn.atoms.forEach((a) => Object.assign(a, { x: a.x + by.x, y: a.y + by.y }));
    model.atoms.push(...drawn.atoms);
    model.bonds.push(...drawn.bonds);
    const index = new Map(drawn.atoms.map((a, k) => [a.id, k]));
    const atoms = drawn.atoms.map((a) => ({ el: a.el, x: a.x, y: a.y, z: 0 }));
    const bonds: { a1: number; a2: number; order: number }[] = drawn.bonds.map((b) => ({ a1: index.get(b.a)!, a2: index.get(b.b)!, order: b.order as number }));
    drawn.atoms.forEach((a, k) => {
      const used = bonds.filter((b) => b.a1 === k || b.a2 === k).reduce((t, b) => t + b.order, 0);
      const free = ({ C: 4, O: 2 } as Record<string, number>)[a.el] - used;
      for (let h = 0; h < free; h++) {
        const w = (2 * Math.PI * h) / free + 0.3;
        bonds.push({ a1: k, a2: atoms.length, order: 1 });
        atoms.push({ el: "H", x: a.x + Math.cos(w), y: a.y + Math.sin(w), z: 0.5 });
      }
    });
    const drawnFrom = atoms.map((_, k) => drawn.atoms[k]?.id ?? null);
    molecules3d.push({ id: i + 1, atoms, bonds, at: { x: 100 + 20 * i, y: 0 }, drawnFrom, drawnAs: signatureOf(drawn, drawn.atoms.map((a) => a.id)) } as unknown as Molecule3D);
  });
  d = { ...d, model, molecules3d, nextId: 1000, nextMolecule3dId: smiles.length + 1 };
  return d;
}

function editing(d: WorkspaceDocument) {
  const doc = createWorkspaceDocument();
  doc.reset(d);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const errors: string[] = [];
  let maps!: ReturnType<typeof useAtomMaps>;
  renderToString(createElement(() => ((maps = useAtomMaps(store, (e) => e && errors.push(e))), null)));
  const st = () => store.getState();
  const at = (angle: number, id = 1) => stepMapAt(st(), id, angle);
  /** *Atom map* on the arrow there, as its menu makes it. */
  const map = async (angle: number, id = 1, meanwhile?: () => void) => {
    const of = at(angle, id)!;
    const made = maps.makeStructureMaps([{ ...of.step, cycle: id }], () => Promise.reject(new Error("no molecule is put on the page")), of.replacing);
    meanwhile?.();
    await made;
  };
  return { doc, st, now: () => doc.getState(), at, map, make: (m: MapToMake[]) => maps.makeStructureMaps(m, async () => {}), errors };
}
/** The map numbers on the drawing, by each structure's heavy atoms in order. */
const numbers = (d: WorkspaceDocument) => [0, 1, 2].map((i) => d.model.atoms.filter((a) => a.el !== "H" && Math.floor(a.id / 100) === i).map((a) => a.map ?? 0));
const centres = (d: WorkspaceDocument) => d.model.bonds.filter((b) => b.reactingCentre).length;

/** Propen-1-ol's three isomers, each of the same four heavy atoms in one order: allyl alcohol, the enol, propanal. */
const ISOMERS = ["C=CCO", "CC=CO", "CCC=O"];

describe("*Atom map* on a catalytic cycle's arrow", () => {
  it("maps the structure before it onto the one after it, puts nothing on the page, and is offered as made there", async () => {
    const e = editing(onCycle(ISOMERS));
    expect(e.at(ARROWS.first)!.standing).toBe("none");
    await e.map(ARROWS.first);
    expect(e.errors).toEqual([]);
    const [kept] = e.now().structureMaps!;
    expect([kept.cycle, kept.map.complete, kept.map.shown]).toEqual([1, true, true]);
    expect([kept.map.reactant.drawnFrom.slice(0, 4), kept.map.product.drawnFrom.slice(0, 4)]).toEqual([[1, 2, 3, 4], [101, 102, 103, 104]]);
    expect(numbers(e.now())).toEqual([[1, 2, 3, 4], [1, 2, 3, 4], [0, 0, 0, 0]]);
    // (C1=C2-C3 to C1-C2=C3: two bonds of each side changed in order)
    expect(centres(e.now())).toBe(4);
    expect(e.now().molecules3d).toHaveLength(3);
    expect([e.at(ARROWS.first)!.standing, e.at(ARROWS.first)!.map!.id, e.at(ARROWS.second)!.standing]).toEqual(["ready", kept.id, "none"]);
    // one step, undone whole
    e.doc.undo();
    expect([e.now().structureMaps ?? [], numbers(e.now()).flat().some(Boolean), centres(e.now())]).toEqual([[], false, 0]);
  });

  it("all three arrows mapped: one numbering round the circle, whichever was mapped first", async () => {
    for (const order of [["first", "second", "last"], ["last", "first", "second"], ["second", "last", "first"]] as const) {
      const e = editing(onCycle(ISOMERS));
      for (const k of order) await e.map(ARROWS[k]);
      expect(e.now().structureMaps).toHaveLength(3);
      expect(numbers(e.now())).toEqual([[1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4]]);
      const schemes = pageSchemes(e.st());
      expect(e.now().structureMaps!.map((m) => schemeOfMap(schemes, { structureMap: m.id })!).map((s) => [s.keys.length, s.ring])).toEqual([[3, true], [3, true], [3, true]]);
    }
  });

  it("turned round, an arrow's map is of the way it went: offered anew, never exported backwards, and the new one takes the old ones' place", async () => {
    const e = editing(onCycle(ISOMERS));
    await e.map(ARROWS.first);
    await e.map(ARROWS.second);
    e.st().updateCycle(1, { ccw: true });
    const of = e.at(ARROWS.first)!;
    expect([of.standing, of.map, [...of.replacing].sort()]).toEqual(["changed", undefined, [1, 2]]);
    await e.map(ARROWS.first);
    expect(e.now().structureMaps!.map((m) => [m.map.reactant.drawnFrom[0], m.map.product.drawnFrom[0]])).toEqual([[101, 1]]);
    expect(numbers(e.now())[2]).toEqual([0, 0, 0, 0]);
    // the two arrows between two structures are each other's way back, and both stand
    const two = editing(onCycle(ISOMERS.slice(0, 2), [90, -90]));
    await two.map(0);
    await two.map(Math.PI);
    expect(two.now().structureMaps!.map((m) => [m.map.reactant.drawnFrom[0], m.map.product.drawnFrom[0]])).toEqual([[1, 101], [101, 1]]);
    expect([two.at(0)!.standing, two.at(Math.PI)!.standing]).toEqual(["ready", "ready"]);
    expect(numbers(two.now()).slice(0, 2)).toEqual([[1, 2, 3, 4], [1, 2, 3, 4]]);
    two.st().updateCycle(1, { ccw: true });
    expect([two.at(0)!, two.at(Math.PI)!].map((x) => [x.standing, x.map!.map.reactant.drawnFrom[0]])).toEqual([["ready", 101], ["ready", 1]]);
  });

  it("a structure come on to the circle between two mapped: neither arrow has a map, and mapping one takes the old one's place", async () => {
    const d = onCycle(ISOMERS);
    const away = { ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id > 200 ? { ...a, y: a.y - 40 * L } : a)) } };
    const e = editing({ ...away, molecules3d: [] });
    e.doc.edit("molecules", (x) => ({ ...x, molecules3d: d.molecules3d }));
    // (two on the circle: from the right back to the top, round by the left)
    await e.map(ARROWS.second);
    expect(e.now().structureMaps!.map((m) => m.map.reactant.drawnFrom[0])).toEqual([101]);
    e.doc.edit("put on", (x) => ({ ...x, model: { ...x.model, atoms: d.model.atoms.map((a) => ({ ...a, ...(x.model.atoms.find((p) => p.id === a.id)!.map ? { map: x.model.atoms.find((p) => p.id === a.id)!.map } : {}) })) } }));
    expect([e.at(ARROWS.second)!.standing, e.at(ARROWS.last)!.standing]).toEqual(["changed", "changed"]);
    await e.map(ARROWS.second);
    expect(e.now().structureMaps!.map((m) => [m.map.reactant.drawnFrom[0], m.map.product.drawnFrom[0]])).toEqual([[101, 201]]);
    expect(numbers(e.now())[0]).toEqual([0, 0, 0, 0]);
  });

  it("the cycle deleted, from its menu or selected: no number and no reacting centre of its maps stays; one undo brings them back", async () => {
    for (const how of ["menu", "selected"] as const) {
      const e = editing(onCycle(ISOMERS));
      await e.map(ARROWS.first);
      const was = e.now();
      if (how === "menu") e.st().removeCycle(1);
      else {
        e.st().selectCycles([1]);
        e.st().deleteSelection();
      }
      expect([e.now().cycles, e.now().structureMaps ?? []]).toEqual([[], []]);
      expect(e.now().model.atoms).toHaveLength(was.model.atoms.length);
      expect(e.now().model.atoms.some((a) => a.map) || e.now().molecules3d!.some((m) => m.atoms.some((a) => a.map))).toBe(false);
      expect(centres(e.now())).toBe(0);
      e.doc.undo();
      expect([e.now().model, e.now().structureMaps, e.now().cycles, e.now().molecules3d]).toEqual([was.model, was.structureMaps, was.cycles, was.molecules3d]);
    }
  });

  it("a map made between the two selected is the arrow's too, and stays when the cycle goes; another cycle's stays", async () => {
    const e = editing(onCycle(ISOMERS));
    await e.make([{ before: [[1, 2, 3, 4]], after: [[101, 102, 103, 104]] }]);
    expect([e.at(ARROWS.first)!.standing, e.now().structureMaps![0].cycle]).toEqual(["ready", undefined]);
    e.st().addCycle({ x: 100 * L, y: 0, r: R });
    e.st().removeCycle(2);
    expect(e.now().structureMaps).toHaveLength(1);
    e.st().removeCycle(1);
    expect(e.now().structureMaps).toHaveLength(1);
    expect(numbers(e.now()).slice(0, 2)).toEqual([[1, 2, 3, 4], [1, 2, 3, 4]]);
  });

  it("a structure of it edited: its numbers go, and it is offered anew; the way the cycle goes kept from its structure's menu", async () => {
    const e = editing(onCycle(ISOMERS));
    await e.map(ARROWS.first);
    e.doc.edit("a bond drawn single", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (b.a === 102 && b.b === 103 ? { ...b, order: 1 as const } : b)) } }));
    const of = e.at(ARROWS.first)!;
    expect([of.standing, of.replacing]).toEqual(["changed", [1]]);
    // (*Map again* on the structure after the arrow: still from the one before it)
    expect(stepOfMap(e.st(), e.now().structureMaps![0])).toEqual({ before: [[1, 2, 3, 4]], after: [[101, 102, 103, 104]] });
  });

  it("not kept where the cycle was turned round, taken away or left by a structure while its atoms were mapped", async () => {
    const changes: ((e: ReturnType<typeof editing>) => void)[] = [
      (e) => e.st().updateCycle(1, { ccw: true }),
      (e) => e.st().removeCycle(1),
      (e) => e.doc.edit("moved off", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id > 100 && a.id < 200 ? { ...a, x: a.x + 60 * L } : a)) } })),
    ];
    for (const change of changes) {
      const e = editing(onCycle(ISOMERS));
      await e.map(ARROWS.first, 1, () => change(e));
      expect(e.errors).toEqual(["The cycle changed while the atoms of its step were being mapped, so no map was kept."]);
      expect(e.now().structureMaps ?? []).toEqual([]);
    }
  });

  it("a substrate that comes in from words: the map is partial, its atoms named, and not written in 3D", async () => {
    // (ethene's two carbons on the circle, propan-1-ol's three and its O after it)
    const e = editing(onCycle(["C=C", "CCCO", "CCC=O"]));
    await e.map(ARROWS.first);
    const { map, standing } = e.at(ARROWS.first)!;
    expect([standing, e.errors]).toEqual(["incomplete", []]);
    expect(exportOf(e.st(), { structureMap: map!.id })).toEqual({ refused: "Every atom must be mapped to write the reaction in 3D, and this map is partial." });
    expect(numbers(e.now())[0]).toEqual([1, 2]);
    expect(numbers(e.now())[1].filter(Boolean).sort()).toEqual([1, 2]);
  });

  it("is written in 3D from the structure before the arrow to the one after it", async () => {
    const e = editing(onCycle(ISOMERS));
    await e.map(ARROWS.second);
    const of = exportOf(e.st(), { structureMap: e.at(ARROWS.second)!.map!.id });
    if ("refused" in of) throw new Error(of.refused);
    const [before, after] = mappedPairSdf(of.map, "step").split("$$$$\n");
    // (each side's C=C and C=O: the enol before, the aldehyde after)
    const doubles = (record: string) => record.split("\n").filter((l) => /^\s*\d+\s+\d+\s+2\s/.test(l)).map((l) => l.trim().split(/\s+/).slice(0, 2).map(Number));
    expect([doubles(before), doubles(after)]).toEqual([[[2, 3]], [[3, 4]]]);
  });

  it("saved and opened: still its cycle's, whatever that is numbered; a file whose cycle is not there opens with the map, of none", async () => {
    const e = editing(onCycle(ISOMERS));
    // (the cycle numbered 2 on the page: another before it, taken away)
    e.st().addCycle({ x: 0, y: 0, r: R });
    e.st().removeCycle(1);
    await e.map(ARROWS.first, 2);
    expect(e.now().structureMaps![0].cycle).toBe(2);
    const opened = (text: string) => {
      const o = editing(emptyWorkspaceDocument());
      o.st().openWorkspace(readWorkspace(text)!);
      return o;
    };
    const text = workspaceText(e.st());
    const o = opened(text);
    expect(o.now().structureMaps!.map((m) => m.cycle)).toEqual([o.now().cycles![0].id]);
    expect([numbers(o.now()), o.at(ARROWS.first, o.now().cycles![0].id)!.standing]).toEqual([numbers(e.now()), "ready"]);
    o.st().removeCycle(o.now().cycles![0].id);
    expect(o.now().model.atoms.some((a) => a.map)).toBe(false);
    const { cycles: _c, ...without } = JSON.parse(text);
    const alone = opened(JSON.stringify(without));
    expect(alone.now().structureMaps!.map((m) => [m.cycle, mapStanding({ atomMap: m.map }, alone.now().model)])).toEqual([[undefined, "ready"]]);
  });
});
