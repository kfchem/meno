import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument, setFigureChecked, type WorkspaceDocument } from "../document";
import type { CompoundSource, Model, WorkflowSet } from "../store/types";
import { readDrawnRecord, setMembers } from "../workflow/entries";
import { canWire, findSet, inputOf } from "../workflow/flow";
import { addStep, connect } from "../workflow/model";
import { readWorkflow } from "../workflow/saved";
import { noting } from "./readNotes";
import { regionText, type CompoundRow } from "./compoundSet";
import { chosenAsSet, compoundsAnew, compoundSetAdded, compoundSetOf, compoundsFilled, compoundsThere, holdsCompounds } from "./compoundSetPage";
import { partOf } from "../chem/structuresIn";
import { drawnSmiles } from "../chem/drawnSmiles";
import { drawnOut, keyOf } from "../chem/testdata/labelPlaces";
import { drawnBox, layoutOf } from "../../../../utils/importers";
import { labelBox } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { checkGives, PORT_PAGE_PX, SET_TOP } from "../workflow/look";
import { figureNotePlaces, figureNoteShown, figureNotesOf } from "./figureNotes";
import { filledSaid } from "./filledMarks";
import { atomAs } from "./figures";
import { NOTES_MARK_GAP_PX, NOTES_MARK_PX, NOTES_SIGN_PX } from "./molecule3d";
import { pageLength } from "./pageScale";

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
  return { doc: compoundSetAdded(before, { x: 20, y: 0 }, { name: "paper.pdf", sha256: sha }), id };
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
    // (the PDF's from the first, still empty)
    expect(compoundSetOf(doc, sha)).toBe(id);
    const filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1")])]);
    expect(holdsCompounds(setOf(filled, id))).toBe(true);
    expect(compoundSetOf(filled, sha)).toBe(id);
    expect(compoundSetOf(filled, other)).toBeNull();
  });

  it("puts each row as a structure drawn as it was read, its record holding its sources, inside the set's frame fitted round them", () => {
    const { doc, id } = made();
    const rows = [row("ethanol", ethanol(), [source(0, "1"), source(1, "1")]), row("amine", methylamine(), [source(1, "2")])];
    const filled = compoundsFilled(doc, id, rows);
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
    const filled = compoundsFilled(doc, id, first);
    expect(compoundsFilled(filled, id, first)).toBe(filled);
    // (the chemist's edit of the drawing: kept, the sources brought up to date)
    const edited = { ...filled, model: { ...filled.model, atoms: filled.model.atoms.map((a) => (a.el === "O" ? { ...a, el: "N" } : a)) } };
    const grown = [row("ethanol", ethanol(), [source(0, "1", { unsure: "1 also numbers a different structure (p. 3)" }), source(2, "1")])];
    const again = compoundsFilled(edited, id, grown);
    const { structures, records } = held(again, id);
    expect(structures).toHaveLength(1);
    expect(again.model.atoms.map((a) => a.el)).toEqual(["C", "C", "N"]);
    expect(records[0]?.sources).toEqual(grown[0].sources);
  });

  it("puts a row the chemist took out never again, and new rows below what it holds", () => {
    const { doc, id } = made();
    const filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1")]), row("amine", methylamine(), [source(0, "2")])]);
    // (the amine taken out of the set)
    const set = setOf(filled, id);
    const out = { ...filled, sets: filled.sets!.map((b) => (b.id === id ? { ...b, members: set.members!.slice(0, 1) } : b)) };
    const third = row("propanol", { ...ethanol(), atoms: [...ethanol().atoms, { id: 4, el: "C", x: 2, y: 0.5, r: 0.3 }], bonds: [...ethanol().bonds, { id: 3, a: 3, b: 4, order: 1 }] }, [source(2, "3")]);
    const next = compoundsFilled(out, id, [row("ethanol", ethanol(), [source(0, "1")]), row("amine", methylamine(), [source(0, "2")]), third]);
    const { structures, records } = held(next, id);
    expect(records.map((r) => r?.sources?.[0].label)).toEqual(["1", "3"]);
    const top = (ids: readonly number[]) => Math.max(...ids.map((a) => next.model.atoms.find((x) => x.id === a)!.y));
    const bottom = (ids: readonly number[]) => Math.min(...ids.map((a) => next.model.atoms.find((x) => x.id === a)!.y));
    expect(top(structures[1])).toBeLessThan(bottom(structures[0]));
  });

  it("keeps a row taken out out once saved and opened again; one asked for by its number is put again, and an emptied set is filled anew", () => {
    const { doc, id } = made();
    const rows = [row("ethanol", ethanol(), [source(0, "1"), source(3, "1")]), row("amine", methylamine(), [source(0, "2")])];
    const filled = compoundsFilled(doc, id, rows);
    expect(setOf(filled, id).compounds).toEqual({ pdfs: [sha], put: rows.flatMap((r) => r.sources).map((s) => `${s.at}|${s.label}|`) });
    const without = (d: WorkspaceDocument, keep: (label: string) => boolean): WorkspaceDocument => ({ ...d, sets: d.sets!.map((b) => (b.id === id ? { ...b, members: b.members!.filter((m) => "structure" in m && keep(m.record!.sources![0].label!)) } : b)) });
    const out = without(filled, (l) => l === "1");
    // (saved and opened: a workspace's sets as its file holds them)
    const opened: WorkspaceDocument = { ...out, sets: readWorkflow(JSON.parse(JSON.stringify({ sets: out.sets, steps: [], wires: [] })))!.sets };
    expect(setOf(opened, id).compounds).toEqual(setOf(filled, id).compounds);
    expect(compoundSetOf(opened, sha)).toBe(id);
    expect(compoundsFilled(opened, id, rows)).toBe(opened);
    // (the same structure found on one more page since: still out - and found with no number now, too)
    const more = [rows[0], row("amine", methylamine(), [source(0, "2"), source(5, "2")])];
    expect(held(compoundsFilled(opened, id, more), id).structures).toHaveLength(1);
    const { label: _l, caption: _c, ...bare } = source(0, "2");
    expect(held(compoundsFilled(opened, id, [rows[0], row("amine", methylamine(), [bare])]), id).structures).toHaveLength(1);
    // (asked for by its number: put; then all there, and nothing more to do)
    expect(compoundsThere(opened, id, rows)).toBe(false);
    const again = compoundsFilled(opened, id, rows, { again: true });
    expect(held(again, id).records.map((r) => r?.sources?.[0].label)).toEqual(["1", "2"]);
    expect(compoundsThere(again, id, rows)).toBe(true);
    // (one emptied, asked for again: filled anew - and one holding a row, as it was)
    expect(compoundsAnew(opened, id)).toBe(opened);
    const emptied = without(filled, () => false);
    expect(compoundsFilled(emptied, id, rows)).toBe(emptied);
    expect(held(compoundsFilled(compoundsAnew(emptied, id), id, rows), id).structures).toHaveLength(2);
  });

  it("opens a file saved before sets said which PDF they are of as it was: told by its members' sources, and what it holds kept from then on", () => {
    const { doc, id } = made();
    const rows = [row("ethanol", ethanol(), [source(0, "1")]), row("amine", methylamine(), [source(0, "2")])];
    const filled = compoundsFilled(doc, id, rows);
    const old: WorkspaceDocument = { ...filled, sets: filled.sets!.map(({ compounds: _c, ...b }) => b) };
    expect(compoundSetOf(old, sha)).toBe(id);
    expect(compoundSetOf(old, other)).toBeNull();
    // (its members all there: nothing said to have changed, and the field gained as it is filled)
    expect(compoundsThere(old, id, rows)).toBe(true);
    const now = compoundsFilled(old, id, rows);
    expect(setOf(now, id).members).toBe(setOf(old, id).members);
    expect(setOf(now, id).compounds).toEqual(setOf(filled, id).compounds);
    // (a set that says it is of no PDF is not taken for one, whatever it holds)
    const chosen: WorkspaceDocument = { ...old, sets: old.sets!.map((b) => ({ ...b, compounds: { pdfs: [], put: [] } })) };
    expect(compoundSetOf(chosen, sha)).toBeNull();
  });

  it("puts rows read with parts unsure as it puts any; each one's mark at its top right clear of the set's name, of the rows beside and above, and inside the frame's right edge", () => {
    const { doc, id } = made();
    // (an ethanol read from a figure, its O unsure: its note's mark says so)
    const read = (): Model => {
      const m = ethanol();
      const atoms = m.atoms.map((a) => ({ ...a, seen: { sha256: sha, page: 0, x: a.x, y: a.y, bond: 14.4 } }));
      atoms[2] = { ...atoms[2], unsure: { said: ["Drawn as O"], as: atomAs(atoms[2], m.bonds) } };
      return { atoms, bonds: m.bonds };
    };
    // (more than a row's width of them: rows above and below, and rows beside)
    const numbers = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
    const filled = compoundsFilled(doc, id, numbers.map((n, k) => row(`read ${n}`, read(), [source(k, n)])));
    const plain = compoundsFilled(doc, id, numbers.map((n, k) => row(`read ${n}`, ethanol(), [source(k, n)])));
    // (laid out just as rows with no notes are; only the frame's right side stands further out)
    expect(figureNotesOf(filled.model).filter(figureNoteShown)).toHaveLength(numbers.length);
    expect(filled.model.atoms.map((a) => [a.x, a.y])).toEqual(plain.model.atoms.map((a) => [a.x, a.y]));
    expect(setOf(filled, id)).toMatchObject({ x0: setOf(plain, id).x0, y0: setOf(plain, id).y0, y1: setOf(plain, id).y1 });
    expect(setOf(filled, id).x1 - setOf(plain, id).x1).toBeCloseTo(pageLength(9), 9);
    // (each mark beside its ink's top right corner, its labels and all: its gap out, as wide as it is, its top level with the ink's)
    const inks = held(filled, id).structures.map((ids) => drawnBox(partOf(filled.model, new Set(ids))));
    const marks = inks.map((b) => ({ x0: b.maxX + pageLength(NOTES_MARK_GAP_PX), x1: b.maxX + pageLength(NOTES_MARK_GAP_PX + NOTES_MARK_PX), y0: b.maxY - pageLength(NOTES_MARK_PX), y1: b.maxY }));
    const apart = (a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }) => a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
    const set = setOf(filled, id);
    // (more than one row, and more than one in a row: a mark with rows beside it and above it)
    expect(new Set(inks.map((b) => b.maxY.toFixed(6))).size).toBeGreaterThan(1);
    expect(new Set(inks.map((b) => b.maxX.toFixed(6))).size).toBeGreaterThan(1);
    // (known answer: the frame a quarter of a bond, 12 page pixels, past the rightmost mark, which ends 6 + 15 past its ink)
    expect(set.x1 - Math.max(...marks.map((m) => m.x1))).toBeCloseTo(pageLength(12), 9);
    for (const [i, m] of marks.entries()) {
      // (inside the frame: under the band its name stands in, and short of its right edge)
      expect(m.y1).toBeLessThanOrEqual(set.y1 - SET_TOP + 1e-9);
      expect(m.x1).toBeLessThan(set.x1);
      // (clear of every other row's ink, and of every other mark)
      for (const [j, b] of inks.entries()) if (j !== i) expect(apart(m, { x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY })).toBe(true);
      for (const [j, o] of marks.entries()) if (j !== i) expect(apart(m, o)).toBe(true);
    }
  });

  it("has each structure's warning sign by that structure's own ink, on none, and nearer no other's - sixty drawings of every shape, their top right corners empty or not", () => {
    // (drawings grown on a lattice of hexagons, a bond a step, the same each time: chains, branches and rings, labels at their ends)
    let seed = 7;
    const dice = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const L = NOMINAL_BOND_LENGTH;
    const grown = (size: number): Model => {
      const at = [{ x: 0, y: 0, up: 1 }];
      const bonds: Model["bonds"] = [];
      while (at.length < size) {
        const k = dice(at.length);
        const turn = ((90 + 120 * dice(3)) * Math.PI) / 180;
        const next = { x: at[k].x + L * Math.cos(turn) * at[k].up, y: at[k].y + L * Math.sin(turn) * at[k].up, up: -at[k].up };
        const there = at.findIndex((p) => Math.hypot(p.x - next.x, p.y - next.y) < L / 10);
        if (there < 0) at.push(next);
        const to = there < 0 ? at.length - 1 : there;
        if (!bonds.some((b) => (b.a === k + 1 && b.b === to + 1) || (b.a === to + 1 && b.b === k + 1))) bonds.push({ id: bonds.length + 1, a: k + 1, b: to + 1, order: 1 });
      }
      const ends = (id: number) => bonds.filter((b) => b.a === id || b.b === id).length === 1;
      const atoms = at.map((p, i) => ({ id: i + 1, el: ends(i + 1) ? ["C", "OMe", "CHO", "R", "Br"][dice(5)] : "C", x: p.x, y: p.y, r: 0.3, seen: { sha256: sha, page: 0, x: p.x, y: p.y, bond: 14.4 } }));
      return { atoms: atoms.map((a, i) => (i ? a : { ...a, unsure: { said: ["Drawn faintly"], as: atomAs(a, bonds.filter((b) => b.a === 1 || b.b === 1)) } })), bonds };
    };
    const { doc, id } = made();
    const filled = compoundsFilled(doc, id, Array.from({ length: 60 }, (_, k) => row(`grown ${k}`, grown(3 + dice(18)), [source(k, String(k + 1))])));
    const notes = figureNotesOf(filled.model);
    expect(notes.filter(figureNoteShown)).toHaveLength(60);
    const places = figureNotePlaces(filled.model, notes, new Map());
    // (how far a sign lies from a structure's ink: its bonds' lines, and its labels' boxes)
    type Rect = { x0: number; x1: number; y0: number; y1: number };
    const inkOf = (ids: ReadonlySet<number>) => {
      const { layout, fontSize, set } = layoutOf(partOf(filled.model, new Set(ids)));
      const labels = layout.texts.map((t): Rect => {
        const b = labelBox(t, fontSize, set);
        return { x0: t.x + b.left, x1: t.x + b.right, y0: t.y + b.bottom, y1: t.y + b.top };
      });
      // (a line as points close along it)
      const points = layout.lines.flatMap((l) => Array.from({ length: 41 }, (_, k): Rect => ({ x0: l.x1 + (k / 40) * (l.x2 - l.x1), x1: l.x1 + (k / 40) * (l.x2 - l.x1), y0: l.y1 + (k / 40) * (l.y2 - l.y1), y1: l.y1 + (k / 40) * (l.y2 - l.y1) })));
      return [...labels, ...points];
    };
    const apart = (a: Rect, b: Rect) => Math.hypot(Math.max(0, b.x0 - a.x1, a.x0 - b.x1), Math.max(0, b.y0 - a.y1, a.y0 - b.y1));
    const inks = notes.map((n) => inkOf(n.atoms));
    let emptyCorners = 0;
    notes.forEach((n, i) => {
      const at = places.get(Math.min(...n.atoms))!;
      const [mx, my] = [at.x + pageLength(NOTES_MARK_GAP_PX + NOTES_MARK_PX / 2), at.y - pageLength(NOTES_MARK_PX / 2)];
      const half = pageLength(NOTES_SIGN_PX / 2);
      const sign: Rect = { x0: mx - half, x1: mx + half, y0: my - half, y1: my + half };
      const own = Math.min(...inks[i].map((r) => apart(sign, r)));
      const others = Math.min(...inks.flatMap((ink, j) => (j === i ? [] : ink.map((r) => apart(sign, r)))));
      expect(own).toBeGreaterThan(pageLength(2));
      expect(own).toBeLessThan(pageLength(10));
      expect(others).toBeGreaterThan(own);
      if (at.x < drawnBox(partOf(filled.model, new Set(n.atoms))).maxX - L / 2) emptyCorners++;
    });
    // (a good part of them have no ink at their box's top right corner)
    expect(emptyCorners).toBeGreaterThan(15);
  });

  it("two rows as tall as each other: the lower one's mark lies at the height of the set's *To check* port, and clear of it - in the PDF's set, in one of rows chosen, and once they are checked", () => {
    // (a wide one read from a figure: 24 carbons in a zigzag, too wide for two in a row)
    const wide = (): Model => {
      const atoms = Array.from({ length: 24 }, (_, i) => ({ id: i + 1, el: "C", x: i * 0.866, y: i % 2 ? 0.5 : 0, r: 0.3, seen: { sha256: sha, page: 0, x: i, y: 0, bond: 14.4 } }));
      return { atoms, bonds: atoms.slice(1).map((a, i) => ({ id: i + 1, a: i + 1, b: a.id, order: 1 as const })) };
    };
    const { doc, id } = made();
    const filled = compoundsFilled(doc, id, [row("a", wide(), [source(0, "1")]), row("b", wide(), [source(1, "2")])]);
    const chosen = chosenAsSet(filled, filled.model, held(filled, id).structures.map((ids) => ({ ids })), "Chosen", () => ({ x: 100, y: 0 }));
    // (a PDF's compounds still, but filled from none: never taken for the PDF's own)
    expect(setOf(chosen, id + 1).compounds).toEqual({ pdfs: [], put: [] });
    const checked = setFigureChecked(chosen, chosen.model.atoms.map((a) => a.id), true);
    for (const [at, d] of [[id, filled], [id + 1, chosen], [id + 1, checked]] as const) {
      const set = setOf(d, at);
      const lower = held(d, at).structures.map((ids) => drawnBox(partOf(d.model, new Set(ids)))).sort((a, b) => a.maxY - b.maxY)[0];
      // (the sign's drawing about its mark's middle; a port's round about its place on the frame)
      const sign = { x: lower.maxX + pageLength(NOTES_MARK_GAP_PX + NOTES_MARK_PX / 2), y: lower.maxY - pageLength(NOTES_MARK_PX / 2) };
      const port = checkGives(set);
      expect(Math.abs(sign.y - port.y)).toBeLessThan(pageLength(NOTES_SIGN_PX / 2));
      expect(port.x - sign.x).toBeGreaterThan(pageLength(NOTES_SIGN_PX / 2 + PORT_PAGE_PX / 2 + 4));
    }
  });

  it("keeps its sources when saved and read back; a source whose region does not read is left out and counted", () => {
    const { doc, id } = made();
    const filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1"), source(4, "1", { named: regionText(sha, 4, [1, 2, 3, 4]) })])]);
    const saved = readWorkflow(JSON.parse(JSON.stringify({ sets: filled.sets, steps: filled.steps, wires: filled.wires })))!;
    expect(saved.sets.find((b) => b.id === id)!.members).toEqual(setOf(filled, id).members);
    const { value, left } = noting(() => readDrawnRecord({ sources: [{ at: "pdf:short/1/0,0,1,1", label: "1" }, { label: "2" }, { at: regionText(sha, 0, [1, 2, 3, 4]), caption: 7, label: "3" }] }));
    expect(left).toEqual({ source: 2 });
    expect(value).toEqual({ sources: [{ at: regionText(sha, 0, [1, 2, 3, 4]), label: "3" }] });
  });

  it("a row drawn with labels is the compound they write, in the table's SMILES as in its atoms", () => {
    const labelled = (...els: string[]): Model => ({
      atoms: els.map((el, k) => ({ id: k + 1, el, x: k, y: k % 2 ? 0.5 : 0, r: 0.3 })),
      bonds: els.slice(1).map((_, k) => ({ id: k + 1, a: k + 1, b: k + 2, order: 1 as const })),
    });
    // (each compound by hand: sodium lactate, methyl(phenyl)phosphinic acid, 1-(methyldisulfanyl)ethylbenzene, sodium methyl phosphate)
    const rows = [
      [labelled("C", "CHOH", "CO2Na"), "CC(O)C(=O)[O-].[Na+]"],
      [labelled("C", "PO2H", "Ph"), "CP(=O)(O)c1ccccc1"],
      [labelled("C", "CHSSMe", "Ph"), "CC(SSC)c1ccccc1"],
      [labelled("C", "OPO3Na2"), "COP(=O)([O-])[O-].[Na+].[Na+]"],
    ] as const;
    const { doc, id } = made();
    const filled = compoundsFilled(doc, id, rows.map(([m], k) => row(`row ${k}`, m, [source(k, `${k + 1}`)])));
    const parts = held(filled, id).structures.map((ids) => partOf(filled.model, new Set(ids)));
    expect(parts).toHaveLength(rows.length);
    for (const [k, [, smiles]] of rows.entries()) {
      const key = keyOf(drawnOut(smiles));
      expect(keyOf(parts[k]), smiles).toBe(key);
      expect(keyOf(drawnOut(drawnSmiles(parts[k]))), smiles).toBe(key);
    }
  });

  it("is wired into Conformers as any set of structures is: its rows the step's input, each with its sources", () => {
    const { doc, id } = made();
    let filled = compoundsFilled(doc, id, [row("ethanol", ethanol(), [source(0, "1")]), row("amine", methylamine(), [source(1, "2")])]);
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

describe("a row whose group was filled in, as another PDF is read for its set", () => {
  /** Methylamine with its N as filled in, the words said of it `said`. */
  const filled = (said: string): Model => {
    const m = methylamine();
    return { ...m, atoms: m.atoms.map((a, k) => (k ? a : { ...a, unsure: { said: [said], as: atomAs(a, m.bonds) } })) };
  };
  const mine = [source(2, "4a")];
  const theirs = { at: regionText(other, 0, [10, 20, 60, 70]), label: "4a" };
  const alone = compoundsFilled(compoundSetAdded(emptyWorkspaceDocument(), { x: 0, y: 0 }, { name: "paper.pdf", sha256: sha }), 1, [row("amine", filled(filledSaid("R", "NH2", 3)), mine)]);
  const marks = (doc: WorkspaceDocument) => doc.model.atoms.flatMap((a) => a.unsure?.said ?? []);

  it("is no longer said to be, once the other PDF draws the compound whole: its drawing stays, on its own atoms", () => {
    expect(marks(alone)).toEqual(["Filled in: R = NH2 (p. 3)"]);
    const both = compoundsFilled(alone, 1, [row("amine", methylamine(), [...mine, theirs])]);
    expect(marks(both)).toEqual([]);
    expect(both.model.atoms.map((a) => [a.id, a.el, a.x, a.y])).toEqual(alone.model.atoms.map((a) => [a.id, a.el, a.x, a.y]));
    expect(setOf(both, 1).members).toHaveLength(1);
  });

  it("says which PDF's page it was filled in from, once there are two", () => {
    const both = compoundsFilled(alone, 1, [row("amine", filled("Filled in: R = NH2 (paper.pdf, p. 3)"), [...mine, theirs])]);
    expect(marks(both)).toEqual(["Filled in: R = NH2 (paper.pdf, p. 3)"]);
    // (given again, nothing changes)
    expect(compoundsFilled(both, 1, [row("amine", filled("Filled in: R = NH2 (paper.pdf, p. 3)"), [...mine, theirs])])).toBe(both);
  });
});
