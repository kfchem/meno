/**
 * Atom maps on copies (docs/ATOM-MAPPING.md, *A mapped reaction copied*): one that goes whole is a map of the copy, apart from its
 * original in every way; of one that does not, nothing is on the copy - no number, no reacting centre, on the drawing or in 3D, nor in a
 * file written of it - while a number no map gave goes with its atom. And a map in a record that is not one is left out, and said.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { exportOf, mapAtoms, mappedPairSdf, mapStanding } from "../chem/atomMap";
import { reactionFileText } from "../chem/reactionFile";
import { copied, editing, mapsAfresh, mapsShown, mappedPage, numbersOn, put, select, type Editing } from "../chem/testdata/mappedPage";
import * as ops from "../document";
import { emptyWorkspaceDocument, schemeOf } from "../document";
import { drawnOf } from "../fileActions";
import type { ArrowAtomMap, Drawn } from "../store/types";
import { readRecord, recordText } from "./copyPaste";
import { signatureOf } from "./drawnLink";
import { partTaken } from "./partTaken";
import type { LeftOut } from "./readNotes";
import { readWorkspace, workspaceText } from "./workspace";

const ONE = [1, 2, 3, 4];
/** The numbers in the atom-atom mapping column of a reaction file's atom lines. */
const inFile = (part: Drawn) => reactionFileText(part).split("\n").filter((l) => /^ .{29} [A-Z][a-z]? +\d/.test(l)).map((l) => Number(l.slice(60, 63)));
/** A page's maps - its arrows', then those between structures - as they stand. */
const standing = (e: Editing) => [...e.now().arrows.flatMap((a) => (a.atomMap ? [mapStanding(a, e.now().model)] : [])), ...(e.now().structureMaps ?? []).map((m) => mapStanding({ atomMap: m.map }, e.now().model))];
/** `map` hidden or shown on `e`'s page: its last map's, or its first's. */
const shown = (e: Editing, which: "first" | "last", is: boolean) =>
  e.doc.edit("map", (x) => {
    const at = <T>(of: readonly T[]) => (which === "first" ? of[0] : of[of.length - 1]);
    if (!x.structureMaps?.length) return ops.setAtomMap(x, at(x.arrows).id, { ...at(x.arrows).atomMap!, shown: is });
    return ops.setStructureMaps(x, x.structureMaps.map((m) => (m === at(x.structureMaps!) ? { ...m, map: { ...m.map, shown: is } } : m)));
  });

describe.each([["of an arrow", false], ["between two structures, no arrow drawn", true]])("a map %s copied whole", (_what, between) => {
  const ways: [string, (e: Editing) => Editing][] = [
    ["copied and pasted on its page", (e) => (e.st().selectAll(), put(e, copied(e)), e)],
    ["dragged with the copy key", (e) => (e.st().selectAll(), e.st().pasteModel(partTaken(e.st())!.part, undefined, "copy-1"), e)],
    ["pasted twice, the first copy deleted", (e) => {
      e.st().selectAll();
      const part = copied(e);
      const first = put(e, part);
      put(e, part, { x: 0, y: 600 });
      e.st().deleteNamed({ atoms: first.atoms, arrows: first.arrows });
      if (between) e.doc.edit("its map", (x) => ops.setStructureMaps(x, x.structureMaps!.filter((m) => !first.atoms.includes([...mapAtoms(m.map)][0]))));
      return e;
    }],
  ];

  it.each(ways)("%s: the copy's own, and each hidden, shown, deleted or changed alone", (_how, copy) => {
    const { d, ids } = mappedPage(1, { between });
    const e = copy(editing(d));
    const mine = e.now().model.atoms.map((a) => a.id).filter((id) => !ids.flat().includes(id));
    expect(standing(e)).toEqual(["ready", "ready"]);
    expect([numbersOn(e.now(), ids.flat()), numbersOn(e.now(), mine)]).toEqual([[...ONE, ...ONE], [...ONE, ...ONE]]);
    expect(mapsShown(e.now())).toEqual(mapsAfresh(e.now()));
    for (const which of ["last", "first"] as const) {
      const [other, own] = which === "last" ? [ids.flat(), mine] : [mine, ids.flat()];
      shown(e, which, false);
      expect([numbersOn(e.now(), own), numbersOn(e.now(), other)], `the ${which} hidden`).toEqual([Array(8).fill(0), [...ONE, ...ONE]]);
      expect(mapsShown(e.now())).toEqual(mapsAfresh(e.now()));
      e.doc.undo();
      e.st().deleteNamed({ atoms: [own[2]] });
      expect([numbersOn(e.now(), own), numbersOn(e.now(), other)], `the ${which} changed`).toEqual([Array(8).fill(0), [...ONE, ...ONE]]);
      expect(standing(e).sort()).toEqual(["changed", "ready"]);
      e.doc.undo();
    }
  });

  it("onto another page, whose atoms have the ids it was copied with: its own there, theirs untouched", () => {
    const { d, ids } = mappedPage(1, { between });
    const e = editing(d);
    e.st().selectAll();
    const theirs = ids.flat().map((id, i) => ({ id, el: "N", x: 2 * i, y: -200, r: 0.9, map: 60 + i }));
    const f = editing({ ...emptyWorkspaceDocument(), model: { atoms: theirs, bonds: [] }, nextId: 1000 });
    const { atoms } = put(f, copied(e));
    expect([standing(f), numbersOn(f.now(), atoms), numbersOn(f.now(), ids.flat())]).toEqual([["ready"], [...ONE, ...ONE], theirs.map((a) => a.map)]);
    f.doc.undo();
    expect([f.now().arrows, f.now().structureMaps ?? [], f.now().model.atoms]).toEqual([[], [], theirs]);
  });

  it("cut and pasted: as it was, and a copy of a map hidden is hidden", () => {
    const { d } = mappedPage(1, { between });
    const e = editing(d);
    shown(e, "first", false);
    e.st().selectAll();
    const part = copied(e);
    e.st().deleteSelection();
    expect(e.now().model.atoms).toEqual([]);
    const { atoms } = put(e, part);
    expect([standing(e).slice(-1), numbersOn(e.now(), atoms)]).toEqual([["ready"], Array(8).fill(0)]);
    shown(e, "last", true);
    expect(numbersOn(e.now(), atoms)).toEqual([...ONE, ...ONE]);
  });

  it("of a drawing changed since it was made: pasted, and it says so of the copy", () => {
    const { d, ids } = mappedPage(1, { between });
    const e = editing(d);
    e.st().deleteNamed({ atoms: [ids[1][3]] });
    e.st().selectAll();
    const { atoms } = put(e, copied(e));
    expect(numbersOn(e.now(), atoms)).toEqual(Array(7).fill(0));
    // (an atom of it gone, it cannot be whole on the copy: left behind. A bond of it changed, it is all there, and pasted as changed)
    expect(standing(e)).toEqual(["changed"]);
    const f = editing(d);
    f.doc.edit("bond", (x) => ({ ...x, model: { ...x.model, bonds: x.model.bonds.map((b, i) => (i ? b : { ...b, order: 2 as const })) } }));
    f.st().selectAll();
    const second = put(f, copied(f));
    expect([standing(f), numbersOn(f.now(), second.atoms)]).toEqual([["changed", "changed"], Array(8).fill(0)]);
  });
});

describe("part of a mapped scheme copied: nothing of a map that did not come whole", () => {
  const { d, ids, arrows } = mappedPage(2);
  const parts: [string, number[], number[], number[]][] = [
    ["the first structure alone", ids[0], [], []],
    ["the middle structure alone, with its molecule in 3D", ids[1], [], [2]],
    ["the last structure alone, with its molecule in 3D", ids[2], [], [3]],
    ["the first structure and its arrow", ids[0], [arrows[0]], [1]],
    ["both arrows alone", [], arrows, []],
    ["the first and the last structure and both arrows", [...ids[0], ...ids[2]], arrows, [1, 3]],
    ["a molecule in 3D alone", [], [], [2]],
  ];

  it.each(parts)("%s", (_what, atoms, arrowIds, solids) => {
    for (const drag of [false, true]) {
      const e = editing(d);
      select(e, atoms, arrowIds, solids);
      const part = partTaken(e.st())!.part;
      const before = mapsShown(e.now());
      const f = drag ? e : editing();
      const brought = put(f, drag ? part : copied(e));
      expect([brought.atoms.length, brought.arrows.length]).toEqual([atoms.length, arrowIds.length]);
      const its = <T extends { id: number }>(all: readonly T[], of: readonly number[]) => all.filter((x) => of.includes(x.id));
      expect(its(f.now().arrows, brought.arrows).filter((a) => a.atomMap)).toEqual([]);
      expect(its(f.now().model.atoms, brought.atoms).filter((a) => a.map || a.numberShown === "map")).toEqual([]);
      expect(f.now().model.bonds.filter((b) => brought.atoms.includes(b.a) && b.reactingCentre)).toEqual([]);
      const solidsNow = (f.now().molecules3d ?? []).slice(drag ? 3 : 0);
      expect(solidsNow).toHaveLength(solids.length);
      expect(solidsNow.filter((m) => m.atoms.some((a) => a.map) || m.mapFrames || m.atomNumbers)).toEqual([]);
      if (brought.atoms.length && brought.arrows.length === 1) {
        select(f, brought.atoms, brought.arrows);
        expect(inFile(partTaken(f.st())!.part).filter(Boolean)).toEqual([]);
      }
      // (what it was copied from: as it was)
      if (drag) expect([mapsShown(f.now()).atoms, mapsShown(f.now()).molecules3d.slice(0, 3)]).toEqual([before.atoms, before.molecules3d]);
    }
  });

  // (its arrow, between the two structures copied, comes with them, selected or not)
  it.each([[[arrows[1]]], [[]]])("the second step whole: its map, numbered from its own starting material, and nothing of the first's", (arrow) => {
    const e = editing(d);
    select(e, [...ids[1], ...ids[2]], arrow, [2, 3]);
    const f = editing();
    put(f, copied(e));
    expect([standing(f), mapsShown(f.now())]).toEqual([["ready"], mapsAfresh(f.now())]);
    expect(f.now().model.bonds.some((b) => b.reactingCentre)).toBe(true);
  });

  it("a picture or a file written of it shows the page as it is, numbers and all", () => {
    const e = editing(d);
    select(e, ids[0], [], [1]);
    const { part } = partTaken(e.st())!;
    expect([part.atoms.map((a) => a.map), part.molecules3d![0].atoms.slice(0, 4).map((a) => a.map)]).toEqual([ONE, ONE]);
    expect(recordText(part)).not.toContain('"map"');
    expect(recordText(part)).not.toContain("mapsLeft");
  });

  it("numbers no map of the page gave stay with their atoms: a file's, a hand's", () => {
    // (a file's reaction, numbered 11 to 14 on both sides, a centre marked - and beside it a mapped step)
    const file = [0, 1].flatMap((s) => [0, 1, 2, 3].map((i) => ({ id: 5000 + 10 * s + i, el: "C", x: 40 * s + 1.5 * i, y: 200, r: 0.9, map: 11 + i, numberShown: "map" as const })));
    const bonds = [0, 1].flatMap((s) => [0, 1, 2].map((i) => ({ id: 6000 + 10 * s + i, a: 5000 + 10 * s + i, b: 5001 + 10 * s + i, order: 1 as const, ...(i === 1 ? { reactingCentre: 4 } : {}) })));
    const e = editing({ ...d, model: { atoms: [...d.model.atoms, ...file], bonds: [...d.model.bonds, ...bonds] } });
    for (const taken of [file.map((a) => a.id), file.slice(0, 4).map((a) => a.id), [...ids[0], ...file.map((a) => a.id)]]) {
      select(e, taken);
      for (const part of [copied(e), partTaken(e.st())!.part]) {
        const f = editing();
        put(f, part);
        expect(f.now().model.atoms.flatMap((a) => (a.map ? [a.map] : []))).toEqual(file.filter((a) => taken.includes(a.id)).map((a) => a.map));
        expect(f.now().model.bonds.filter((b) => b.reactingCentre === 4)).toHaveLength(taken.length === 4 ? 1 : 2);
      }
    }
  });
});

describe("a copy written in 3D", () => {
  const paired = () => {
    const { d, ids, arrows } = mappedPage(1);
    return { ids, arrows, e: editing({ ...d, arrows: d.arrows.map((a) => ({ ...a, atomMap: { ...a.atomMap!, pairs: { before: [0, 1], after: [0, 1] } } })) }) };
  };
  const sdf = (e: Editing) => {
    const of = exportOf(e.st(), { arrow: e.now().arrows[0].id });
    return "map" in of ? { pairs: of.map.pairs, text: mappedPairSdf(of.map, "x") } : of;
  };

  it("its conformers paired where its molecules in 3D came with it; without them, the map's own two - never refused as changed", () => {
    const { e, ids, arrows } = paired();
    e.st().selectAll();
    const f = editing();
    put(f, copied(e));
    expect(f.now().arrows[0].atomMap!.pairs).toEqual({ before: [0, 1], after: [0, 1] });
    for (const solids of [[], [1]]) {
      select(e, ids.flat(), arrows, solids);
      const g = editing();
      put(g, copied(e));
      expect(g.now().arrows[0].atomMap!.pairs).toBeUndefined();
      expect(sdf(g)).toEqual({ pairs: undefined, text: (sdf(e) as { text: string }).text });
    }
  });
});

describe("a map in a record", () => {
  const record = (between: boolean) => {
    const e = editing(mappedPage(1, { between, solids: false }).d);
    e.st().selectAll();
    return JSON.parse(recordText(partTaken(e.st())!.part)) as Drawn & { arrows: { atomMap?: ArrowAtomMap }[]; structureMaps?: { map: ArrowAtomMap }[] };
  };
  const mapsOf = (r: Drawn) => [...(r.arrows ?? []).flatMap((a) => a.atomMap ?? []), ...(r.structureMaps ?? []).map((m) => m.map)];
  const withMap = (r: ReturnType<typeof record>, map: unknown) =>
    JSON.stringify(r.structureMaps ? { ...r, structureMaps: [{ map }] } : { ...r, arrows: r.arrows.map((a) => ({ ...a, atomMap: map })) });
  // (an arrow's of atoms that are not there may be the map of the reaction it was copied from: chem/mapsOpened)
  const said = (left: LeftOut | undefined, between: boolean) => (between ? (left?.structureMap ?? 0) : (left?.arrowMap ?? 0) + (left?.copiedMap ?? 0));

  it.each([false, true])("with another value at any place of it: read as one, or left out and said - and what is read is pasted, shown and written (between structures: %s)", (between) => {
    const r = record(between);
    const [map] = mapsOf(r);
    const places = (v: unknown, path: string[] = []): string[][] => (v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [[...path, k], ...places(x, [...path, k])]) : []);
    let left = 0;
    for (const path of places(map))
      for (const stray of [null, 7, -1, 1.5, "C", [], {}, true]) {
        const other = structuredClone(map) as unknown as Record<string, unknown>;
        (path.slice(0, -1).reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], other) as Record<string, unknown>)[path[path.length - 1]] = stray;
        const read = readRecord(withMap(r, other))!;
        const name = `${path.join(".")} = ${JSON.stringify(stray)}`;
        expect(read.atoms, name).toHaveLength(8);
        expect(mapsOf(read).length + said(read.leftOut, between), name).toBe(1);
        if (!mapsOf(read).length) {
          left++;
          continue;
        }
        const f = editing();
        put(f, read);
        shown(f, "first", true);
        f.st().selectAll();
        expect(() => copied(f), name).not.toThrow();
      }
    expect(left).toBeGreaterThan(300);
  }, 60_000);

  it.each([false, true])("that is no map, or of atoms that are not there, is left out and said; the structures are read (between structures: %s)", (between) => {
    const r = record(between);
    const [map] = mapsOf(r);
    const gone = { ...map, product: { ...map.product, drawnFrom: map.product.drawnFrom.map((id) => (id == null ? null : id + 5000)) } };
    for (const other of [7, "map", [], {}, { maps: 3 }, { ...map, maps: undefined }, gone]) {
      const read = readRecord(withMap(r, other))!;
      expect([read.atoms.length, mapsOf(read), said(read.leftOut, between)], JSON.stringify(other).slice(0, 60)).toEqual([8, [], 1]);
    }
    // (cut short anywhere, a record is none, and nothing throws)
    const text = JSON.stringify(r);
    for (let n = 0; n < text.length; n += 97) expect(readRecord(text.slice(0, n))).toBeNull();
  });

  it("a map between structures is in the drawing a document holds and opens again, and a mass number in a map stays in it", () => {
    const { d } = mappedPage(1, { between: true });
    const heavy = (side: ArrowAtomMap["reactant"]) => ({ ...side, atoms: side.atoms.map((a, i) => (i ? a : { ...a, isotope: 13 })) });
    const e = editing({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id % 100 === 1 ? { ...a, isotope: 13 } : a)) } });
    e.doc.edit("mapped again", (x) => {
      const [{ map }] = x.structureMaps!;
      const made = { ...map, reactant: heavy(map.reactant), product: heavy(map.product) };
      return ops.setStructureMaps(x, [{ id: 1, map: { ...made, drawnAs: signatureOf(x.model, mapAtoms(map)) } }]);
    });
    expect(standing(e)).toEqual(["ready"]);
    const read = readRecord(recordText(drawnOf(e.st())))!;
    const f = editing();
    f.st().openModel(read, schemeOf(read));
    expect([standing(f), f.now().structureMaps![0].map]).toEqual([["ready"], e.now().structureMaps![0].map]);
    const g = editing();
    g.st().openWorkspace(readWorkspace(workspaceText(e.st()))!, true);
    expect([standing(g), g.now().structureMaps![0].map]).toEqual([["ready"], e.now().structureMaps![0].map]);
  });
});
