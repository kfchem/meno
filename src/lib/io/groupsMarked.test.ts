/** What a file's brackets say of a drawing's atoms, made Meno's marks on them: made-up drawings, written here by hand. */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../chem/acs";
import { bracketedGroups } from "../chem/layout2d";
import type { SgroupMark } from "../chem/molecule";
import { layoutOptionsFor, MENO } from "../chem/style";
import { currentForm, RECORD } from "../fileForms";
import { DRAWING_LIMITS, drawingGiven, notCarriedGiven } from "./drawingGiven";
import { GROUP_KINDS, GROUPS_DEEP } from "./groupsMarked";

type Json = Record<string, unknown>;
/** Six atoms in a row, their bonds' ids the atoms' too, and a pair of brackets round the third and the fourth. */
const drawing = (groups: unknown, more: Json = {}) => ({
  format: "meno-structure",
  version: currentForm(RECORD),
  bondPt: 20,
  atoms: Array.from({ length: 6 }, (_, i) => ({ id: i + 1, x: i * 1.56, y: (i % 2) * 0.9, el: "C" })),
  bonds: Array.from({ length: 5 }, (_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 })),
  shapes: [
    { id: 7, kind: "brackets", x0: 2.3, y0: -1, x1: 5.5, y1: 2, around: [3, 4] },
    { id: 8, kind: "rect", x0: -1, y0: -3, x1: 9, y1: 3 },
  ],
  groups,
  ...more,
});
const read = (groups: unknown, more?: Json) => {
  const got = drawingGiven(drawing(groups, more));
  if ("problem" in got) throw new Error(JSON.stringify(got));
  return got;
};
/** Each mark there is, with its atoms: by its place among them, the first made first, and its parent by its place too. */
const marksOf = (record: Json) => {
  const found = new Map<number, SgroupMark & { atoms: number[] }>();
  for (const a of record.atoms as { id: number; sgroups?: SgroupMark[] }[])
    for (const g of a.sgroups ?? []) {
      if (!found.has(g.id)) found.set(g.id, { ...g, atoms: [] });
      found.get(g.id)!.atoms.push(a.id);
    }
  const ids = [...found.keys()].sort((p, q) => p - q);
  return ids.map((id) => {
    const { id: _id, parent, ...g } = found.get(id)!;
    return { ...g, ...(parent == null ? {} : { parent: ids.indexOf(parent) }) };
  });
};
const shapesOf = (record: Json) => ((record.shapes as { id: number }[] | undefined) ?? []).map((s) => s.id);
const unit = (more: Json = {}) => ({ id: 1, atoms: [3, 4], kind: "unit", count: "3", shapes: [7], ...more });

describe("what a file's brackets say, put on the atoms", () => {
  it("a unit is Meno's repeat unit, its brackets Meno's to draw, and the record holds no list of groups", () => {
    const { record, dropped, bracketsOf } = read([unit()]);
    expect(marksOf(record)).toEqual([{ type: "SRU", label: "3", atoms: [3, 4] }]);
    expect(shapesOf(record)).toEqual([8]);
    expect(record).not.toHaveProperty("groups");
    expect(dropped).toEqual({ things: {}, details: 0, foreign: 0 });
    expect([...bracketsOf!]).toEqual([[7, [3, 4]]]);
    // (no other shape, no list; and nothing given, nothing changed)
    expect(read([unit()], { shapes: [drawing([]).shapes[0]] }).record).not.toHaveProperty("shapes");
    expect(read(undefined).record).toEqual({ ...read([]).record });
    expect(shapesOf(read([]).record)).toEqual([7, 8]);
  });

  it("numbers its marks apart from the atoms and the bonds, those numbered anew too", () => {
    const { record } = read([unit(), unit({ id: 2, atoms: [1, 2], shapes: undefined })]);
    const ids = [...(record.atoms as { id: number }[]), ...(record.bonds as { id: number }[])].map((x) => x.id);
    const groups = new Set((record.atoms as { sgroups?: SgroupMark[] }[]).flatMap((a) => (a.sgroups ?? []).map((g) => g.id)));
    expect(groups.size).toBe(2);
    expect(new Set([...ids, ...groups]).size).toBe(ids.length + 2);
  });

  it("each kind as the mark it is, every one of them with brackets Meno draws", () => {
    const opts = layoutOptionsFor(MENO, NOMINAL_BOND_LENGTH, { units: "world" });
    const as: Record<string, Json> = {};
    for (const kind of Object.keys(GROUP_KINDS)) {
      const { record, dropped } = read([{ id: 1, atoms: [3, 4], kind, shapes: [7] }]);
      expect(dropped.details, kind).toBe(0);
      const [{ atoms: _atoms, ...mark }] = marksOf(record);
      as[kind] = mark;
      expect(shapesOf(record), kind).toEqual([8]);
      const atoms = record.atoms as Parameters<typeof bracketedGroups>[0];
      const bonds = (record.bonds as { a: number; b: number; order: 1 }[]).map((b) => ({ ...b, a1: b.a - 1, a2: b.b - 1 }));
      // (one across each of the two bonds out)
      expect(bracketedGroups(atoms, bonds as unknown as Parameters<typeof bracketedGroups>[1], opts, 50).map((g) => g.lines.length), kind).toEqual([2]);
      // (and either side of a structure all of which is in them)
      expect(bracketedGroups(atoms.slice(2, 4), [], opts, 50).map((g) => g.lines.length), kind).toEqual([2]);
    }
    expect(as).toEqual({
      unit: { type: "SRU" }, times: { type: "SRU" }, monomer: { type: "MON" }, mer: { type: "MER" },
      copolymer: { type: "COP" }, alternating: { type: "COP", subtype: "ALT" }, random: { type: "COP", subtype: "RAN" }, block: { type: "COP", subtype: "BLO" },
      crosslink: { type: "CRO" }, graft: { type: "GRA" }, modification: { type: "MOD" },
      component: { type: "COM" }, mixture: { type: "MIX" }, formulation: { type: "FOR" }, generic: { type: "GEN" }, anyPolymer: { type: "ANY" },
    });
  });

  it("how its copies are joined, round brackets, a component's place, and the group it lies in", () => {
    const { record, dropped } = read([
      unit({ joined: "head-to-head", round: true, count: "n", in: 2 }),
      { id: 2, atoms: [2, 3, 4, 5], kind: "component", order: 2, in: 3 },
      { id: 3, atoms: [1, 2, 3, 4, 5, 6], kind: "mixture" },
      { id: 4, atoms: [1], kind: "times", joined: "either" },
    ]);
    expect(marksOf(record)).toEqual([
      { type: "SRU", label: "n", connect: "HH", bracketStyle: "paren", parent: 1, atoms: [3, 4] },
      { type: "COM", componentNumber: 2, parent: 2, atoms: [2, 3, 4, 5] },
      { type: "MIX", atoms: [1, 2, 3, 4, 5, 6] },
      // (no count where none is given)
      { type: "SRU", connect: "EU", atoms: [1] },
    ]);
    expect(dropped.details).toBe(0);
  });

  it("a group in another has its atoms in that one too, listed there or not, however deep", () => {
    const { record } = read([{ id: 1, atoms: [1], kind: "times", count: "2" }, { id: 3, atoms: [3], kind: "unit", count: "4", in: 2 }, { id: 2, atoms: [2], kind: "unit", count: "3", in: 1 }]);
    expect(marksOf(record).map((g) => [g.label, g.atoms, g.parent])).toEqual([["2", [1, 2, 3], undefined], ["4", [3], 2], ["3", [2, 3], 0]]);
  });

  it("two groups with an atom in common stay two, as the file has them", () => {
    expect(marksOf(read([unit(), unit({ id: 2, atoms: [4, 5], count: "2", shapes: undefined })]).record).map((g) => g.atoms)).toEqual([[3, 4], [4, 5]]);
  });
});

describe("a group that does not read", () => {
  it("is left out alone and counted, its brackets as they are drawn", () => {
    for (const wrong of [
      unit({ atoms: [3, 99] }), unit({ atoms: [3, 3, 4] }), unit({ atoms: [] }), unit({ atoms: "all" }), unit({ kind: "ladder" }), unit({ kind: undefined }), unit({ kind: "toString" }), unit({ id: 0 }), 7,
    ]) {
      const { record, dropped, bracketsOf } = read([wrong]);
      expect(dropped, JSON.stringify(wrong)).toEqual({ things: { groups: 1 }, details: 0, foreign: 0 });
      expect(marksOf(record)).toEqual([]);
      expect(shapesOf(record)).toEqual([7, 8]);
      expect(bracketsOf).toBeUndefined();
    }
    // (the second of one id; and one in a group that does not read, in none)
    const { record, dropped } = read([unit({ in: 3 }), unit({ kind: "times" }), unit({ id: 3, atoms: [99] })]);
    expect(marksOf(record)).toEqual([{ type: "SRU", label: "3", atoms: [3, 4] }]);
    expect(dropped).toEqual({ things: { groups: 2 }, details: 1, foreign: 0 });
  });

  it("a field that does not read, or is not its kind's, is dropped alone", () => {
    const bare = { type: "SRU", label: "3", atoms: [3, 4] };
    for (const wrong of [{ count: 3 }, { count: " " }, { count: "3".repeat(21) }, { count: "a\nb" }]) {
      const { record, dropped } = read([unit(wrong)]);
      expect([marksOf(record), dropped.details], JSON.stringify(wrong)).toEqual([[{ type: "SRU", atoms: [3, 4] }], 1]);
    }
    for (const wrong of [{ joined: "tail" }, { round: 1 }, { in: 5 }, { in: 1 }, { in: "2" }, { order: 2 }, { shapes: [7, 8] }, { shapes: [7, 99] }, { colour: "#ff0000" }]) {
      const { record, dropped } = read([unit(wrong)]);
      expect([marksOf(record), dropped.details, shapesOf(record)], JSON.stringify(wrong)).toEqual([[bare], 1, [8]]);
    }
    expect(marksOf(read([{ id: 1, atoms: [3], kind: "component", order: 1000, count: "2" }]).record)).toEqual([{ type: "COM", atoms: [3] }]);
    expect(read([{ id: 1, atoms: [3], kind: "component", order: 1000, count: "2" }]).dropped.details).toBe(2);
  });

  it("lies in itself by no way round, and no deeper than is taken", () => {
    const ring = read([{ id: 1, atoms: [1], kind: "generic", in: 2 }, { id: 2, atoms: [2], kind: "generic", in: 3 }, { id: 3, atoms: [3], kind: "generic", in: 2 }]);
    expect(marksOf(ring.record).map((g) => [g.atoms, g.parent])).toEqual([[[1], 1], [[1, 2], undefined], [[3], undefined]]);
    expect(ring.dropped.details).toBe(2);
    const nest = read(Array.from({ length: GROUPS_DEEP + 1 }, (_, i) => ({ id: i + 1, atoms: [1], kind: "generic", ...(i ? { in: i } : {}) })));
    expect(marksOf(nest.record).map((g) => g.parent)).toEqual([undefined, ...Array.from({ length: GROUPS_DEEP - 1 }, (_, i) => i), undefined]);
    expect(nest.dropped.details).toBe(1);
  });

  it("brackets with a word that is not the count stay, their word with them", () => {
    const worded = (word: string) => ({ shapes: [{ ...drawing([]).shapes[0], word }] });
    expect(shapesOf(read([unit()], worded("2+")).record)).toEqual([7]);
    expect(read([unit()], worded("3")).record).not.toHaveProperty("shapes");
  });

  it("what is said of brackets taken away is said of the atoms they were round", () => {
    const { bondIds, bracketsOf } = read([unit()]);
    expect(notCarriedGiven([{ what: "count the file does not give", count: 1, how: "nearly", on: { shapes: [7, 8] } }], { bondIds, bracketsOf }).list[0].on).toEqual({ atoms: [3, 4], shapes: [8] });
  });

  it("more groups, or more atoms in them, than are taken refuse the drawing, in words", () => {
    const row = Array.from({ length: 20_000 }, (_, i) => ({ id: i + 1, x: (i % 100) * 1.8, y: Math.floor(i / 100) * 1.8, el: "C" }));
    const all = row.map((a) => a.id);
    const many = (groups: unknown) => drawingGiven({ ...drawing(groups), atoms: row, bonds: [] });
    expect(many(Array.from({ length: 6 }, (_, i) => ({ id: i + 1, atoms: all, kind: "generic" })))).toEqual({ problem: "large", most: "100,000 atoms in brackets" });
    // (those that come of lying in one another counted too)
    expect(many(Array.from({ length: 6 }, (_, i) => ({ id: i + 1, atoms: i === 5 ? all : [1], kind: "generic", ...(i ? { in: i } : {}) })))).toEqual({ problem: "large", most: "100,000 atoms in brackets" });
    expect(many(Array.from({ length: DRAWING_LIMITS.groups + 1 }, (_, i) => ({ id: i + 1, atoms: [i + 1], kind: "generic" })))).toEqual({ problem: "large", most: "500 groups in brackets" });
  });
});
