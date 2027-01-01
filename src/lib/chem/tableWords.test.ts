import { describe, expect, it } from "vitest";
import { captionPlaceAt, captionSet, marksAll, stylesOf, wordsSet, type Words } from "./captions";
import { CELL_BREAK, cellsOf, cellsOnWay, cellText, columnGap, columnWidened, DEFAULT_TABLE_LINES, gridRead, keptTable, ruleEnds, rulesBetween, tableChanged, tableLaid, tablePlaces, tableText, type WordsGrid } from "./tableWords";

const SIZES = { fontPx: 10 };
const ROWS = [
  ["entry", "Ar", "product", "yield (%)"],
  ["1", "Ph", "4a", "92"],
  ["2", "4-MeOC6H4", "4b", "88"],
  ["3", "4-CF3C6H4", "4c", "71"],
  ["4", "2-naphthyl", "4d", "85"],
];
const table = (rows: string[][], grid: WordsGrid = {}, more: Partial<Words> = {}): Words & { grid: WordsGrid } => ({ text: tableText(rows), x: 0, y: 0, grid, ...more });
const keysOf = (c: Words) => (wordsSet(c, SIZES).rules ?? []).map((r) => r.key);

describe("a table's text", () => {
  it("has a tab between cells and a line end between rows, short rows filled up, what parts cells inside one taken out", () => {
    expect(tableText([["a", "b"], ["c"]])).toBe("a\tb\nc\t");
    expect(cellText('a "b"\r\nc\td')).toBe(`a "b"${CELL_BREAK}c d`);
    expect(cellsOf("a\tbc\n\td").flat()).toEqual([
      { row: 0, column: 0, from: 0, to: 1 },
      { row: 0, column: 1, from: 2, to: 4 },
      { row: 1, column: 0, from: 5, to: 5 },
      { row: 1, column: 1, from: 6, to: 7 },
    ]);
  });

  it("is kept without the spaces at its cells' ends and the empty rows at its foot, each letter with its own style", () => {
    const text = " a \tb\n\t\nc\n\t";
    const styles = stylesOf(text.length, [{ from: 1, to: 2, bold: true }, { from: 8, to: 9, italic: true }]);
    const kept = keptTable(text, styles);
    expect(kept.text).toBe("a\tb\n\t\nc\t");
    expect(kept.styles).toHaveLength(kept.text.length);
    expect(kept.styles.map((s, i) => (s ? [kept.text[i], s] : null)).filter(Boolean)).toEqual([["a", { bold: true }], ["c", { italic: true }]]);
    expect(keptTable("\t\n \t", []).text).toBe("");
  });

  it("is read back as a table where its grid reads, and no other words are", () => {
    expect(gridRead({})).toEqual({});
    expect(gridRead({ lines: "all", head: 0, aligns: ["left"], widths: [null, 12] })).toEqual({ lines: "all", head: 0, aligns: ["left"], widths: [null, 12] });
    expect(gridRead({ lines: "dotted", head: 1.5, widths: ["x"], aligns: ["up"] })).toEqual({});
    for (const v of [undefined, null, "three", [], 1]) expect(gridRead(v)).toBeNull();
  });
});

describe("a table set", () => {
  it("sets each cell as words are, a formula's counts low, under one another in columns that do not meet", () => {
    const c = table(ROWS);
    const { items, halfW, halfH } = wordsSet(c, SIZES);
    expect(items.map((t) => t.text)).toEqual(ROWS.flat());
    const low = items[ROWS.flat().indexOf("4-CF3C6H4")].runs!.filter((r) => r.sub).map((r) => r.text);
    expect(low.join("")).toBe("364");
    const laid = tableLaid(c, 10);
    expect([laid.xs.length, laid.ys.length]).toEqual([5, 6]);
    expect([halfW, halfH]).toEqual([laid.w / 2, laid.h / 2]);
    laid.cells.forEach((r, i) =>
      r.forEach((cell, k) => {
        expect(cell.x - cell.set.wide / 2).toBeGreaterThan(laid.xs[k]);
        expect(cell.x + cell.set.wide / 2).toBeLessThan(laid.xs[k + 1]);
        expect(cell.y).toBeLessThan(laid.ys[i]);
        expect(cell.y).toBeGreaterThan(laid.ys[i + 1]);
      }),
    );
    // (centred unless they say: every cell of a column about one middle)
    expect(new Set(laid.cells.map((r) => r[1].x)).size).toBe(1);
  });

  it("lays its columns' cells to a side where they say, and a column as wide as it is given, its words broken in it", () => {
    const left = tableLaid(table([["ab", "c"], ["a", "c"]], { aligns: ["left", "right"] }), 10);
    expect(left.cells[0][0].x - left.cells[0][0].set.wide / 2).toBeCloseTo(left.cells[1][0].x - left.cells[1][0].set.wide / 2, 9);
    expect(left.cells[1][0].x).toBeLessThan(left.cells[0][0].x);
    const free = tableLaid(table([["one two three four", "c"]]), 10);
    const set = tableLaid(table([["one two three four", "c"]], { widths: [45, null] }), 10);
    expect(free.cells[0][0].set.lines).toBe(1);
    expect(set.cells[0][0].set.lines).toBeGreaterThan(1);
    expect(set.xs[1]).toBeCloseTo(45 + 16, 9);
    expect(set.h).toBeGreaterThan(free.h);
  });

  it("breaks a cell's words at each width as words of that width are broken, whatever width came before", () => {
    const texts = ["one two three four", "2,4,6-trimethylbenzaldehyde in THF", `a${CELL_BREAK}bb cc dd`, "12) an item of a list of them", "at 25 \u00b0C, H2O (3 equiv)", "Pd(OAc)2 (5 mol%), K2CO3"];
    const [style, no] = [{ from: 0, to: 3, bold: true as const }, { x: 0, y: 0 }];
    // (narrower, wider, narrower: none in order)
    const widths = Array.from({ length: 60 }, (_, i) => 12 + ((i * 37) % 60) * 2.3);
    for (const align of ["left", "center", "right"] as const)
      for (const text of texts)
        for (const w of widths) {
          const c = { ...table([[text, "c"]], { widths: [w, null] }), align, marks: [style] };
          const laid = tableLaid(c, 10);
          const direct = captionSet(text.replace(CELL_BREAK, "\n"), 0, 0, 10, undefined, w, align, [style]);
          const cell = laid.cells[0][0];
          const said = `${text} ${align} ${w}`;
          expect(cell.items.map((t) => t.text), said).toEqual(direct.items.map((t) => t.text));
          cell.items.forEach((t, i) => {
            expect(t.x, said).toBeCloseTo(direct.items[i].x + 8 + w / 2, 6);
            expect(t.y - cell.y, said).toBeCloseTo(direct.items[i].y, 6);
          });
          expect(laid.xs[1], said).toBeCloseTo(w + columnGap(10), 9);
        }
    // (a formula in a column narrower than it: its counts low, on either line)
    const formula = tableLaid(table([["Pd2(dba)3", "c"]], { widths: [40, null] }), 10).cells[0][0].items;
    expect(formula.map((t) => t.runs!.map((r) => (r.sub ? "_" : "") + r.text).join(""))).toEqual(["Pd_2", "(dba)_3"]);
    // (the same lines at another width: the same cell, not set again)
    const at = (w: number) => tableLaid(table([["one two three four", "c"]], { widths: [w, null] }), 10).cells[0][0];
    expect(at(45.5).set).toBe(at(45).set);
    expect(at(44).set).toBe(at(45).set);
    expect(at(300).set).toBe(at(400).set);
    expect(cellsOnWay(tableLaid(table([["a", "b"]]), 10), tableLaid(table([["a", "b"]]), 10), no, no)).toBeNull();
  });

  it("is given a column's width, no narrower than a letter's, and lets it fit again: no width kept where none is given", () => {
    expect(columnWidened({ lines: "all" }, 1, 3, 40, 10)).toEqual({ lines: "all", widths: [null, 40, null] });
    expect(columnWidened({ widths: [20, null] }, 1, 2, 3, 10)).toEqual({ widths: [20, 10] });
    expect(columnWidened({ widths: [20, 10] }, 1, 2, null, 10)).toEqual({ widths: [20, null] });
    expect(columnWidened({ widths: [20, null], head: 2 }, 0, 2, null, 10)).toEqual({ head: 2 });
  });

  it("makes a row as tall as its tallest cell, the first lines of all on one line", () => {
    const l = tableLaid(table([["a", `b${CELL_BREAK}c`], ["d", "e"]]), 10);
    expect(l.cells[0].map((c) => c.set.lines)).toEqual([1, 2]);
    expect(l.items[0].y).toBeCloseTo(l.items[1].y, 9);
    expect(l.ys[0] - l.ys[1]).toBeCloseTo(l.ys[1] - l.ys[2] + 12.5, 9);
  });

  it("is drawn with three lines unless it says otherwise: over it, under its head, at its foot; round every cell; or none", () => {
    expect(DEFAULT_TABLE_LINES).toBe("three");
    expect(keysOf(table(ROWS))).toEqual(["row-0", "row-1", "foot"]);
    expect(keysOf(table(ROWS, { head: 2 }))).toEqual(["row-0", "row-2", "foot"]);
    expect(keysOf(table(ROWS, { head: 0 }))).toEqual(["row-0", "foot"]);
    // (one row: no head apart from the rest)
    expect(keysOf(table([["a", "b"]]))).toEqual(["row-0", "foot"]);
    expect(keysOf(table(ROWS, { lines: "all" }))).toHaveLength(6 + 5);
    expect(keysOf(table(ROWS, { lines: "none" }))).toEqual([]);
    // (nothing else moves with them)
    expect(wordsSet(table(ROWS, { lines: "none" }), SIZES).items).toEqual(wordsSet(table(ROWS), SIZES).items);
    const { rules, halfW, halfH } = wordsSet(table(ROWS), SIZES);
    expect(rules![0]).toMatchObject({ x1: -halfW, x2: halfW, y1: halfH, y2: halfH });
    expect(rules![2]).toMatchObject({ x1: -halfW, x2: halfW });
    expect(rules![2].y1).toBeCloseTo(-halfH, 9);
    expect(ruleEnds({ x1: 0, y1: 0, x2: 10, y2: 0, key: "" }, 2)).toEqual([{ x: -1, y: 0 }, { x: 11, y: 0 }]);
    expect(ruleEnds({ x1: 0, y1: 0, x2: 0, y2: -10, key: "" }, 2)).toEqual([{ x: 0, y: 1 }, { x: 0, y: -11 }]);
  });

  it("stands about where its words are, and leaves words without a grid as they were", () => {
    const c = table(ROWS, {}, { x: 30, y: -7 });
    const [at, middle] = [wordsSet(c, SIZES), wordsSet(c, SIZES, undefined, { x: 0, y: 0 })];
    expect(at.items[3].x - middle.items[3].x).toBeCloseTo(30, 9);
    expect(at.rules![0].y1 - middle.rules![0].y1).toBeCloseTo(-7, 9);
    const { grid: _grid, ...words } = c;
    expect(wordsSet(words, SIZES)).toEqual(captionSet(c.text, 30, -7, 10));
  });

  it("marks a cell's own letters, not the same letters of another", () => {
    const text = tableText([["ab", "ab"]]);
    const { items } = wordsSet({ ...table([["ab", "ab"]]), marks: marksAll(text, undefined, { bold: true }).map((m) => ({ ...m, from: 3, to: 5 })) }, SIZES);
    expect(items.map((t) => t.runs!.some((r) => r.bold))).toEqual([false, true]);
  });
});

describe("a place in a table", () => {
  const c = table(ROWS);
  const places = tablePlaces(c, 10);

  it("is one for each letter and each cell's end, in its own cell", () => {
    expect(places.at).toHaveLength(c.text.length + 1);
    for (const cell of places.cells!)
      for (let k = cell.from; k <= cell.to; k++) {
        expect(places.at[k].x).toBeGreaterThan(cell.x0);
        expect(places.at[k].x).toBeLessThan(cell.x1);
        expect(places.lines[places.at[k].line].y).toBeLessThan(cell.y1);
      }
  });

  it("is found by a press in the cell pressed, however far from its letters", () => {
    for (const cell of places.cells!) {
      const at = captionPlaceAt(places, { x: cell.x0 + 0.1, y: cell.y0 + 0.1 });
      expect(at).toBe(cell.from);
      expect(captionPlaceAt(places, { x: cell.x1 - 0.1, y: cell.y1 - 0.1 })).toBe(cell.to);
    }
    // (outside it: the nearest cell)
    expect(captionPlaceAt(places, { x: -100, y: 100 })).toBe(0);
    expect(captionPlaceAt(places, { x: 1000, y: -1000 })).toBe(c.text.length);
  });
});

describe("a table as it changes", () => {
  it("keeps the texts that did not move, for what draws them to leave as they are", () => {
    const grid: WordsGrid = {};
    const a = tableLaid(table(ROWS, grid), 10);
    // (a letter typed in a cell narrower than its column)
    const b = tableLaid(table(ROWS.map((r, i) => (i === 1 ? ["1", "Ph", "4ab", "92"] : r)), grid), 10);
    expect(b.items.filter((t, i) => t !== a.items[i])).toHaveLength(1);
    expect(tableLaid(table(ROWS, grid), 10)).toBe(a);
  });

  it("takes each cell and each line over to its new place, one line going and one coming where they are", () => {
    const [a, b] = [tableLaid(table(ROWS), 10), tableLaid(table([["entry number", ...ROWS[0].slice(1)], ...ROWS.slice(1)]), 10)];
    const { at } = cellsOnWay(a, b, { x: 0, y: 0 }, { x: 0, y: 0 })!;
    expect(at(1).map((t) => t.x)).toEqual(b.items.map((t) => t.x));
    expect(at(0)[1].x).toBeCloseTo(a.items[1].x, 9);
    // (a cell written in, its column as wide as it was: other words, there at once, and nothing else on a way)
    expect(cellsOnWay(a, tableLaid(table(ROWS.map((r, i) => (i === 1 ? ["1", "Et", ...r.slice(2)] : r))), 10), { x: 0, y: 0 }, { x: 0, y: 0 })).toBeNull();
    expect(at(0.5)[1].x).toBeCloseTo((a.items[1].x + b.items[1].x) / 2, 9);
    expect(cellsOnWay(a, a, { x: 0, y: 0 }, { x: 0, y: 0 })).toBeNull();
    const three = a.rules.map((r) => ({ ...r, strength: 1 }));
    const half = rulesBetween(three, tableLaid(table(ROWS, { lines: "none" }), 10).rules, 0.5);
    expect(half.map((r) => r.strength)).toEqual([0.5, 0.5, 0.5]);
    const all = rulesBetween(three, tableLaid(table(ROWS, { lines: "all" }), 10).rules, 0.25);
    expect(all.filter((r) => r.strength === 1).map((r) => r.key)).toEqual(["row-0", "row-1", "foot"]);
    expect(all.filter((r) => r.strength === 0.25)).toHaveLength(3 + 5);
    expect(rulesBetween(three, b.rules, 1)).toEqual(b.rules.map((r) => ({ ...r, strength: 1 })));
  });
});

describe("a table on its way as a column's edge is dragged", () => {
  const o = { x: 0, y: 0 };
  const laid = (w: number | null) => tableLaid(table([["one two three four", "x"], ["a", "b"]], { widths: [w, null] }), 10);
  const of = (items: readonly { text: string; x: number; y: number }[], text: string) => items.find((t) => t.text === text)!;

  it("has what is across at once with it; a word on another line, and the rows under it, on their way", () => {
    const [a, b] = [laid(null), laid(45)];
    expect([a, b].map((l) => l.cells[0][0].set.lines)).toEqual([1, 2]);
    const way = cellsOnWay(a, b, o, o, { held: true })!;
    const [start, end] = [way.at(0), way.at(1)];
    // (x, and the words under it, across: there at once; down, where they were)
    expect(of(start, "x").x).toBeCloseTo(of(b.items, "x").x, 9);
    expect(of(start, "b").x).toBeCloseTo(of(b.items, "b").x, 9);
    expect(of(start, "b").y).toBeCloseTo(of(a.items, "b").y, 9);
    expect(of(end, "b").y).toBeCloseTo(of(b.items, "b").y, 9);
    expect(of(b.items, "b").y).toBeCloseTo(of(a.items, "b").y - 12.5, 9);
    // (its own words one by one: none where it was a line of its own, each as far from the column's middle as it was, on the one line)
    const words = ["one", "two", "three", "four"];
    expect(start.slice(0, 4).map((t) => t.text)).toEqual(words);
    expect(new Set(start.slice(0, 4).map((t) => t.y.toFixed(6))).size).toBe(1);
    const free = a.cells[0][0].set.words();
    for (const [i, w] of words.entries()) expect(of(start, w).x - b.anchors[0]).toBeCloseTo(free[i].x, 9);
    expect(of(end, "four").y).toBeLessThan(of(start, "four").y - 5);
    // (not in the hand: from where all of it was)
    expect(of(cellsOnWay(a, b, o, o)!.at(0), "x").x).toBeCloseTo(of(a.items, "x").x, 9);
    // (wider, no line changed: nothing on a way)
    expect(cellsOnWay(b, laid(45.5), o, o, { held: true })).toBeNull();
  });

  it("goes on from where it is drawn as the edge goes on", () => {
    const [a, b, c] = [laid(null), laid(45), laid(46)];
    const way = cellsOnWay(a, b, o, o, { held: true })!;
    const next = cellsOnWay(b, c, o, o, { held: true, left: (r, k) => way.left(r, k, 0.4) })!;
    for (const t of ["b", "one", "four"]) expect(of(next.at(0), t).y, t).toBeCloseTo(of(way.at(0.4), t).y, 9);
    expect(of(next.at(0), "x").x).toBeCloseTo(of(c.items, "x").x, 9);
    expect(next.at(1).map((t) => t.y)).toEqual(cellsOnWay(a, c, o, o)!.at(1).map((t) => t.y));
  });

  it("a word broken in itself: its cell as one, from where its first letter was", () => {
    const [a, b] = [null, 30].map((w) => tableLaid(table([["cyclohexanol", "x"]], { widths: [w, null], aligns: ["left", "left"] }), 10));
    expect(b.cells[0][0].set.lines).toBeGreaterThan(1);
    const start = cellsOnWay(a, b, { x: 5, y: 0 }, o)!.at(0);
    expect(start[0].x).toBeCloseTo(a.items[0].x + 5, 9);
    expect(start[0].y).toBeCloseTo(a.items[0].y, 9);
  });
});

describe("a table's rows and columns", () => {
  // (b's letters bold; d a number tied to the compound of atom 7)
  const small = { ...table([["a", "b"], ["c", "4d"]], { widths: [40, null], aligns: ["left", "right"] }), marks: [{ from: 2, to: 3, bold: true as const }, { from: 6, to: 8, of: 7 }] };
  const rowsOf = (text: string) => text.split("\n").map((r) => r.split("\t"));

  it("are put in beside a cell, empty, and that cell followed", () => {
    const at = { row: 1, column: 0 };
    const put = (what: Parameters<typeof tableChanged>[1]) => tableChanged(small, what, at)!;
    expect([rowsOf(put("rowAbove").text), put("rowAbove").at]).toEqual([[["a", "b"], ["", ""], ["c", "4d"]], { row: 2, column: 0 }]);
    expect([rowsOf(put("rowBelow").text), put("rowBelow").at]).toEqual([[["a", "b"], ["c", "4d"], ["", ""]], at]);
    expect([rowsOf(put("columnLeft").text), put("columnLeft").at]).toEqual([[["", "a", "b"], ["", "c", "4d"]], { row: 1, column: 1 }]);
    expect([rowsOf(put("columnRight").text), put("columnRight").at]).toEqual([[["a", "", "b"], ["c", "", "4d"]], at]);
  });

  it("go with their letters' styles and tied numbers, each column with its width and how its cells lie", () => {
    const put = tableChanged(small, "columnLeft", { row: 0, column: 0 })!;
    expect(put.marks).toEqual([{ from: 3, to: 4, bold: true }, { from: 8, to: 10, of: 7 }]);
    expect(put.text.slice(8, 10)).toBe("4d");
    expect(put.grid).toEqual({ widths: [null, 40, null], aligns: ["left", "left", "right"] });
    const gone = tableChanged(small, "deleteColumn", { row: 0, column: 0 })!;
    expect(gone).toEqual({ text: "b\n4d", marks: [{ from: 0, to: 1, bold: true }, { from: 2, to: 4, of: 7 }], grid: { aligns: ["right"] }, at: { row: 0, column: 0 } });
    expect(tableChanged(small, "deleteRow", { row: 1, column: 1 })).toMatchObject({ text: "a\tb", marks: [{ from: 2, to: 3, bold: true }], at: { row: 0, column: 1 } });
    expect(tableChanged(small, "deleteColumn", { row: 0, column: 1 })!.at).toEqual({ row: 0, column: 0 });
  });

  it("keep the head's line under the rows it was under, one row the head at least; and a table keeps one row and one column", () => {
    const headOf = (what: Parameters<typeof tableChanged>[1], row: number, grid: WordsGrid = {}) => tableChanged({ ...small, grid }, what, { row, column: 0 })!.grid.head;
    expect(headOf("rowAbove", 0)).toBe(2);
    expect(headOf("rowBelow", 0)).toBeUndefined();
    expect(headOf("rowBelow", 0, { head: 2 })).toBe(3);
    expect(headOf("deleteRow", 0)).toBeUndefined();
    expect(headOf("deleteRow", 0, { head: 2 })).toBeUndefined();
    expect(headOf("rowAbove", 0, { head: 0 })).toBe(0);
    expect(tableChanged(table([["a", "b"]]), "deleteRow", { row: 0, column: 0 })).toBeNull();
    expect(tableChanged(table([["a"], ["b"]]), "deleteColumn", { row: 0, column: 0 })).toBeNull();
  });

  it("put in or taken away, those after them go over from where they were", () => {
    const was = table(ROWS);
    const from = { x: 0, y: 0 };
    for (const [what, at] of [["rowBelow", { row: 1, column: 0 }], ["columnRight", { row: 0, column: 0 }], ["deleteRow", { row: 1, column: 0 }], ["deleteColumn", { row: 0, column: 0 }]] as const) {
      const next = tableChanged(was, what, at)!;
      const [a, b] = [tableLaid(was, 10), tableLaid({ ...was, ...next }, 10)];
      const on = cellsOnWay(a, b, from, from)!.at(0);
      // (the last cell, 85: where it stood, and not yet where it is to be)
      const last = (items: typeof on) => ({ x: items[items.length - 1].x, y: items[items.length - 1].y });
      expect(last(on).x, what).toBeCloseTo(last(a.items).x, 9);
      expect(last(on).y, what).toBeCloseTo(last(a.items).y, 9);
      expect(Math.abs(last(b.items).x - last(a.items).x) + Math.abs(last(b.items).y - last(a.items).y), what).toBeGreaterThan(5);
    }
  });

  it("taken away, leave their letters where they stood, to fade; one put in, none", () => {
    const was = table(ROWS);
    const [from, to] = [{ x: 3, y: 2 }, { x: 1, y: 1 }];
    const goneOf = (what: Parameters<typeof tableChanged>[1], at: { row: number; column: number }) => {
      const [a, b] = [tableLaid(was, 10), tableLaid({ ...was, ...tableChanged(was, what, at)! }, 10)];
      const { gone } = cellsOnWay(a, b, from, to)!;
      for (const t of gone) {
        const stood = a.items.find((o) => o.text === t.text)!;
        expect([t.x, t.y]).toEqual([stood.x + 3, stood.y + 2]);
      }
      return gone.map((t) => t.text);
    };
    expect(goneOf("deleteRow", { row: 2, column: 1 })).toEqual(ROWS[2]);
    expect(goneOf("deleteRow", { row: 4, column: 0 })).toEqual(ROWS[4]);
    expect(goneOf("deleteColumn", { row: 0, column: 2 })).toEqual(ROWS.map((r) => r[2]));
    expect(goneOf("rowBelow", { row: 2, column: 1 })).toEqual([]);
    expect(goneOf("columnLeft", { row: 2, column: 1 })).toEqual([]);
  });
});
