/**
 * Files saved in the form before Meno read which groups are across from each other at a main-group atom of six bonds, and at a
 * square-planar metal with a hydrogen drawn on it unless its bonds lay as an X (docs/FILE-IO.md, *Files saved by earlier builds*). The
 * workspace opened here was saved by such a Meno (form 5): nine structures in a set, each with its number, and Remove duplicates run on it.
 * That Meno took cis- and trans-SF4Cl2 for one compound. A second was saved by one that still told a chelate's two like ends apart by
 * which was drawn with the double bond, and read a label as the isomer it happened to be laid out as (form 6): thirteen structures.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("../calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { ELEMENTS } from "../chem/elements";
import { bindsRingNamed, drawnRoundMetal } from "../chem/perception/elements";
import { arrangementsUntold } from "./arrangementsUntold";
import { currentForm, inCurrentForm, RECORD, WORKSPACE, type SavedData } from "./index";
import { createWorkspaceDocument, type WorkspaceDocument } from "../../ui/features/Workspace/document";
import { connectStoreToDocument, createEditorStore } from "../../ui/features/Workspace/store";
import type { Model } from "../../ui/features/Workspace/store/types";
import { arrangementsSettled } from "../../ui/features/Workspace/utils/arrangementsSettled";
import { readDrawn, readRecord } from "../../ui/features/Workspace/utils/copyPaste";
import { readMarks } from "../../ui/features/Workspace/utils/figures";
import { leftOut, noting } from "../../ui/features/Workspace/utils/readNotes";
import { readWorkspace, workspaceText } from "../../ui/features/Workspace/utils/workspace";
import { setMembers } from "../../ui/features/Workspace/workflow/entries";
import { stateOf, stepOf } from "../../ui/features/Workspace/workflow/flow";
import { runStep, type RunWith } from "../../ui/features/Workspace/workflow/run";
import "../../testing/runsThere";

type Json = Record<string, any>;
const FILE = readFileSync(new URL("./testdata/duplicatesOfForm5.json", import.meta.url), "utf8");
const saved = (): Json => JSON.parse(FILE);
/** The sets of the file, and its step. */
const GIVEN = 1, STEP = 2, OUT = 3, REST = 4;

const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 2000 };

/** A workspace's text opened on a page, as a .meno is. */
function opened(text: string): { doc: WorkspaceDocument; saved: string } {
  const d = createWorkspaceDocument();
  const store = createEditorStore(d);
  connectStoreToDocument(store, d);
  store.getState().openWorkspace(readWorkspace(text)!, true);
  return { doc: d.getState(), saved: workspaceText(store.getState()) };
}

/** What a set holds, by the number each structure was given: whether its arrangement is marked "not given", what the step said of it, and what is said against its values. */
function held(doc: WorkspaceDocument, id: number) {
  const { structures, records } = setMembers(doc, doc.sets!.find((s) => s.id === id)!);
  return structures.map((ids, i) => {
    const of = new Set(ids);
    const model: Model = { atoms: doc.model.atoms.filter((a) => of.has(a.id)), bonds: doc.model.bonds.filter((b) => of.has(b.a)) };
    const r = records[i] as Json | undefined;
    return [r?.properties?.number?.value, readMarks(model).atoms.size > 0 ? "not given" : "", r?.status?.aside ?? "", r?.stale ?? ""];
  });
}

describe("a workspace with a finished Remove duplicates step, saved before a six-bond centre's arrangement was read", () => {
  it("opens with the step done and its result as it was: each structure's values, and which one it was set aside as", () => {
    const { doc } = opened(FILE);
    expect(stateOf(doc, stepOf(doc, STEP)!, "meno")).toBe("done");
    expect(stepOf(doc, STEP)!.ran!.said).toBe("5 of 9 entries kept · rest 4");
    // (1, the platinum hydride typed with no arrangement, and 6 and 7, SnCl4Br2 drawn by Meno unmarked: said now to be not given)
    expect(held(doc, OUT)).toEqual([[1, "not given", "", ""], [2, "", "", ""], [5, "", "", ""], [6, "not given", "", ""], [9, "", "", ""]]);
    expect(held(doc, REST)).toEqual([[3, "", "Same as 2", ""], [4, "", "Same as 2", ""], [7, "not given", "Same as 6", ""], [8, "not given", "Same as 2", ""]]);
    expect(held(doc, GIVEN).map((m) => m[1])).toEqual(["not given", "", "", "", "", "not given", "not given", "not given", ""]);
  });

  it("run again, keeps cis- and trans-SF4Cl2 and the one with none given, and sets aside only the second of the same", () => {
    const doc = runStep(opened(FILE).doc, STEP, W);
    expect(stepOf(doc, STEP)!.ran!.said).toBe("7 of 9 entries kept · rest 2");
    expect(held(doc, OUT).map((m) => m[0])).toEqual([1, 2, 3, 5, 6, 8, 9]);
    expect(held(doc, REST).map((m) => [m[0], m[2]])).toEqual([[4, "Same as 2"], [7, "Same as 6"]]);
  });

  it("is saved in the form written now with nothing left unsaid, and opens as it was", () => {
    const first = opened(FILE);
    expect(JSON.parse(first.saved).version).toBe(currentForm(WORKSPACE));
    expect(first.saved).not.toMatch(/Untold/);
    const again = opened(first.saved);
    for (const id of [GIVEN, OUT, REST]) expect(held(again.doc, id)).toEqual(held(first.doc, id));
    expect(stateOf(again.doc, stepOf(again.doc, STEP)!, "meno")).toBe("done");
  });

  it("keeps a structure edited since as edited: its values are another structure's", () => {
    const data = saved();
    const edited = data.sets.find((s: Json) => s.id === REST).members[0].structure as number[];
    data.atoms = data.atoms.map((a: Json) => (a.id === edited.find((id) => data.atoms.find((b: Json) => b.id === id).el === "Cl") ? { ...a, el: "Br" } : a));
    const { doc } = opened(JSON.stringify(data));
    expect(held(doc, REST)[0]).toEqual([undefined, "", "", "its properties were for the structure before the edit"]);
    expect(held(doc, REST)[1]).toEqual([4, "", "Same as 2", ""]);
  });

  it("does the same of structures held off the page, in a set and in an earlier run", () => {
    const data = saved();
    const rest = data.sets.find((s: Json) => s.id === REST);
    const off = rest.members.map((m: Json) => {
      const ids = new Set(m.structure);
      return { atoms: data.atoms.filter((a: Json) => ids.has(a.id)), bonds: data.bonds.filter((b: Json) => ids.has(b.a)), record: m.record };
    });
    const flow = { sets: [{ ...rest, members: [], drawnCollection: off }], steps: [{ ...data.steps[0], runs: [{ results: { drawn: { made: off.slice(0, 2), rest: off.slice(2) } } }] }] };
    const here = settled({ format: WORKSPACE, version: 5, ...flow }) as Json;
    const copied = (settled({ format: RECORD, version: 4, atoms: [], bonds: [], flow }, RECORD) as Json).flow;
    const onPage = held(opened(FILE).doc, REST).map((m) => m[1]);
    const marks = (ms: Json[]) => ms.map((m) => (readMarks(readDrawn(m)!).atoms.size ? "not given" : ""));
    const page = settled(saved()) as Json;
    const keys = page.sets.find((s: Json) => s.id === REST).members.map((m: Json) => m.record.of);
    for (const w of [here, copied]) {
      const run = w.steps[0].runs[0].results.drawn;
      for (const list of [w.sets[0].drawnCollection, [...run.made, ...run.rest]]) {
        expect(marks(list)).toEqual(onPage);
        expect(list.map((m: Json) => m.record.of)).toEqual(keys);
        expect(JSON.stringify(list)).not.toMatch(/Untold/);
      }
    }
  });
});

describe("a workspace with a finished Remove duplicates step, saved before a chelate's like ends were alike and a label said no arrangement", () => {
  const FORM6 = readFileSync(new URL("./testdata/duplicatesOfForm6.json", import.meta.url), "utf8");
  // (1 and 2, Al(acac)3 drawn two ways; 3 and 4, Co(acac)3 the same; 5 and 6, SF4Cl on a carbon; 7 and 8, the label PtCl2(NH3)2, and 9,
  //  cisplatin drawn; 10 and 11, one side chain with its wedge under a label, the structure turned by half a circle; 12, PhSF4Cl typed with
  //  no arrangement given, and 13, the same with its SF4Cl folded under a label)
  const said = (doc: WorkspaceDocument, id: number) =>
    held(doc, id)
      .map(([n, mark, aside, stale]) => [n, [mark, aside, stale].filter(Boolean).join(", ")] as [number, string])
      .sort((a, b) => a[0] - b[0]);

  it("opens with its result as it was, each structure with its number and which one it was set aside as", () => {
    const { doc, saved: text } = opened(FORM6);
    expect(JSON.parse(FORM6).version).toBe(6);
    expect(stateOf(doc, stepOf(doc, STEP)!, "meno")).toBe("done");
    expect(said(doc, OUT)).toEqual([[1, ""], [3, ""], [4, ""], [5, ""], [9, ""], [10, ""], [11, ""], [12, "not given"]]);
    expect(said(doc, REST)).toEqual([[2, "Same as 1"], [6, "Same as 5"], [7, "Same as 9"], [8, "Same as 9"], [13, "Same as 12"]]);
    const again = opened(text);
    for (const id of [GIVEN, OUT, REST]) expect(held(again.doc, id)).toEqual(held(doc, id));
    expect(text).not.toMatch(/Untold/);
  });

  it("run again, joins the cobalt's two drawings and the side chain turned, and takes the label for neither isomer", () => {
    const doc = runStep(opened(FORM6).doc, STEP, W);
    expect(stepOf(doc, STEP)!.ran!.said).toBe("7 of 13 entries kept · rest 6");
    expect(said(doc, REST)).toEqual([[2, "Same as 1"], [4, "Same as 3"], [6, "Same as 5"], [8, "Same as 7"], [11, "Same as 10"], [13, "Same as 12"]]);
  });
});

/** Data read in the form written now, and settled. */
function settled(data: Json, kind: typeof WORKSPACE | typeof RECORD = WORKSPACE): SavedData {
  const r = inCurrentForm(data, kind);
  if ("problem" in r) throw new Error(r.problem);
  return arrangementsSettled(r.data, readDrawn);
}

/** A centre and what is bonded to it, each at its place; the ids from 1 on, the centre's first. */
const centre = (el: string, round: [el: string, x: number, y: number, more?: Json][]) => ({
  // (a phosphorus gives its pair to the metal: the bond written with its charges)
  atoms: [{ id: 1, el, x: 0, y: 0, charge: -round.filter(([e]) => e === "P").length }, ...round.map(([e, x, y], i) => ({ id: i + 2, el: e, x, y, ...(e === "P" ? { charge: 1 } : {}) }))],
  bonds: round.map(([, , , more], i) => ({ id: i + 20, a: 1, b: i + 2, order: 1, ...more })),
});
/** `drawn` with an atom more on its atom `id`. */
const withMore = (drawn: Json, id: number, el: string): Json => ({
  atoms: [...drawn.atoms, { id: 90, el, x: 3, y: 0.5 }],
  bonds: [...drawn.bonds, { id: 91, a: id, b: 90, order: 1 }],
});
const CROSS: [number, number][] = [[1.5, 0], [0, 1.5], [-1.5, 0], [0, -1.5]];
const X: [number, number][] = [[1.3, 0.75], [-1.3, 0.75], [-1.3, -0.75], [1.3, -0.75]];
const SPOKES: [number, number][] = [[1.5, 0], [0.75, 1.3], [-0.75, 1.3], [-1.5, 0], [-0.75, -1.3], [0.75, -1.3]];
const at = (els: string[], places: [number, number][]) => els.map((el, i) => [el, ...places[i]] as [string, number, number]);

describe("what an earlier form leaves unsaid of a centre's arrangement", () => {
  const marked = (drawn: Json) => {
    const page = settled({ format: WORKSPACE, version: 6, ...drawn }) as Json;
    return readMarks(readDrawn(page)!).atoms.has(1);
  };
  it.each<[string, Json, boolean]>([
    ["a platinum hydride drawn as an upright cross", centre("Pt", at(["H", "P", "Cl", "P"], CROSS)), true],
    ["the same drawn as the X, read then as now", centre("Pt", at(["H", "P", "Cl", "P"], X)), false],
    ["a platinum with no hydrogen drawn, which that Meno marked", centre("Pt", at(["Cl", "P", "Cl", "P"], CROSS)), false],
    ["a platinum hydride that can be arranged one way only", centre("Pt", at(["H", "P", "P", "P"], CROSS)), false],
    ["a zinc hydride, no square", centre("Zn", at(["H", "Cl", "Cl", "H"], CROSS)), false],
    ["a tin of six bonds", centre("Sn", at(["Br", "Cl", "Cl", "Br", "Cl", "Cl"], SPOKES)), true],
    ["a tin of six bonds of one kind", centre("Sn", at(["Cl", "Cl", "Cl", "Cl", "Cl", "Cl"], SPOKES)), false],
    ["a sulfur of six bonds, which the chemist drew: that Meno marked its own", centre("S", at(["Cl", "F", "F", "Cl", "F", "F"], SPOKES)), false],
    ["a sulfur of five halogens and an ethyl, which it drew from the formula SF4Cl unmarked", withMore(centre("S", at(["C", "F", "F", "Cl", "F", "F"], SPOKES)), 2, "C"), true],
    ["a selenium of the same", withMore(centre("Se", at(["C", "F", "F", "Cl", "F", "F"], SPOKES)), 2, "C"), true],
    ["the same with a methyl, which it marked", centre("S", at(["C", "F", "F", "Cl", "F", "F"], SPOKES)), false],
    ["the same with a CF3, which it marked", withMore(centre("S", at(["C", "F", "F", "Cl", "F", "F"], SPOKES)), 2, "F"), false],
    ["the same with a phosphorus in its place, which it marked", withMore(centre("P", at(["C", "F", "F", "Cl", "F", "F"], SPOKES)), 2, "C"), false],
    ["an ethyl on SF5, one way only", withMore(centre("S", at(["C", "F", "F", "F", "F", "F"], SPOKES)), 2, "C"), false],
  ])("%s", (_, drawn, now) => {
    expect(marked(drawn)).toBe(now);
  });

  it("is all of it in a file of form 1 or 2, and a copy of form 1: no such centre was marked then", () => {
    const sulfur = centre("S", at(["Cl", "F", "F", "Cl", "F", "F"], SPOKES));
    const of = (kind: typeof WORKSPACE | typeof RECORD, version: number) => readMarks(readDrawn(settled({ format: kind, version, ...sulfur }, kind))!).atoms.has(1);
    expect([1, 2, 3, 4, 5, 6].map((v) => of(WORKSPACE, v))).toEqual([true, true, false, false, false, false]);
    expect([1, 2, 3, 4].map((v) => of(RECORD, v))).toEqual([true, false, false, false]);
  });

  it("is said of the atom itself in a group folded under a label, and of none that has one way", () => {
    const group = (els: string[], attach = [0]) => ({
      atoms: [{ el: "S", x: 0, y: 0 }, ...els.map((el, i) => ({ el, x: SPOKES[i][0], y: SPOKES[i][1] }))],
      bonds: els.map((_, i) => ({ a1: 0, a2: i + 1, order: 1 })),
      attach,
    });
    const open = (abbrev: Json) => (settled({ format: WORKSPACE, version: 6, atoms: [{ id: 1, el: "X", x: 0, y: 0, abbrev }], bonds: [] }) as Json).atoms[0].abbrev.atoms.map((a: Json) => a.arrangementOpen);
    expect(open(group(["F", "F", "Cl", "F", "F"]))).toEqual([true, undefined, undefined, undefined, undefined, undefined]);
    expect(open(group(["F", "F", "F", "F"]))).toEqual(Array(5).fill(undefined));
  });

  it("asks of the metals ligands are drawn round, each of them written out for this form", () => {
    const keyed = (el: string) => {
      const m = arrangementsUntold({ sets: [{ members: [{ structure: [1], record: { of: "k" } }] }], ...centre(el, at(["Cl"], CROSS)) } as unknown as SavedData) as Json;
      return m.sets[0].members[0].record.ofUntold === true;
    };
    expect([...drawnRoundMetal].filter((el) => !keyed(el))).toEqual([]);
    expect(["C", "S", "Sn", "Al", "Na", "Mg", "Rf"].filter(keyed)).toEqual([]);
  });

  it("asks for the key of a structure with a cyclopentadienyl typed on a metal it is bound to by its ring now, and by one carbon then", () => {
    const keyed = (el: string, label: string) => {
      const page = { atoms: [{ id: 1, x: 0, y: 0, el }, { id: 2, x: 1.5, y: 0, el: label }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }], sets: [{ members: [{ structure: [1, 2], record: { of: "k" } }] }] };
      return (arrangementsUntold(page as unknown as SavedData) as Json).sets[0].members[0].record.ofUntold === true;
    };
    for (const label of ["Cp", "C5H5"]) expect(ELEMENTS.map((e) => e.symbol).filter((el) => !drawnRoundMetal.has(el) && keyed(el, label)).sort()).toEqual([...bindsRingNamed].sort());
    expect(["Li", "Mg"].filter((el) => keyed(el, "allyl"))).toEqual([]);
  });

  it("is settled in a copy pasted as in a file opened", () => {
    const pasted = (els: string[]) => readRecord(JSON.stringify({ format: RECORD, version: 4, ...centre("Pt", at(els, CROSS)) }))!;
    expect(readMarks(pasted(["H", "P", "Cl", "P"])).atoms.has(1)).toBe(true);
    expect(readMarks(pasted(["Cl", "P", "Cl", "P"])).atoms.has(1)).toBe(false);
  });

  it("keeps what else was said of the atom", () => {
    const drawn = centre("Pt", at(["H", "P", "Cl", "P"], CROSS)) as Json;
    drawn.atoms[0].unsure = { said: ["Read with a doubt."], as: "Pt|0|1,1,1,1" };
    const page = settled({ format: WORKSPACE, version: 6, ...drawn }) as Json;
    expect(page.atoms[0].unsure.said).toEqual(["Read with a doubt.", "Which donors are next to each other is not given."]);
  });

  it("counts what does not read once, as the file is read", () => {
    const { value, left } = noting(() =>
      arrangementsSettled({ ...centre("Pt", at(["H", "P", "Cl", "P"], CROSS)), arrangementsUntold: true } as SavedData, () => {
        leftOut("arrow");
        return null;
      }),
    );
    expect(value.arrangementsUntold).toBeUndefined();
    expect(left).toEqual({});
  });

  it("is nothing where no such centre is held: the data is given back as it is", () => {
    for (const drawn of [centre("Pt", at(["Cl", "P", "Cl", "P"], CROSS)), centre("S", at(["Cl", "F", "F", "Cl", "F", "F"], SPOKES)), centre("C", at(["H", "H", "H", "H"], CROSS)), {}, { atoms: 3, bonds: null, sets: "no", steps: [null], flow: 1 }]) {
      const data = drawn as unknown as SavedData;
      expect(arrangementsUntold(data)).toBe(data);
      expect(arrangementsSettled(data, readDrawn)).toBe(data);
    }
  });
});
