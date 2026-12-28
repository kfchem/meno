import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Molecule3D, WorkflowSet } from "../store/types";
import type { Property } from "../../../../lib/entry";
import { addStep } from "./model";
import { placeResults, type RunWith } from "./run";
import SetTableBody from "./SetTableBody";
import { columnsWide } from "./columnsNeed";
import { columnWidthFor, TABLE_COLUMN_WIDTH } from "../utils/texts";
import { chosenMolecules, tableRows } from "./setTable";
import { countOf, readAsTable, setMolecules } from "./entries";

// Vitest runs in Node, with no page to mount on: the server's renderer
// draws the table, and what it shows is read off that.

const extentOf: RunWith["extentOf"] = () => ({ x0: -1, x1: 1, y0: -1, y1: 1 });
/** A water with `n` geometries, each its oxygen further along, and an energy for each - the first the lowest. */
const conformers = (n: number): Omit<Molecule3D, "id" | "at"> => ({
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  frames: Array.from({ length: n - 1 }, (_, k) => [(k + 1) / 100, 0, 0, 0.76, 0.59, 0, -0.76, 0.59, 0]),
  energies: Array.from({ length: n }, (_, k) => -76 + k / 10000),
  conformerSet: true,
  made: { how: [], energies: "Field X" },
});

/** The names of a drawn table's columns: a name's chevron before it where it is set to the right, read past. */
const headsOf = (html: string) => [...html.matchAll(/role="columnheader"[^>]*><button[^>]*>(?:<svg.*?<\/svg>)?<span[^>]*>([^<]*)</g)].map((m) => m[1]);
/** Each drawn row's cells, as they are shown. */
const rowsOf = (html: string) => html.split(/<div role="row" aria-rowindex/).slice(1).map((r) => [...r.matchAll(/role="gridcell"[^>]*><span[^>]*>([^<]*)</g)].map((m) => m[1]));

/** Compounds of one geometry each after the first: with it, more molecules than a result set lays out on the page (`LARGE_SET` counts molecules, never frames). */
const FILL = 50;

/** A workspace holding a step's large result set of one compound of `n` conformers and `FILL` of one geometry (`FILL + 1` molecules), its store, and the set. */
function large(n: number) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("run", (d) => {
    const s = addStep(d, "conformers", 0, 0, {}, "rdkit");
    return placeResults(s, s.steps![0], { molecules: [conformers(n), ...Array.from({ length: FILL }, () => conformers(1))], rest: [], holds: "conformers" }, { extentOf });
  });
  return { doc, store, set: store.getState().sets[0] };
}

describe("a set's table in the column", () => {
  it("names its columns as its rows have them - the energy in hartrees, above the lowest in kcal/mol, and what worked it out", () => {
    const { doc, set } = large(60);
    const html = renderToString(
      <EditorProvider tabId="t" document={doc}>
        <SetTableBody set={set} />
      </EditorProvider>,
    );
    expect(headsOf(html)).toEqual(["#", "Compound", "Conformer", "E (Eh)", "ΔE (kcal/mol)", "Share (%)", "From"]);
    // (what its shares are of, said in its head's tip)
    expect(html.replace(/&#x27;/g, "'")).toContain("Its share of its compound's conformers, by its energy at 298.15 K");
    // (each energy says what worked it out; nothing chosen, nothing to put on the page)
    expect(html).toContain("Field X");
    expect(html).toContain(`${60 + FILL} conformers`);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Put on the page/);
  });

  it("draws only the rows that can be seen, however many it holds", () => {
    const { doc, set } = large(1000);
    const html = renderToString(
      <EditorProvider tabId="t" document={doc}>
        <SetTableBody set={set} />
      </EditorProvider>,
    );
    // (nothing seen yet - no room measured: only those a little beyond its top)
    const drawn = html.match(/role="row" aria-rowindex/g) ?? [];
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.length).toBeLessThan(20);
    expect(html).toContain(`aria-rowcount="${1000 + FILL + 1}"`);
  });

  it("reads a small set laid out on the page too - every molecule of it, a property of any of them a column, nothing to put on the page", () => {
    const doc = createWorkspaceDocument();
    const rmsd = (v: number): Property => ({ value: v, unit: "Å", status: "computed" });
    const water = { ...conformers(1), conformerSet: undefined, energies: [-76.4] };
    doc.edit("run", (d) => {
      const s = addStep(d, "optimise", 0, 0, {}, "tightbind");
      return placeResults(s, s.steps![0], { molecules: [{ ...water, name: "first", properties: [{ rmsd: rmsd(0.125) }] }, { ...water, name: "second" }], rest: [], holds: "molecules" }, { extentOf });
    });
    // (its store made once it is run: what is drawn here is the store as it began)
    const set = doc.getState().sets![0];
    expect([set.collection, readAsTable(doc.getState(), set)]).toEqual([undefined, true]);
    const html = renderToString(
      <EditorProvider tabId="t" document={doc}>
        <SetTableBody set={set} />
      </EditorProvider>,
    );
    expect(headsOf(html)).toEqual(["#", "Name", "E (Eh)", "From", "rmsd (Å)"]);
    // (as Meno writes numbers: a true minus, an energy in hartrees with six decimals; an empty cell where it has none)
    expect(rowsOf(html)).toEqual([
      ["1", "first", "−76.400000", "Field X", "0.125"],
      ["2", "second", "−76.400000", "Field X", ""],
    ]);
    expect(html).toContain("2 molecules");
    expect(html).not.toContain("Put on the page");
    // (a set with nothing in it has nothing to read)
    expect(readAsTable(doc.getState(), { id: 99, x0: 900, y0: 900, x1: 901, y1: 901 } as WorkflowSet)).toBe(false);
  });

  it("has a column of names where a list gave its structures theirs, beside the letters of its compounds", () => {
    const doc = createWorkspaceDocument();
    const named = (name: string) => ({ ...conformers(1), properties: [{ name: { value: name, unit: "none", status: "computed" } satisfies Property }] });
    doc.edit("run", (d) => {
      const s = addStep(d, "conformers", 0, 0, {}, "rdkit");
      return placeResults(s, s.steps![0], { molecules: [named("aspirin"), named("(S)-ibuprofen")], rest: [], holds: "conformers" }, { extentOf });
    });
    const html = renderToString(
      <EditorProvider tabId="t" document={doc}>
        <SetTableBody set={doc.getState().sets![0]} />
      </EditorProvider>,
    );
    expect(headsOf(html).slice(0, 4)).toEqual(["#", "Compound", "Conformer", "Name"]);
    expect(rowsOf(html).map((r) => [r[1], r[3]])).toEqual([
      ["a", "aspirin"],
      ["b", "(S)-ibuprofen"],
    ]);
  });

  it("puts rows chosen on the page as a set of their own, named for the set they are from", () => {
    const { store, set } = large(60);
    const before = store.getState().molecules3d.length;
    const id = store.getState().placeAsSet([conformers(1)], { x: set.x1, y: set.y1 }, "From Conformers");
    const made = store.getState().sets.find((b) => b.id === id)!;
    expect(made.name).toBe("From Conformers");
    expect(made.made).toBeUndefined();
    expect(store.getState().molecules3d.length).toBe(before + 1);
    // (a compound's conformers, chosen, one compound: 2 of 60 said "1 compound · 2", as a conformer set's)
    const two = chosenMolecules(tableRows(setMolecules(store.getState(), set), "conformers"), new Set([3, 7]));
    const both = store.getState().placeAsSet(two, { x: set.x1, y: set.y1 }, "From Conformers")!;
    expect(countOf(store.getState(), store.getState().sets.find((b) => b.id === both)!)).toEqual({ holds: "conformers", entries: 2, compounds: 1 });
    // (none to put: no set made)
    expect(store.getState().placeAsSet([], { x: 0, y: 0 })).toBeUndefined();
  });
});

describe("a set read in the column", () => {
  it("is shown over the text or the PDF it showed, gives way to one shown, and on closing goes back to what it showed", () => {
    const { store, set } = large(60);
    const st = () => store.getState();
    st().addTexts([{ name: "notes.txt", text: "a note" }]);
    const text = st().textShown;
    st().readSetTable(set.id);
    expect([st().setsRead, st().setTableShown, st().textsOpen]).toEqual([[set.id], set.id, true]);
    // (read again: one tab still)
    st().readSetTable(set.id);
    expect(st().setsRead).toEqual([set.id]);
    // (a text shown: the table gives way, still read; shown again from its tab)
    st().showText(text!);
    expect([st().setsRead, st().setTableShown]).toEqual([[set.id], null]);
    st().showSetTable(set.id);
    expect(st().setTableShown).toBe(set.id);
    // (closed: the text it showed before, the column open)
    st().stopReadingSetTable(set.id);
    expect([st().setsRead, st().setTableShown, st().textsOpen, st().textShown]).toEqual([[], null, true, text]);
  });

  it("stays open as the page changes - rows put on the page - and goes with its set when an undo takes the set away", () => {
    const { doc, store, set } = large(60);
    const st = () => store.getState();
    st().readSetTable(set.id);
    st().placeAsSet([conformers(1)], { x: set.x1, y: set.y1 }, "From Conformers");
    expect([st().setTableShown, st().textsOpen]).toEqual([set.id, true]);
    // (the step's run undone: its set gone, and its table with it - the column shut, as it showed nothing else)
    doc.undo();
    doc.undo();
    expect([st().setsRead, st().setTableShown, st().textsOpen]).toEqual([[], null, false]);
  });

  it("closes the column where it was all it showed, and goes with its set when the set is deleted", () => {
    const { store, set } = large(60);
    const st = () => store.getState();
    st().readSetTable(set.id);
    st().stopReadingSetTable(set.id);
    expect(st().textsOpen).toBe(false);
    st().readSetTable(set.id);
    // (asked about first - its molecules go with it - and its table still read until it is said yes to)
    st().removeSet(set.id);
    expect([st().askDelete, st().setsRead, st().setTableShown]).toEqual([{ sets: [set.id], steps: [] }, [set.id], set.id]);
    st().removeSet(set.id, true);
    expect([st().setsRead, st().setTableShown]).toEqual([[], null]);
  });

  it("keeps the column open, closed, where it showed a text that could not be read before it", () => {
    const { doc, store, set } = large(60);
    const st = () => store.getState();
    doc.amend((d) => ({ ...d, textsLost: [{ id: 7, name: "notes.txt", sha256: "0".repeat(64) }] }));
    st().showText(7);
    st().readSetTable(set.id);
    st().stopReadingSetTable(set.id);
    expect([st().setTableShown, st().textsOpen, st().textShown]).toEqual([null, true, 7]);
  });
});

/** A track of a grid as wide as it is made, in px, at the column's letters of 12 px: a rem 16, a "0" 7.2 (the typeface's is six tenths of its size). */
const trackPx = (track: string) => {
  const sum = (t: string) => t.split(" + ").reduce((s, part) => s + parseFloat(part) * (part.endsWith("rem") ? 16 : part.endsWith("ch") ? 7.2 : 1), 0);
  // (the innermost bracket first, each worked out to px)
  let t = track;
  for (let m = /(max|min|calc)\(([^()]*)\)/.exec(t); m; m = /(max|min|calc)\(([^()]*)\)/.exec(t)) {
    const parts = m[2].split(", ").map(sum);
    t = t.replace(m[0], `${m[1] === "min" ? Math.min(...parts) : Math.max(...parts)}px`);
  }
  return sum(t);
};

describe("the numbers of forms in a set's table", () => {
  /** The table of one compound of three conformers, as `more` has them: its column of forms, its heads' tips. */
  const drawn = (more: Partial<Molecule3D>) => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    doc.edit("run", (d) => {
      const s = addStep(d, "duplicates", 0, 0, {}, "meno");
      return placeResults(s, s.steps![0], { molecules: [{ ...conformers(3), ...more } as Omit<Molecule3D, "id" | "at">], rest: [], holds: "conformers" }, { extentOf });
    });
    Object.assign(store.getInitialState(), store.getState());
    const html = renderToString(
      <EditorProvider tabId="t" document={doc}>
        <SetTableBody set={store.getState().sets[0]} />
      </EditorProvider>,
    ).replace(/&#x27;/g, "'");
    const at = headsOf(html).indexOf("Alike");
    return { alike: at < 0 ? null : rowsOf(html).map((r) => r[at]), html };
  };
  const BESIDE = "Equal forms of it, beside the others of its compound: by its symmetry, and with its mirror image where that is counted in";

  it("say how many each has beside the others, or as its search counted them", () => {
    const own = drawn({ degeneracies: [1, 2, 2], symmetryNumbers: [2, 1, 2] });
    expect(own.alike).toEqual(["1", "4", "2"]);
    expect(own.html).toContain(BESIDE);
    const search = drawn({ degeneracies: [2, 4, 6], countsFrom: "search" });
    expect(search.alike).toEqual(["2", "4", "6"]);
    expect(search.html).toContain("How many forms of it its search found alike");
  });

  it("keep their column, empty, while the conformers' symmetry is measured - and have none where each has as many", () => {
    expect(drawn({ degeneracies: [1, 2, 2] }).alike).toEqual(["", "", ""]);
    expect(drawn({ symmetryNumbers: [1, 1, 1] }).alike).toBeNull();
    // (kept as two, the straight one of two ways beside the others of one)
    expect(drawn({ symmetryNumbers: [2, 1, 1] }).alike).toEqual(["1", "2", "2"]);
  });
});

describe("how wide a conformer set's table opens", () => {
  it("as wide as its columns are, so that the last is seen beside the page - more than a table's least", () => {
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    // (one compound's conformers as Remove duplicates leaves them, mirror images counted in: each with its share and how many it stands for)
    doc.edit("run", (d) => {
      const s = addStep(d, "duplicates", 0, 0, {}, "meno");
      return placeResults(s, s.steps![0], { molecules: [{ ...conformers(6), name: "propane-1,3-diol", degeneracies: [2, 2, 1, 2, 2, 2] } as Omit<Molecule3D, "id" | "at">], rest: [], holds: "conformers" }, { extentOf });
    });
    const set = store.getState().sets[0];
    // (the server's renderer reads a store as it began: as it is now, here)
    Object.assign(store.getInitialState(), store.getState());
    const html = renderToString(
      <EditorProvider tabId="t" document={doc}>
        <SetTableBody set={set} />
      </EditorProvider>,
    );
    expect(headsOf(html)).toEqual(["#", "Compound", "Conformer", "Name", "E (Eh)", "\u0394E (kcal/mol)", "Share (%)", "Alike", "From"]);
    const tracks = /grid-template-columns:([^;"]*)/.exec(html)![1].split("").reduce<{ out: string[]; deep: number }>(({ out, deep }, c) => {
      // (a space outside every bracket ends a track)
      if (c === " " && !deep) return { out: [...out, ""], deep };
      return { out: [...out.slice(0, -1), out[out.length - 1] + c], deep: deep + (c === "(" ? 1 : c === ")" ? -1 : 0) };
    }, { out: [""], deep: 0 }).out;
    expect(tracks).toHaveLength(9);
    const names = { children: tracks.map((t) => ({ offsetWidth: trackPx(t) })) };
    const need = columnsWide(names);
    // (in the least width the share ended past the edge, and what follows it was not seen at all)
    expect(need).toBeGreaterThan(TABLE_COLUMN_WIDTH);
    expect(columnWidthFor(1280, "table", null, need)).toBeGreaterThanOrEqual(need);
  });
});
