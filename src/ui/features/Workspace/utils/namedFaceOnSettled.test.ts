// A page version 0.1.37 wrote (lib/fileForms/testdata/namedFaceOnOfForm5.json, by its own code), each structure in a set with a value: the
// dppf and the allylpalladium chloride dimer it put down by name and the two Cp* it drew out on an iron, each with an unpaired electron
// marked on a ring's or an allyl's carbon; the same iron with its Cp* as labels; and dppf, the dimer, Krische's catalyst and Cp* as labels
// alone. This Meno marks none by a name but Cp* alone, and takes those marks off as the file opens, each complex then the compound the same
// name gives now; what was measured of each is still its own. A mark that is not of just that pattern is a person's, and stays.
import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import saved from "../../../../lib/fileForms/testdata/namedFaceOnOfForm5.json?raw";
import onMainGroup from "../../../../lib/fileForms/testdata/ringNamedOfForm5.json?raw";
import onNonMetals from "../../../../lib/fileForms/testdata/ringOnNonMetalOfForm5.json?raw";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { DrawnRecord, WorkflowStep } from "../store/types";
import { byOf } from "../workflow/doers";
import { drawnHash, setMembers } from "../workflow/entries";
import { inputKey, stateOf } from "../workflow/flow";
import { readRecord } from "./copyPaste";
import { namedDrawn } from "./quickAddSmiles";
import { readWorkspace, workspaceText } from "./workspace";

type Json = { version: number; atoms: { id: number; el: string; radical?: string; charge?: number }[]; bonds: { a: number; b: number; order: number; endpoints?: number[] }[]; steps?: WorkflowStep[]; sets: { members: { structure: number[]; record: DrawnRecord }[] }[] };
const file: { page: Json } = JSON.parse(saved);
const opened = (page: Json) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(JSON.stringify(page))!, true);
  const now = doc.getState();
  return { now, page: JSON.parse(workspaceText(store.getState())) as Json, values: setMembers(now, now.sets![0]).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value) };
};
const ALL = [1, 2, 3, 4, 5, 6, 7, 8];

it("complexes by name on a page of version 0.1.37 keep their values, drawn out or as labels, and once saved again", () => {
  expect(file.page.version).toBe(5);
  const first = opened(file.page);
  expect(first.values).toEqual(ALL);
  // (no label is called read otherwise: it names what it named)
  expect(first.now.model.atoms.filter((a) => a.unsure)).toEqual([]);
  const members = first.page.sets[0].members;
  expect(members.map((m) => m.record.of)).toEqual(members.map((m) => drawnHash(first.now.model, m.structure)));
  expect(opened(first.page).values).toEqual(ALL);
}, measured(1900));

it("but a label changed since is another compound", () => {
  const label = file.page.sets[0].members[4].structure[0];
  expect(opened({ ...file.page, atoms: file.page.atoms.map((a) => (a.id === label ? { ...a, el: "dppe" } : a)) }).values).toEqual(ALL.map((v) => (v === 5 ? undefined : v)));
});

describe("the unpaired electron marked on a carbon its metal has it of", () => {
  const marks = (page: Json) => page.atoms.flatMap((a) => (a.radical ? [a.id] : []));
  /** The page with its atoms changed. */
  const with_ = (change: (a: Json["atoms"][number]) => object): Json => ({ ...file.page, atoms: file.page.atoms.map((a) => ({ ...a, ...change(a) })) });
  /** The marked carbons of the iron with two Cp* drawn out on it. */
  const RINGS = [108, 118];

  it("is taken off as the file opens, the complex then what its name gives now; and nothing of it is saved", () => {
    expect(marks(file.page)).toHaveLength(6);
    const { now, page } = opened(file.page);
    expect(marks(page)).toEqual([]);
    const [dppf, dimer, rings, labels] = page.sets[0].members.map((m) => drawnHash(now.model, m.structure));
    const named = (name: string) => ((m) => drawnHash(m, m.atoms.map((a) => a.id)))(namedDrawn(name));
    expect([dppf, dimer, rings]).toEqual([named("dppf"), named("[Pd(allyl)Cl]2"), labels]);
    expect(JSON.stringify(page)).not.toMatch(/electron/i);
  });

  it("and in a copy of that Meno's", () => {
    const { atoms, bonds } = file.page;
    const clip = readRecord(JSON.stringify({ format: "meno-structure", version: 3, atoms, bonds }))!;
    expect(clip.atoms.filter((a) => a.radical || "electronOfMetal" in a)).toEqual([]);
  });

  it("stays, all of a metal's, where one of its odd carbons has none, or it is another mark", () => {
    const one = opened(with_((a) => (a.id === RINGS[0] ? { radical: undefined } : {})));
    expect(marks(one.page)).toEqual([RINGS[1]]);
    const other = opened(with_((a) => (a.id === RINGS[0] ? { radical: "triplet" } : {})));
    expect(marks(other.page)).toEqual(RINGS);
  });

  it("stays on a ring two metals hold, where all that one of them holds has none, and comes off the other ring", () => {
    const { atoms, bonds } = file.page;
    const methyl = bonds.flatMap((b) => (b.a === 109 ? [b.b] : b.b === 109 ? [b.a] : [])).find((id) => ![108, 111, 113, 115].includes(id));
    const [ring] = bonds.filter((b) => b.endpoints?.includes(RINGS[0]));
    const iron = { ...atoms.find((a) => a.id === 104)!, id: 180, x: 9 } as Json["atoms"][number];
    const page = { ...file.page, nextId: 190, atoms: [...atoms, iron], bonds: [...bonds, { ...ring, id: 181, a: 180 }, { ...ring, id: 182, a: 180, endpoints: [methyl!] }] };
    expect(marks(opened(page).page)).toEqual([RINGS[0]]);
  });

  it("stays on a carbon with a charge, with a double bond of its own, on another element, or of a ring no metal holds", () => {
    expect(marks(opened(with_((a) => (a.id === RINGS[0] ? { charge: 1 } : {}))).page)).toEqual([RINGS[0]]);
    expect(marks(opened(with_((a) => (a.id === RINGS[0] ? { el: "N" } : {}))).page)).toEqual([RINGS[0]]);
    const at = (b: Json["bonds"][number]) => b.a === RINGS[0] || b.b === RINGS[0];
    const first = file.page.bonds.findIndex((b) => at(b) && !b.endpoints);
    expect(marks(opened({ ...file.page, bonds: file.page.bonds.map((b, k) => (k === first ? { ...b, order: 2 } : b)) }).page)).toEqual([RINGS[0]]);
    expect(marks(opened(with_((a) => (a.id === 104 ? { el: "C" } : {}))).page)).toEqual(RINGS);
  }, measured(1_200));

  it("and a file this Meno wrote keeps every mark", () => {
    expect(marks(opened({ ...file.page, version: 8 }).page)).toHaveLength(6);
  });

  it("a step that ran on such complexes is done still", () => {
    const ran = { at: 1000, ok: true, said: "", kind: "duplicates", input: "" };
    const page = (input: string, from: Json = file.page) =>
      ({ ...from, steps: [{ id: 171, kind: "duplicates", x: 160, y: 0, ran: { ...ran, input } }], wires: [{ id: 172, from: { set: 158 }, to: { step: 171, port: "in" } }] }) as unknown as Json;
    // (what that Meno's key was: of the page with its marks, no ring's faces said, and each record of its structure - as one that does not say of which is)
    const sets = file.page.sets.map((s) => ({ ...s, members: s.members.map((m) => ({ ...m, record: { ...m.record, of: undefined } })) }));
    const then = opened(page("", { ...file.page, version: 8, sets })).now;
    const { now } = opened(page(inputKey(then, then.steps![0], byOf(then.steps![0]), false)));
    expect(stateOf(now, now.steps![0], byOf(now.steps![0]))).toBe("done");
    const other = opened(page("another")).now;
    expect(stateOf(other, other.steps![0], byOf(other.steps![0]))).toBe("changed");
  });
});

it("CpLi, Cp2Mg, CpMgBr, Cp*Li and CpSnMe3 typed on a page of version 0.1.37 (ringNamedOfForm5.json, by its own code) keep what was measured and run of them: Cp was bound there by one carbon on Li and Mg", () => {
  const page = JSON.parse(onMainGroup) as Json;
  expect(page.version).toBe(5);
  const first = opened(page);
  expect(first.values).toEqual([1, 2, 3, 4, 5]);
  const state = (now: typeof first.now) => stateOf(now, now.steps![0], byOf(now.steps![0]));
  expect(state(first.now)).toBe("done");
  // (saved again and opened, they stay)
  const again = opened(first.page);
  expect(again.values).toEqual([1, 2, 3, 4, 5]);
  expect(state(again.now)).toBe("done");
  // (another metal since is another compound, and the run is of what is no longer there)
  const sodium = opened({ ...page, atoms: page.atoms.map((a) => (a.el === "Li" ? { ...a, el: "Na" } : a)) });
  expect(sodium.values).toEqual([undefined, 2, 3, undefined, 5]);
  expect(state(sodium.now)).not.toBe("done");
});

it("Cp*SiMe3, Cp*H and C5Me5BCl2 typed on a page of version 0.1.37 (ringOnNonMetalOfForm5.json, by its own code), read there as two pieces, are marked as read otherwise, and what was worked out of the pieces is not said of the compound; Cp*Li is as it was", () => {
  const page = JSON.parse(onNonMetals) as Json;
  expect(page.version).toBe(5);
  const { now, page: saved, values } = opened(page);
  expect(values).toEqual([undefined, undefined, undefined, 4]);
  const marked = (m: typeof now.model) => m.atoms.flatMap((a) => (a.unsure ? [`${a.id} ${a.el} ${JSON.stringify(a.unsure).includes("read")}`] : []));
  expect(marked(now.model)).toEqual(["2 Cp* true", "7 Cp* true", "9 C5Me5 true"]);
  expect(marked(opened(saved).now.model)).toEqual(marked(now.model));
});
