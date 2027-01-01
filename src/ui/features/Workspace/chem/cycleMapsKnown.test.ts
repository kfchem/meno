/**
 * A cycle's arrow knows its own map again (chem/cycleMaps `stepMapAt`; docs/ATOM-MAPPING.md, *On a catalytic cycle*): of complexes whose
 * ligands are labels, or a ring bound through its middle - atoms in 3D that the drawing has none of - through a save, an edit elsewhere,
 * the next arrow's map and undo; and mapping one arrow never takes the map of the one beside it.
 */
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("../../../../lib/roles/worker", async (orig) => ({ ...(await orig<object>()), chemWorker: async () => ({ asking: () => ({}) }), rolePlugin: () => undefined }));
vi.mock("./make3d", async (orig) => ({ ...(await orig<object>()), conformersOnPage: async (_chem: unknown, _stereo: unknown, block: Block) => [inSpace(block)] }));
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { readMolfile } from "../../../../lib/chem/ctfile";
import { ontoCycle } from "../../../../lib/chem/cycle";
import { styleOf } from "../../../../lib/chem/style";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import * as ops from "../document";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cycleThings } from "../utils/cycles";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { metalAloneSaid } from "./atomMap";
import { stepMapAt } from "./cycleMaps";
import type { Block } from "./blocks3d";
import { drawnAt } from "./testdata/reactionStep";
import { useAtomMaps } from "./useAtomMaps";
import "../../../../testing/cleaningThere";

/** A stand-in for the plugin that makes a structure in 3D: the atoms and bonds it is sent, flat, C, N and O given the hydrogens they lack. */
function inSpace({ molblock }: Block) {
  const sent = readMolfile(molblock)!;
  const stars = sent.atoms.flatMap((a, i) => (a.symbol === "*" ? [i] : []));
  const atoms: { el: string }[] = sent.atoms.map((a) => ({ el: a.symbol }));
  const frame = sent.atoms.flatMap((a) => [a.x, a.y, 0]);
  const bonds = sent.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.type > 3 ? 1 : b.type }));
  sent.atoms.forEach((a, i) => {
    const has = bonds.filter((b) => (b.a1 === i || b.a2 === i) && !stars.includes(b.a1) && !stars.includes(b.a2)).reduce((t, b) => t + b.order, 0);
    for (let h = has; h < (({ C: 4, N: 3, O: 2 } as Record<string, number>)[a.symbol] ?? 0); h++) {
      bonds.push({ a1: i, a2: atoms.length, order: 1 });
      atoms.push({ el: "H" });
      frame.push(a.x + Math.cos(2 * h), a.y + Math.sin(2 * h), 0.5);
    }
  });
  return { atoms, bonds, frames: [frame], energies: [0], chosen: { atoms: {}, bonds: {} }, stars };
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** A metal with what is bonded to it round it, each an element or a label. */
const complex = (metal: string, ...ligands: string[]): Model => ({
  atoms: [metal, ...ligands].map((el, k) => ({ id: 1 + k, el, r: 0.9, x: k ? L * Math.cos((2 * Math.PI * k) / ligands.length) : 0, y: k ? L * Math.sin((2 * Math.PI * k) / ligands.length) : 0 })),
  bonds: ligands.map((_, k) => ({ id: 50 + k, a: 1, b: 2 + k, order: 1 as const })),
});
/** Benzene bound to ruthenium through its middle, a star, with two more ligands. */
const arene = (...ligands: string[]): Model => ({
  atoms: [
    { id: 1, el: "Ru", r: 0.9, x: 0, y: -2 * L },
    ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 2 + k, el: "C", r: 0.9, x: L * Math.cos(rad(60 * k)), y: 0.3 * L * Math.sin(rad(60 * k)) })),
    { id: 8, el: "*", r: 0.9, x: 0, y: 0 },
    ...ligands.map((el, k) => ({ id: 9 + k, el, r: 0.9, x: k ? L : -L, y: -2.6 * L })),
  ],
  bonds: [
    ...[0, 1, 2, 3, 4, 5].map((k) => ({ id: 20 + k, a: 2 + k, b: 2 + ((k + 1) % 6), order: (k % 2 ? 1 : 2) as 1 | 2 })),
    { id: 30, a: 1, b: 8, order: 1, coordination: true, endpoints: [2, 3, 4, 5, 6, 7], attach: "all" } as Model["bonds"][number],
    ...ligands.map((_, k) => ({ id: 40 + k, a: 1, b: 9 + k, order: 1 as const })),
  ],
});

/** Structures round a cycle from the top, clockwise, spaced alike: the first's atoms numbered from 1, the next's from 101. */
function round(structures: (Model | string)[], r = 9 * L): WorkspaceDocument {
  const d = ops.addCycle(emptyWorkspaceDocument(), { x: 0, y: 0, r });
  const model: Model = { atoms: [], bonds: [] };
  structures.forEach((s, i) => {
    const [from, at] = [100 * i, rad(90 - (360 * i) / structures.length)];
    const [x, y] = [r * Math.cos(at), r * Math.sin(at)];
    const drawn: Model =
      typeof s === "string"
        ? drawnAt(fromSmiles(s), from + 1, x, y)
        : {
            atoms: s.atoms.map((a) => ({ ...a, id: a.id + from, x: a.x + x, y: a.y + y })),
            bonds: s.bonds.map((b) => ({ ...b, id: b.id + from, a: b.a + from, b: b.b + from, ...(b.endpoints ? { endpoints: b.endpoints.map((e) => e + from) } : {}) })),
          };
    const { box } = cycleThings(drawn, [], styleOf(d.style))[0];
    // (its middle on the line, and at its angle: the box's own middle put there)
    const by = ontoCycle(d.cycles![0], box);
    model.atoms.push(...drawn.atoms.map((a) => ({ ...a, x: a.x + by.x, y: a.y + by.y })));
    model.bonds.push(...drawn.bonds);
  });
  return { ...d, model, nextId: 10000 };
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
  const now = () => doc.getState();
  const cycle = () => now().cycles![0].id;
  /** The arrow at an angle round the cycle, in degrees, and its map. */
  const at = (angle: number) => stepMapAt(st(), cycle(), rad(angle))!;
  const map = (angle: number) => {
    const { step, replacing } = at(angle);
    return maps.makeStructureMaps([{ ...step, cycle: cycle() }], () => Promise.reject(new Error("no molecule is put on the page")), replacing);
  };
  return { doc, st, now, at, map, errors };
}
type Editing = ReturnType<typeof editing>;
/** The arrows of a cycle of n, in the order it goes, by the angle at the middle of each. */
const arrowsOf = (n: number) => Array.from({ length: n }, (_, k) => 90 - (360 / n) * (k + 0.5));
/** Which structures each map is between, the first 0: before and after. */
const between = (e: Editing) => (e.now().structureMaps ?? []).map((m) => [m.map.reactant, m.map.product].map((side) => Math.floor((side.drawnFrom[0]! - 1) / 100)));
const numbered = (e: Editing) => e.now().model.atoms.filter((a) => a.map).length;

const CYCLES: { of: string; structures: Model[]; standing: ("ready" | "incomplete")[] }[] = [
  {
    // (oxidative addition, the halide exchanged, the second group put on, and the coupled product let go)
    of: "a palladium(0)/palladium(II) coupling, its ligands written LnPd",
    structures: [complex("LnPd"), complex("LnPd", "Ph", "Br"), complex("LnPd", "Ph", "OH"), complex("LnPd", "Ph", "Me")],
    standing: ["ready", "ready", "ready", "ready"],
  },
  {
    of: "the same with a phosphine's label",
    structures: [complex("Pd", "PMe3"), complex("Pd", "PMe3", "Me", "Br"), complex("Pd", "PMe3", "Me", "OH"), complex("Pd", "PMe3", "Me", "Me")],
    standing: ["incomplete", "incomplete", "incomplete", "incomplete"],
  },
  { of: "a rhodium complex with a Cp label", structures: [complex("Rh", "Cp", "Cl", "Cl"), complex("Rh", "Cp", "Cl", "C"), complex("Rh", "Cp", "C", "C")], standing: ["incomplete", "incomplete", "incomplete"] },
  { of: "a rhodium complex with a cod label", structures: [complex("Rh", "cod", "Cl"), complex("Rh", "cod", "C"), complex("Rh", "cod", "O")], standing: ["incomplete", "incomplete", "incomplete"] },
  { of: "a ruthenium complex with benzene bound through its middle", structures: [arene("Cl", "Cl"), arene("Cl", "Br"), arene("Br", "Br")], standing: ["incomplete", "incomplete", "incomplete"] },
];

describe("a cycle's arrow knows its map again", () => {
  it.each(CYCLES)("$of", async ({ structures, standing }) => {
    const e = editing(round(structures));
    const n = structures.length;
    const arrows = arrowsOf(n);
    const steps = arrows.map((_, k) => [k, (k + 1) % n]);
    expect(arrows.map((a) => e.at(a).standing)).toEqual(arrows.map(() => "none"));
    const known = (x: Editing) => arrows.map((a) => [x.at(a).standing, x.at(a).map?.id]);
    // (each arrow mapped, one after another: those before it known still, each its own map, none taken away)
    for (let k = 0; k < n; k++) {
      await e.map(arrows[k]);
      expect(e.errors).toEqual([]);
      expect(known(e)).toEqual(arrows.map((_, i) => (i <= k ? [standing[i], i + 1] : ["none", undefined])));
      expect(between(e)).toEqual(steps.slice(0, k + 1));
    }
    // (made again: in its own place, the others left)
    await e.map(arrows[1]);
    expect([between(e).length, e.at(arrows[1]).map!.id, e.at(arrows[0]).map!.id]).toEqual([n, n + 1, 1]);
    e.doc.undo();
    expect(known(e)).toEqual(standing.map((s, i) => [s, i + 1]));
    const shown = numbered(e);
    // (the metal, each structure's first atom, numbered 1 all the way round)
    expect(structures.map((_, i) => e.now().model.atoms.find((a) => a.id === 100 * i + 1)!.map)).toEqual(structures.map(() => 1));
    // an edit elsewhere on the page
    e.doc.edit("a molecule beside it", (d) => ({ ...d, model: { atoms: [...d.model.atoms, { id: 9001, el: "O", x: 60 * L, y: 0, r: 0.9 }, { id: 9002, el: "C", x: 61 * L, y: 0, r: 0.9 }], bonds: [...d.model.bonds, { id: 9003, a: 9001, b: 9002, order: 1 }] } }));
    expect(known(e)).toEqual(standing.map((s, i) => [s, i + 1]));
    // saved and opened
    const o = editing(emptyWorkspaceDocument());
    o.st().openWorkspace(readWorkspace(workspaceText(e.st()))!);
    expect(known(o)).toEqual(standing.map((s, i) => [s, i + 1]));
    expect(numbered(o)).toBe(shown);
    // undone: the edit, then the maps, the last first
    e.doc.undo();
    for (let k = n - 1; k >= 0; k--) {
      e.doc.undo();
      expect(known(e)).toEqual(arrows.map((_, i) => (i < k ? [standing[i], i + 1] : ["none", undefined])));
    }
    expect(numbered(e)).toBe(0);
  });

  it("says where a metal alone is mapped of what is drawn on it, its ligands not stated - LnPd, or one with an L - and of no other", async () => {
    const said = async (...structures: (Model | string)[]) => {
      const e = editing(round(structures));
      const arrows = arrowsOf(structures.length);
      for (const a of arrows) await e.map(a);
      expect(e.errors).toEqual([]);
      return arrows.map((a) => metalAloneSaid(e.at(a).map!.map, e.now().model));
    };
    const ln = "Only LnPd is mapped, not what is bonded to it";
    expect(await said(complex("LnPd"), complex("LnPd", "Ph", "Br"), complex("LnPd", "Ph", "OH"))).toEqual([ln, ln, ln]);
    expect(await said(complex("Pd", "L", "Ph"), complex("Pd", "L", "Me"), complex("Pd", "PMe3", "Me"))).toEqual(Array(3).fill("Only Pd is mapped, not what is bonded to it"));
    // (LnPd by itself has nothing on it that is left out; one not paired is named among those not mapped, and not here)
    expect(await said(complex("LnPd"), complex("LnPd"), complex("LnPd"))).toEqual([null, null, null]);
    expect(await said("CC(=O)CC", "CC(O)=CC", "C=C(O)CC")).toEqual([null, null, null]);
    // (two metals in one reaction, the second paired with nothing in the map chosen)
    const two: Model = { atoms: [...complex("LnPd", "Ph").atoms, ...complex("LnZn", "Me").atoms.map((x) => ({ ...x, id: x.id + 100, x: x.x + 20 * L }))], bonds: [...complex("LnPd", "Ph").bonds, ...complex("LnZn", "Me").bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 }))] };
    const side = { atoms: ["LnPd", "LnZn"].map((el) => ({ el, x: 0, y: 0, z: 0 })), bonds: [], drawnFrom: [1, 101] };
    const map = { drawnAs: "", reactant: side, product: side, maps: [[0, 1], [0, -1]], complete: true, chosen: 0, shown: true } as unknown as Parameters<typeof metalAloneSaid>[0];
    expect(metalAloneSaid(map, two)).toBe("Only LnPd and LnZn are mapped, not what is bonded to them");
    expect(metalAloneSaid({ ...map, complete: false, chosen: 1 }, two)).toBe(ln);
  });

  it("with a plain hydrogen drawn since on a stereocentre, the same structure still; with one that says the other hand, or a carbon there, changed", async () => {
    const e = editing(round(["C[C@H](O)CC=C", "C[C@H](O)C=CC", "CC(=O)CCC"]));
    const [first] = arrowsOf(3);
    await e.map(first);
    // (C2's OH is hashed and straight down, its methyl up to the right, its chain up to the left. A plain bond between the OH and the methyl
    //  leaves the hand as it is; one straight up, across from the OH, makes it the other - worked out by hand: see docs/LAYOUT-2D.md)
    const beside = { x: L * Math.cos(-Math.PI / 6), y: L * Math.sin(-Math.PI / 6) };
    const put = (el: string, by = beside) => (d: WorkspaceDocument) => {
      const c = d.model.atoms.find((a) => a.id === 2)!;
      return { ...d, model: { atoms: [...d.model.atoms, { id: 90, el, r: 0.9, x: c.x + by.x, y: c.y + by.y }], bonds: [...d.model.bonds, { id: 91, a: 2, b: 90, order: 1 as const }] } };
    };
    e.doc.edit("an H drawn", put("H"));
    expect([e.at(first).standing, e.at(first).map?.id, e.at(first).replacing]).toEqual(["ready", 1, [1]]);
    e.doc.undo();
    e.doc.edit("an H drawn across from the OH", put("H", { x: 0, y: L }));
    expect([e.at(first).standing, e.at(first).replacing]).toEqual(["changed", [1]]);
    e.doc.undo();
    e.doc.edit("a C drawn", put("C"));
    expect([e.at(first).standing, e.at(first).replacing]).toEqual(["changed", [1]]);
  });
});

describe("a mapped cycle copied whole", () => {
  it("has its maps on the copy, between the copy's structures, the first's left as they are", async () => {
    const e = editing(round([complex("LnPd"), complex("Rh", "Cp", "Cl", "Cl"), complex("Rh", "Cp", "Cl", "Br")]));
    for (const a of arrowsOf(3)) await e.map(a);
    const first = arrowsOf(3).map((a) => e.at(a).map!.id);
    e.st().selectAll();
    e.st().pasteModel(centredAt(readRecord(recordText(partTaken(e.st())!.part))!, { x: 80 * L, y: 0 }), "paste");
    const [, copy] = e.now().cycles!;
    const there = arrowsOf(3).map((a) => stepMapAt(e.st(), copy.id, rad(a))!);
    expect(there.map((x) => x.map?.id)).toEqual([4, 5, 6]);
    expect(there.map((x) => x.standing)).toEqual(arrowsOf(3).map((a) => e.at(a).standing));
    expect(arrowsOf(3).map((a) => e.at(a).map!.id)).toEqual(first);
    // (between structures, of no cycle: they stay when the copy's is deleted, as one made between two selected does)
    expect(there.map((x) => x.map!.cycle)).toEqual([undefined, undefined, undefined]);
  });
});

describe("a map is of exactly the structures its arrow is between", () => {
  /** Ethene and water side by side at the top, ethanol on the right, ethanal on the left. */
  const page = () => {
    const d = round(["C=C", "CCO", "CC=O"], 6 * L);
    const water = { id: 301, el: "O", r: 0.9, x: 6 * L * Math.cos(rad(72)), y: 6 * L * Math.sin(rad(72)) };
    return { ...d, model: { ...d.model, atoms: [...d.model.atoms, water] } };
  };
  const beside = (e: Editing, on: boolean) => e.doc.edit("the water moved", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 301 ? { ...a, y: a.y + (on ? -30 : 30) * L } : a)) } }));

  it("one of two starting materials taken off the circle, or put on it, since: changed, and mapped anew in its place", async () => {
    const e = editing(page());
    expect(e.at(10).step.before.map((p) => p[0]).sort()).toEqual([1, 301]);
    await e.map(10);
    expect([e.at(10).standing, e.at(10).map!.id]).toEqual(["ready", 1]);
    beside(e, false);
    expect([e.at(10).standing, e.at(10).map, e.at(10).replacing]).toEqual(["changed", undefined, [1]]);
    await e.map(10);
    expect([e.at(10).standing, e.at(10).map!.id, e.now().structureMaps!.length]).toEqual(["incomplete", 2, 1]);
    beside(e, true);
    expect([e.at(10).standing, e.at(10).map, e.at(10).replacing]).toEqual(["changed", undefined, [2]]);
  });
});

describe("mapping an arrow leaves the map of the one beside it", () => {
  const ISOMERS = ["C=CCO", "CC=CO", "CCC=O", "CC(C)=O"];
  const [first, second, third] = arrowsOf(4);
  /** The structure `i` moved out from the middle, or back. */
  const moved = (e: Editing, i: number, by: number) =>
    e.doc.edit("moved", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (Math.floor((a.id - 1) / 100) === i ? { ...a, x: a.x * by, y: a.y * by } : a)) } }));

  it("where the structure after that one is off the circle for a while", async () => {
    const e = editing(round(ISOMERS));
    await e.map(second);
    moved(e, 2, 1.6);
    expect([e.at(first).standing, e.at(first).replacing]).toEqual(["none", []]);
    await e.map(first);
    expect(between(e)).toEqual([[1, 2], [0, 1]]);
    moved(e, 2, 1 / 1.6);
    expect([first, second].map((a) => [e.at(a).standing, e.at(a).map?.id])).toEqual([["ready", 2], ["ready", 1]]);
  });

  it("where words are put on that one", async () => {
    const e = editing(round(ISOMERS));
    await e.map(second);
    e.doc.edit("words", (d) => ops.addCaption(d, { x: 9 * L * Math.cos(rad(second)), y: 9 * L * Math.sin(rad(second)), text: "HX" }));
    expect(stepMapAt(e.st(), 1, rad(second))).toBeNull();
    await e.map(first);
    expect(between(e)).toEqual([[1, 2], [0, 1]]);
  });

  it("and takes those of the step it was: from the same structure, or to the same one", async () => {
    const e = editing(round(ISOMERS));
    await e.map(first);
    await e.map(second);
    await e.map(third);
    // (the second structure off the circle: from the first straight to the third)
    moved(e, 1, 1.6);
    expect([...e.at(first).replacing].sort()).toEqual([1, 2]);
    await e.map(first);
    expect(between(e)).toEqual([[2, 3], [0, 2]]);
    e.doc.undo();
    expect(between(e)).toEqual([[0, 1], [1, 2], [2, 3]]);
  });
});
