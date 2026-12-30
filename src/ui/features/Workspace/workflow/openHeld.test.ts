import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { setMembers } from "./entries";
import { resultOf } from "./flow";
import { asideExit } from "./kinds";
import { isHeld } from "./onPage";
import { addStep, connect, openedSet } from "./model";
import { placeResults, type RunResults, type RunWith } from "./run";

const extentOf: RunWith["extentOf"] = () => ({ x0: -2, x1: 2, y0: -2, y1: 2 });
const W: RunWith = { extentOf, byOf: () => "meno", now: 1 };
const water = (dx: number): Omit<Molecule3D, "id" | "at"> =>
  ({ atoms: [{ el: "O", x: dx, y: 0, z: 0 }, { el: "H", x: dx + 0.96, y: 0, z: 0 }, { el: "H", x: dx - 0.24, y: 0.93, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }] }) as never;

/** A Filter (step 1; its sets 2 and 3) that gave two waters, wired on into an Energy step (4): its kept set held off the page. */
function page(): WorkspaceDocument {
  let doc = addStep(emptyWorkspaceDocument(), "filter", 0, 0);
  doc = addStep(doc, "energy", 300, 0, {}, "tightbind");
  doc = placeResults(doc, doc.steps![0], { molecules: [water(0), water(3)], rest: [], holds: "molecules" } as unknown as RunResults, W);
  return connect(doc, { set: 2 }, 4);
}

/** A store on a document whose edits settle as the app's do (held off the page or laid out as wired and opened). */
function stored(doc: WorkspaceDocument) {
  const d = createWorkspaceDocument(undefined, undefined, undefined, () => extentOf);
  d.reset(doc);
  d.edit("settle", (s) => ({ ...s, sets: [...s.sets!] }));
  const store = createEditorStore(d);
  connectStoreToDocument(store, d);
  return { d, st: () => store.getState() };
}
const set2 = (doc: WorkspaceDocument) => doc.sets!.find((b) => b.id === 2)!;

describe("a held set opened and closed (docs/WORKFLOWS.md, *Held results*)", () => {
  it("opens as one edit - laid out on the page - and closes as one, held again; each undone as one", () => {
    const { d, st } = stored(page());
    expect(isHeld(d.getState(), set2(d.getState()))).toBe(true);
    st().openHeld(2, true);
    expect([set2(d.getState()).opened, setMembers(d.getState(), set2(d.getState())).molecules.length]).toEqual([true, 2]);
    st().openHeld(2, false);
    expect([set2(d.getState()).opened, d.getState().molecules3d ?? []]).toEqual([undefined, []]);
    d.undo();
    expect(setMembers(d.getState(), set2(d.getState())).molecules).toHaveLength(2);
    d.undo();
    expect([set2(d.getState()).opened, d.getState().molecules3d ?? []]).toEqual([undefined, []]);
  });

  it("opens only a step's result set: a set the chemist made has nothing to open", () => {
    const doc = page();
    expect(openedSet(doc, 2, true).sets!.find((b) => b.id === 2)!.opened).toBe(true);
    const chemist = { ...doc, sets: [...doc.sets!, { id: 50, x0: 0, y0: 0, x1: 1, y1: 1, members: [] }] };
    expect(openedSet(chemist, 50, true)).toBe(chemist);
    expect(openedSet(doc, 2, false)).toBe(doc);
  });

  it("is shown or held by a click on its exit's port, and its menu is on that port - its frame drawn nowhere while held", () => {
    const { d, st } = stored(page());
    st().exitPortClicked(2);
    expect([set2(d.getState()).opened, setMembers(d.getState(), set2(d.getState())).molecules.length]).toEqual([true, 2]);
    st().exitPortClicked(2);
    expect([set2(d.getState()).opened, isHeld(d.getState(), set2(d.getState()))]).toEqual([undefined, true]);
    // (an exit wired on to none has nothing to show or hold: its port is clicked to no end - set 3, the Filter's rest)
    const was = d.getState();
    st().exitPortClicked(3);
    expect(d.getState()).toBe(was);
    // (the ports are drawn by WebGL, an opened card's own in HTML: read as written - a click on one asks the store, its menu is the set's,
    //  what the port says gone first)
    const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
    expect(readFileSync(join(__dirname, "../components/wireDrawn.ts"), "utf8")).toMatch(/if \(!moved\) \{\s*st\.exitPortClicked\(from\.set\);\s*return;/);
    expect(layer).toMatch(/const onPort: HitHandlers = \{[\s\S]*?"exit" in of\) \{\s*const b = exitSet\(of\.exit\);\s*if \(b\) drawFrom\(asPress\(e\), \{ set: b\.id \}\);/);
    expect(layer).toMatch(/const onPort: HitHandlers = \{[\s\S]*?menu: \(key, _part, e\) => \{[\s\S]*?st\.exitPortHovered\(b\.id, false\);\s*st\.setWorkflowView\(\{ workflowMenu: \{ kind: "set", id: b\.id,/);
    expect(layer).toMatch(/exitsOf\(s\.kind\)\.map\([\s\S]*?onContextMenu=\{\(e\) => \{\s*\/\/[^\n]*\n\s*store\.getState\(\)\.exitPortHovered\(b\.id, false\);\s*menuOf\("set", b\.id\)\(e\);/);
  });

  it("is a rest exit's as any other - Compare bonding's Different, a calculation's Failed, Check structures' Set aside - wired on before its step has run: held once it has, and laid out from its port", () => {
    const three = { molecules: [water(0)], rest: [water(3), water(6)], holds: "molecules" } as unknown as RunResults;
    const ethane = (from: number) => ({ atoms: [{ id: from, el: "C", x: 0, y: 0 }, { id: from + 1, el: "C", x: 1.5, y: 0 }], bonds: [{ id: from + 2, a: from, b: from + 1, order: 1 }] });
    const drawn = { molecules: [], rest: [], holds: "structures", drawn: { made: [ethane(1)], rest: [ethane(10), ethane(20)] } } as unknown as RunResults;
    for (const [kind, name, by, after, results] of [
      ["compare-bonding", "Different", undefined, "energy", three],
      ["optimise", "Failed", "tightbind", "energy", three],
      ["check-structures", "Set aside", undefined, "descriptors", drawn],
    ] as const) {
      const rest = asideExit(kind)!;
      expect(rest.name).toBe(name);
      let doc = addStep(emptyWorkspaceDocument(), kind, 0, 0, {}, by);
      doc = addStep(doc, after, 300, 0, {}, after === "energy" ? "tightbind" : undefined);
      const [step, next] = doc.steps!;
      const id = resultOf(doc, step.id, rest.id)!.id;
      const { d, st } = stored(placeResults(connect(doc, { set: id }, next.id), step, results, W));
      const now = () => {
        const set = d.getState().sets!.find((b) => b.id === id)!;
        const on = setMembers(d.getState(), set);
        return { name, held: isHeld(d.getState(), set), off: (set.collection ?? set.drawnCollection ?? []).length, on: on.molecules.length + on.structures.length };
      };
      expect(now()).toEqual({ name, held: true, off: 2, on: 0 });
      st().exitPortClicked(id);
      expect(now()).toEqual({ name, held: false, off: 0, on: 2 });
    }
  });

  it("is told the pointer is on its exit's port, and off it, by the store (`exitPortHovered`): another's leaving clears nothing", () => {
    const { st } = stored(page());
    st().exitPortHovered(2, true);
    expect(st().hoveredExit).toBe(2);
    st().exitPortHovered(3, false);
    expect(st().hoveredExit).toBe(2);
    st().exitPortHovered(2, false);
    expect(st().hoveredExit).toBeNull();
    // (told by the WebGL ports' hover, an exit's port's only, and by an opened card's own exit ports)
    const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
    expect(layer).toMatch(/hover: \(key, _part, on\) => \{[\s\S]*?const b = of && "exit" in of \? exitSet\(of\.exit\) : undefined;\s*if \(b\) store\.getState\(\)\.exitPortHovered\(b\.id, on\);/);
    expect(layer).toMatch(/onHover=\{\(on\) => store\.getState\(\)\.exitPortHovered\(b\.id, on\)\}/);
  });

  it("is opened as a step's atoms are chosen where what comes into it is held - its structures are where they are chosen - in one edit", () => {
    const { d, st } = stored(page());
    st().chooseAtomsFor(4, "atoms");
    expect([st().choosingAtoms, set2(d.getState()).opened, resultOf(d.getState(), 1)!.id]).toEqual([{ step: 4, option: "atoms" }, true, 2]);
    expect(setMembers(d.getState(), set2(d.getState())).molecules).toHaveLength(2);
    d.undo();
    expect(isHeld(d.getState(), set2(d.getState()))).toBe(true);
    // (done choosing: nothing opened or closed)
    st().chooseAtomsFor(4, null);
    expect(st().choosingAtoms).toBeNull();
    expect(isHeld(d.getState(), set2(d.getState()))).toBe(true);
  });
});
