/**
 * What a reaction's atom map leaves behind when its arrow is deleted (document `removeArrow`, `deleteDrawn`): nothing. No atom of its
 * structures keeps a map number, on the drawing or in 3D, and no bond stays marked a reacting centre; a step that stays is numbered
 * from its own starting material; and what the map did not write - a file's own numbers, another arrow's - is left alone, on a page
 * where the reaction was pasted too (utils/drawnLink `mapRelinked`).
 */
import { describe, expect, it } from "vitest";
import * as ops from "../document";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { ArrowAtomMap, Drawn, Molecule3D } from "../store/types";
import { mapRelinked, signatureOf } from "../utils/drawnLink";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { exportOf, mapAtoms, mapStanding } from "./atomMap";
import { readMap } from "./structureMaps";
import { schemeOf } from "./testdata/reactionStep";

/** Cyclohexanone reduced to cyclohexanol, and that oxidised to the ketone again: both steps mapped and shown, the first two structures in 3D too. */
function mapped(): { d: WorkspaceDocument; ids: number[][] } {
  const { model, arrows, ids } = schemeOf(["O=C1CCCCC1", "OC1CCCCC1", "O=C1CCCCC1"], [7, 7]);
  // (each side with its bonds, so that the C=O made a C-O is a reacting centre)
  const withBonds = (side: ArrowAtomMap["reactant"]) => ({
    ...side,
    bonds: model.bonds.flatMap((b) => (side.drawnFrom.includes(b.a) && side.drawnFrom.includes(b.b) ? [{ a1: side.drawnFrom.indexOf(b.a), a2: side.drawnFrom.indexOf(b.b), order: b.order as 1 | 2 }] : [])),
  });
  const molecule = (id: number, of: number[]) =>
    ({
      id,
      atoms: of.map((x) => model.atoms.find((a) => a.id === x)!).map((a) => ({ el: a.el, x: a.x, y: a.y, z: 0 })),
      bonds: [],
      at: { x: 0, y: -20 * id },
      drawnFrom: [...of],
      drawnAs: signatureOf(model, of),
    }) as unknown as Molecule3D;
  let d: WorkspaceDocument = {
    ...emptyWorkspaceDocument(),
    model,
    arrows: arrows.map(({ atomMap: _m, ...a }) => a),
    molecules3d: [molecule(1, ids[0]), molecule(2, ids[1])],
    nextId: 10_000,
    nextMolecule3dId: 3,
  };
  for (const a of arrows) d = ops.setAtomMap(d, a.id, { ...a.atomMap!, reactant: withBonds(a.atomMap!.reactant), product: withBonds(a.atomMap!.product), shown: true });
  return { d, ids };
}

const numbersOf = (d: WorkspaceDocument, ids: number[]) => ids.map((id) => d.model.atoms.find((a) => a.id === id)!.map ?? 0);
const centresOn = (d: WorkspaceDocument, ids: number[]) => d.model.bonds.filter((b) => ids.includes(b.a) && b.reactingCentre).length;
const in3d = (d: WorkspaceDocument, id: number) => d.molecules3d!.find((m) => m.id === id)!.atoms.map((a) => a.map ?? 0);

const ways: [string, (d: WorkspaceDocument, arrow: number) => WorkspaceDocument][] = [
  ["from its menu", (d, arrow) => ops.removeArrow(d, arrow)],
  ["selected, with Delete or Cut", (d, arrow) => ops.deleteDrawn(d, new Set(), new Set(), new Set([arrow]), new Set())],
];

describe.each(ways)("a mapped arrow deleted %s", (_how, remove) => {
  it("the one step mapped: no number and no reacting centre stays, on the drawing or in 3D", () => {
    const { d, ids } = mapped();
    const one = remove(d, 9002);
    // (what there is to leave behind)
    expect(numbersOf(one, ids[0])).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(centresOn(one, ids[0])).toBeGreaterThan(0);
    expect(in3d(one, 1)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const none = remove(one, 9001);
    expect(none.arrows).toEqual([]);
    expect(none.model.atoms.filter((a) => a.map || a.numberText || a.numberShown)).toEqual([]);
    expect(none.model.bonds.filter((b) => b.reactingCentre)).toEqual([]);
    expect(none.molecules3d!.flatMap((m) => m.atoms).filter((a) => a.map)).toEqual([]);
    expect(none.molecules3d!.filter((m) => m.atomNumbers || m.mapFrames)).toEqual([]);
  });

  it("the first of two steps: its starting material keeps no number, and the step that stays has its own", () => {
    const { d, ids } = mapped();
    const left = remove(d, 9001);
    expect([numbersOf(left, ids[0]), centresOn(left, ids[0]), in3d(left, 1)]).toEqual([[0, 0, 0, 0, 0, 0, 0], 0, [0, 0, 0, 0, 0, 0, 0]]);
    expect([numbersOf(left, ids[1]), in3d(left, 2)]).toEqual([
      [1, 2, 3, 4, 5, 6, 7],
      [1, 2, 3, 4, 5, 6, 7],
    ]);
    expect([numbersOf(left, ids[2]), centresOn(left, ids[2])]).toEqual([[1, 2, 3, 4, 5, 6, 7], 1]);
  });
});

it("an arrow with no map deleted leaves the drawing as it is", () => {
  const { d } = mapped();
  const more = { ...d, arrows: [...d.arrows, { id: 1, x: 0, y: 300, angle: 0, length: 40 }] };
  expect(ops.removeArrow(more, 1).model).toBe(more.model);
});

/** An editor on `d`, as the page has it: every change a step of its own. */
function editing(d: WorkspaceDocument) {
  const doc = createWorkspaceDocument();
  doc.reset(d);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, st: () => store.getState(), now: () => doc.getState() };
}
/** All of `e`'s page selected and copied, as Copy takes it, through the text a copy is written as. */
function copied(e: ReturnType<typeof editing>): Drawn {
  e.st().selectAll();
  return JSON.parse(JSON.stringify(partTaken(e.st())!.part)) as Drawn;
}
const mapsStand = (d: WorkspaceDocument) => d.arrows.map((a) => mapStanding(a, d.model));

describe("deleted in the editor", () => {
  it("one undo gives the numbers, the reacting centres and the arrow back; a redo takes them again", () => {
    const { d } = mapped();
    const e = editing(d);
    e.st().removeArrow(9001);
    const left = e.now();
    expect(left.model).not.toEqual(d.model);
    e.doc.undo();
    expect([e.now().model, e.now().molecules3d, e.now().arrows]).toEqual([d.model, d.molecules3d, d.arrows]);
    e.doc.redo();
    expect([e.now().model, e.now().molecules3d]).toEqual([left.model, left.molecules3d]);
  });

  it("with one of its structures: the structure that stays keeps no number of it", () => {
    const { d, ids } = mapped();
    const one = ops.removeArrow(d, 9002);
    const left = ops.deleteDrawn(one, new Set(ids[0]), new Set(), new Set([9001]), new Set());
    expect(left.model.atoms).toHaveLength(d.model.atoms.length - ids[0].length);
    expect([left.model.atoms.filter((a) => a.map), left.model.bonds.filter((b) => b.reactingCentre)]).toEqual([[], []]);
  });

  it("a file's own numbers on another structure stay", () => {
    const { d } = mapped();
    const own = [50, 51, 52].map((id, i) => ({ id, el: "C", x: 1.5 * i, y: 90, r: 0.9, map: 7 - i }));
    const more: WorkspaceDocument = { ...d, model: { ...d.model, atoms: [...d.model.atoms, ...own] } };
    const none = ops.removeArrow(ops.removeArrow(more, 9001), 9002);
    expect(none.model.atoms.filter((a) => a.map).map((a) => [a.id, a.map])).toEqual([[50, 7], [51, 6], [52, 5]]);
  });
});

describe("a mapped reaction pasted has the map of the copy", () => {
  it("on the same page: each arrow's map holds its own structures, and deleting either leaves the other's numbers", () => {
    const { d, ids } = mapped();
    const e = editing(ops.removeArrow(d, 9002));
    const was = new Set(e.now().model.atoms.map((a) => a.id));
    e.st().pasteModel(copied(e));
    const both = e.now();
    expect(mapsStand(both)).toEqual(["ready", "ready"]);
    const [first, second] = both.arrows;
    expect([[...mapAtoms(first.atomMap!)].every((id) => was.has(id)), [...mapAtoms(second.atomMap!)].some((id) => was.has(id))]).toEqual([true, false]);
    const mine = [...second.atomMap!.reactant.drawnFrom] as number[];
    expect([numbersOf(both, ids[0]), numbersOf(both, mine)]).toEqual([
      [1, 2, 3, 4, 5, 6, 7],
      [1, 2, 3, 4, 5, 6, 7],
    ]);
    // the copy's deleted: its numbers go, on the drawing and in 3D; the first's stay
    e.st().removeArrow(second.id);
    expect([numbersOf(e.now(), ids[0]), numbersOf(e.now(), mine)]).toEqual([
      [1, 2, 3, 4, 5, 6, 7],
      [0, 0, 0, 0, 0, 0, 0],
    ]);
    expect(e.now().molecules3d!.map((m) => m.atoms.some((a) => a.map))).toEqual([true, true, false, false]);
    e.doc.undo();
    // and the first's deleted
    e.st().removeArrow(first.id);
    expect([numbersOf(e.now(), ids[0]), numbersOf(e.now(), mine)]).toEqual([
      [0, 0, 0, 0, 0, 0, 0],
      [1, 2, 3, 4, 5, 6, 7],
    ]);
  });

  it("on another page, whose atoms have the ids it was copied with: their own numbers are not touched", () => {
    const { d } = mapped();
    const source = editing(d);
    const part = copied(source);
    // (a structure read from a file with its own map numbers, by the ids the reaction's have on their page)
    const taken = d.model.atoms.slice(0, 4).map((a, i) => ({ id: a.id, el: "N", x: 1.5 * i, y: 200, r: 0.9, map: 60 + i }));
    const e = editing({ ...emptyWorkspaceDocument(), model: { atoms: taken, bonds: [] }, nextId: 20_000 });
    e.st().pasteModel(part);
    expect(mapsStand(e.now())).toEqual(["ready", "ready"]);
    for (const a of [...e.now().arrows]) e.st().removeArrow(a.id);
    expect(e.now().model.atoms.filter((a) => a.map).map((a) => [a.id, a.map])).toEqual(taken.map((a) => [a.id, a.map]));
  });

  it("is written in 3D as the copy's own: on another page too, and not the first reaction's once a structure of the copy is changed", () => {
    const { d } = mapped();
    const source = editing(ops.removeArrow(d, 9002));
    const written = (e: ReturnType<typeof editing>) => exportOf(e.st(), { arrow: e.now().arrows[e.now().arrows.length - 1].id });
    const other = editing(emptyWorkspaceDocument());
    other.st().pasteModel(copied(source));
    expect("map" in written(other)).toBe(true);
    // on the same page: the pasted ketone given a methyl
    const was = new Set(source.now().model.atoms.map((a) => a.id));
    source.st().pasteModel(copied(source));
    expect("map" in written(source)).toBe(true);
    const at = source.now().model.atoms.find((a) => !was.has(a.id))!;
    source.doc.edit("a methyl drawn", (x) => ({
      ...x,
      model: { ...x.model, atoms: [...x.model.atoms, { id: 60_000, el: "C", x: at.x - 1.8, y: at.y, r: 0.9 }], bonds: [...x.model.bonds, { id: 60_001, a: at.id, b: 60_000, order: 1 }] },
    }));
    expect(written(source)).toEqual({ refused: expect.any(String) });
  });

  it("the arrow alone, or with one of its structures, brings no map", () => {
    const { d, ids } = mapped();
    const one = ops.removeArrow(d, 9002);
    for (const atoms of [[], one.model.atoms.filter((a) => ids[0].includes(a.id))]) {
      const e = editing(one);
      e.st().pasteModel({ atoms, bonds: one.model.bonds.filter((b) => atoms.some((a) => a.id === b.a)), arrows: one.arrows } as Drawn);
      expect(e.now().arrows.map((a) => !!a.atomMap)).toEqual([true, false]);
      expect(numbersOf(e.now(), ids[0])).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
  });

  it("made of the drawing before a change, it is so of the copy too; a haptic bond's ring and a wedge are the copy's own", () => {
    const { d } = mapped();
    const { model } = d;
    const map = d.arrows[0].atomMap!;
    const moved = new Map(model.atoms.map((a) => [a.id, a.id + 500]));
    // (a wedge narrow at an atom, and a bond to the middle of three: both read by the ids of the page it lies on)
    const [p, q, r, s] = map.reactant.drawnFrom as number[];
    const bonds = [...model.bonds.map((b, i) => (i === 1 ? { ...b, stereo: "up" as const, narrow: b.a } : b)), { id: 9900, a: p, b: s, order: 1 as const, endpoints: [q, r, s] }];
    const page = { atoms: model.atoms, bonds };
    const put = { atoms: page.atoms.map((a) => ({ ...a, id: moved.get(a.id)! })), bonds: bonds.map((b) => ({ ...b, a: moved.get(b.a)!, b: moved.get(b.b)!, ...("narrow" in b ? { narrow: moved.get(b.narrow!)! } : {}), ...("endpoints" in b ? { endpoints: b.endpoints!.map((x) => moved.get(x)!) } : {}) })) };
    const held = { ...map, drawnAs: signatureOf(page, mapAtoms(map)) };
    const now = mapRelinked(held, page, put, (id) => moved.get(id))!;
    expect(mapStanding({ atomMap: now }, put)).toBe("ready");
    const old = mapRelinked({ ...held, drawnAs: "another" }, page, put, (id) => moved.get(id))!;
    expect(mapStanding({ atomMap: old }, put)).toBe("changed");
  });

  it("what it was made without, and with a doubt, is the copy's own: a structure not copied is none of it", () => {
    const { d } = mapped();
    const map = d.arrows[0].atomMap!;
    const [reactant, product] = [map.reactant, map.product].map((side) => side.drawnFrom as number[]);
    const all = new Map([...reactant, ...product, 9500].map((id) => [id, id + 500]));
    const put = { atoms: d.model.atoms.map((a) => ({ ...a, id: a.id + 500 })), bonds: d.model.bonds.map((b) => ({ ...b, a: b.a + 500, b: b.b + 500 })) };
    const copied = mapRelinked({ ...map, left: [9500, 9600], doubted: reactant }, d.model, put, (id) => all.get(id))!;
    expect([copied.left, copied.doubted]).toEqual([[10000], reactant.map((id) => id + 500)]);
    const sides = { reactants: [copied.doubted!], products: [product.map((id) => id + 500)] };
    expect(mapStanding({ atomMap: copied }, put, sides)).toBe("ready");
    expect(mapStanding({ atomMap: { ...copied, doubted: reactant } }, put, sides)).toBe("changed");
    const none = mapRelinked({ ...map, left: [9600] }, d.model, put, (id) => all.get(id))!;
    expect("left" in none || "doubted" in none).toBe(false);
  });

  it("what it was made without, and with a doubt, is read again from a file and a copy: another map's, or what is no atom's number, is not", () => {
    const { d } = mapped();
    const map = d.arrows[0].atomMap!;
    const own = map.reactant.drawnFrom as number[];
    const read = (m: object) => readMap(JSON.parse(JSON.stringify(m)))!;
    const kept = { ...map, left: [9500], doubted: own };
    expect(read(kept)).toEqual(kept);
    expect(read({ ...map, left: [own[0], "9500", 9500.5, null], doubted: [9500] })).toEqual(map);
    expect(read({ ...map, left: 7, doubted: {} })).toEqual(map);
    const page = { ...d, arrows: d.arrows.map((a, i) => (i ? a : { ...a, atomMap: kept })) };
    const saved = readWorkspace(workspaceText(editing(page).st()))!;
    expect([saved.drawn.arrows![0].atomMap!.left, saved.drawn.arrows![0].atomMap!.doubted]).toEqual([[9500], own]);
  });
});
