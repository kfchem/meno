import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { CompoundSource, Model, WorkflowSet } from "../store/types";
import { readDrawnRecord, setMembers } from "../workflow/entries";
import { canWire, findSet, inputOf } from "../workflow/flow";
import { addStep, connect } from "../workflow/model";
import { readWorkflow } from "../workflow/saved";
import { noting } from "./readNotes";
import { regionText, type CompoundRow } from "./compoundSet";
import { compoundSetAdded, compoundSetOf, compoundsFilled, compoundsName, holdsCompounds } from "./compoundSetPage";
import { partOf } from "../chem/cleanUp";
import { roomWithNote } from "./figureNotes";
import { atomAs } from "./figures";

const sha = "c".repeat(64);
const other = "d".repeat(64);

/** Ethanol, drawn about naught: C-C-O, a bond 1 apart. */
const ethanol = (): Model => ({
  atoms: [
    { id: 1, el: "C", x: -1, y: 0, r: 0.3 },
    { id: 2, el: "C", x: 0, y: 0.5, r: 0.3 },
    { id: 3, el: "O", x: 1, y: 0, r: 0.3 },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ],
});
/** Methylamine, drawn about naught. */
const methylamine = (): Model => ({
  atoms: [
    { id: 1, el: "C", x: -0.5, y: 0, r: 0.3 },
    { id: 2, el: "N", x: 0.5, y: 0, r: 0.3 },
  ],
  bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
});

const source = (page: number, label: string, extra: Partial<CompoundSource> = {}): CompoundSource => ({ at: regionText(sha, page, [10, 20 + page, 60, 70]), caption: regionText(sha, page, [30, 72, 34, 78]), label, ...extra });
const row = (key: string, model: Model, sources: CompoundSource[]): CompoundRow => ({ key, model, sources });

/** A workspace with an empty set of a PDF's compounds, its top left at (20, 0): and the set's id. */
function made(): { doc: WorkspaceDocument; id: number } {
  const before = emptyWorkspaceDocument();
  const id = before.nextWorkflowId ?? 1;
  return { doc: compoundSetAdded(before, { x: 20, y: 0 }, compoundsName("paper.pdf")), id };
}
const setOf = (doc: WorkspaceDocument, id: number): WorkflowSet => findSet(doc, id)!;
const held = (doc: WorkspaceDocument, id: number) => setMembers(doc, setOf(doc, id));

describe("the set of a PDF's compounds, on the page", () => {
  it("is made empty, a chemist's set named by its PDF; it holds its compounds once rows are put in it", () => {
    const { doc, id } = made();
    const set = setOf(doc, id);
    expect(set.name).toBe("Compounds of paper.pdf");
    expect(set.made).toBeUndefined();
    expect([set.x0, set.y1]).toEqual([20, 0]);
    expect(set.members ?? []).toEqual([]);
    expect(holdsCompounds(set)).toBe(false);
    expect(compoundSetOf(doc, sha)).toBeNull();
    const filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1")])], new Set());
    expect(holdsCompounds(setOf(filled, id))).toBe(true);
    expect(compoundSetOf(filled, sha)).toBe(id);
    expect(compoundSetOf(filled, other)).toBeNull();
  });

  it("puts each row as a structure drawn as it was read, its record holding its sources, inside the set's frame fitted round them", () => {
    const { doc, id } = made();
    const rows = [row("ethanol", ethanol(), [source(0, "1"), source(1, "1")]), row("amine", methylamine(), [source(1, "2")])];
    const filled = compoundsFilled(doc, id, rows, new Set());
    const { structures, records } = held(filled, id);
    expect(structures.map((ids) => ids.map((a) => filled.model.atoms.find((x) => x.id === a)!.el).join(""))).toEqual(["CCO", "CN"]);
    expect(records.map((r) => r?.sources)).toEqual(rows.map((r) => r.sources));
    // (within the frame, each structure)
    const set = setOf(filled, id);
    for (const a of filled.model.atoms) {
      expect(a.x).toBeGreaterThan(set.x0);
      expect(a.x).toBeLessThan(set.x1);
      expect(a.y).toBeGreaterThan(set.y0);
      expect(a.y).toBeLessThan(set.y1);
    }
  });

  it("filled again with the same rows, is as it was; a row's sources grown or marked to check are its member's, its drawing kept", () => {
    const { doc, id } = made();
    const first = [row("ethanol", ethanol(), [source(0, "1")])];
    const filled = compoundsFilled(doc, id, first, new Set());
    expect(compoundsFilled(filled, id, first, new Set(["ethanol"]))).toBe(filled);
    // (the chemist's edit of the drawing: kept, the sources brought up to date)
    const edited = { ...filled, model: { ...filled.model, atoms: filled.model.atoms.map((a) => (a.el === "O" ? { ...a, el: "N" } : a)) } };
    const grown = [row("ethanol", ethanol(), [source(0, "1", { unsure: "1 also numbers a different structure (p. 3)" }), source(2, "1")])];
    const again = compoundsFilled(edited, id, grown, new Set(["ethanol"]));
    const { structures, records } = held(again, id);
    expect(structures).toHaveLength(1);
    expect(again.model.atoms.map((a) => a.el)).toEqual(["C", "C", "N"]);
    expect(records[0]?.sources).toEqual(grown[0].sources);
  });

  it("puts a row the chemist took out never again, and new rows below what it holds", () => {
    const { doc, id } = made();
    const filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1")]), row("amine", methylamine(), [source(0, "2")])], new Set());
    // (the amine taken out of the set)
    const set = setOf(filled, id);
    const out = { ...filled, sets: filled.sets!.map((b) => (b.id === id ? { ...b, members: set.members!.slice(0, 1) } : b)) };
    const third = row("propanol", { ...ethanol(), atoms: [...ethanol().atoms, { id: 4, el: "C", x: 2, y: 0.5, r: 0.3 }], bonds: [...ethanol().bonds, { id: 3, a: 3, b: 4, order: 1 }] }, [source(2, "3")]);
    const next = compoundsFilled(out, id, [row("ethanol", ethanol(), [source(0, "1")]), row("amine", methylamine(), [source(0, "2")]), third], new Set(["ethanol", "amine"]));
    const { structures, records } = held(next, id);
    expect(records.map((r) => r?.sources?.[0].label)).toEqual(["1", "3"]);
    const top = (ids: readonly number[]) => Math.max(...ids.map((a) => next.model.atoms.find((x) => x.id === a)!.y));
    const bottom = (ids: readonly number[]) => Math.min(...ids.map((a) => next.model.atoms.find((x) => x.id === a)!.y));
    expect(top(structures[1])).toBeLessThan(bottom(structures[0]));
  });

  it("puts rows read with parts unsure clear of one another with the notes over them: no note over the row above, or the one beside", () => {
    const { doc, id } = made();
    // (an ethanol read from a figure, its O unsure: the note over it says so)
    const read = (): Model => {
      const m = ethanol();
      const atoms = m.atoms.map((a) => ({ ...a, seen: { sha256: sha, page: 0, x: a.x, y: a.y, bond: 14.4 } }));
      atoms[2] = { ...atoms[2], unsure: { said: ["Drawn as O"], as: atomAs(atoms[2], m.bonds) } };
      return { atoms, bonds: m.bonds };
    };
    const rows = ["1", "2", "3", "4"].map((n, k) => row(`read ${n}`, read(), [source(k, n)]));
    const filled = compoundsFilled(doc, id, rows, new Set());
    const rooms = held(filled, id).structures.map((ids) => roomWithNote(partOf(filled.model, new Set(ids))));
    expect(rooms).toHaveLength(4);
    // (each note wider than its ethanol: the room is the note's)
    expect(rooms.every((r) => r.x1 - r.x0 > 3)).toBe(true);
    for (const [i, a] of rooms.entries()) for (const b of rooms.slice(i + 1)) expect(a.x1 <= b.x0 + 1e-9 || b.x1 <= a.x0 + 1e-9 || a.y1 <= b.y0 + 1e-9 || b.y1 <= a.y0 + 1e-9).toBe(true);
  });

  it("keeps its sources when saved and read back; a source whose region does not read is left out and counted", () => {
    const { doc, id } = made();
    const filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1"), source(4, "1", { named: regionText(sha, 4, [1, 2, 3, 4]) })])], new Set());
    const saved = readWorkflow(JSON.parse(JSON.stringify({ sets: filled.sets, steps: filled.steps, wires: filled.wires })))!;
    expect(saved.sets.find((b) => b.id === id)!.members).toEqual(setOf(filled, id).members);
    const { value, left } = noting(() => readDrawnRecord({ sources: [{ at: "pdf:short/1/0,0,1,1", label: "1" }, { label: "2" }, { at: regionText(sha, 0, [1, 2, 3, 4]), caption: 7, label: "3" }] }));
    expect(left).toEqual({ source: 2 });
    expect(value).toEqual({ sources: [{ at: regionText(sha, 0, [1, 2, 3, 4]), label: "3" }] });
  });

  it("is wired into Conformers as any set of structures is: its rows the step's input, each with its sources", () => {
    const { doc, id } = made();
    let filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1")]), row("amine", methylamine(), [source(1, "2")])], new Set());
    filled = addStep(filled, "conformers", 60, 0);
    const step = filled.steps!.find((s) => s.kind === "conformers")!.id;
    expect(canWire(filled, { set: id }, step)).toBe(true);
    const wired = connect(filled, { set: id }, step);
    const input = inputOf(wired, step)!;
    expect(input.holds).toBe("structures");
    expect(input.structures).toHaveLength(2);
    expect(input.records.map((r) => r?.sources?.[0].label)).toEqual(["1", "2"]);
  });
});
