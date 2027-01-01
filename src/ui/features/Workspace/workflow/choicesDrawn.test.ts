import { describe, expect, it } from "vitest";
import type { AskedQuestion } from "../store/types";
import { questionOn, readAsked } from "./asked";
import { questionCard } from "../pageGl/questionCard";
import { textWidth } from "../pageGl/texts";
import { ANSWERS, answersHigh, answersLaid, ASKED, ASKED_W, linesOf } from "./askedCard";
import { choicesDrawn, entryRow, type EntryIn } from "./entryRows";
import { PX } from "./look";

/** An entry of atoms on a line, 1.4 apart, its bonds as pairs of places (a third number, the order). */
const entry = (els: string[], bonds: number[][]) => ({ atoms: els.map((el) => ({ el })), bonds: bonds.map(([a1, a2, order = 1]) => ({ a1, a2, order })), xyz: els.flatMap((_e, i) => [1.4 * i, i % 2, 0]) }) as unknown as EntryIn["entry"];
const into = (...entries: EntryIn["entry"][]) => new Map(entries.map((e, i): [string, EntryIn] => [entryRow(e), { entry: e, name: `A #${i + 1}`, drawn: () => ({ atoms: [], bonds: [] }) as never }]));
const asked = (side: EntryIn["entry"][], onto: EntryIn["entry"][], orders: number[][]): AskedQuestion =>
  questionOn(entryRow(side[0]), { kind: "map", said: "2 maps", atoms: [], bonds: [], choices: orders.map((_o, i) => `m${i}`), every: orders.length, pair: { side: side.map(entryRow), onto: onto.map(entryRow), orders } });

describe("a choice that is no SMILES, called and drawn", () => {
  const [hydroxide, bromomethane] = [entry(["O", "H"], [[0, 1]]), entry(["C", "Br", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4]])];
  const [methanol, bromide] = [entry(["C", "O", "H", "H", "H", "H"], [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5]]), entry(["Br"], [])];
  const substitution = asked([methanol, bromide], [hydroxide, bromomethane], [[1, 5, 0, 6, 2, 3, 4]]);

  it("draws a substitution's pair, each atom with the number of the one it is, and says the bonds it changes", () => {
    const { name, drawn } = choicesDrawn(substitution, into(methanol, bromide), into(hydroxide, bromomethane))!.get("m0")!;
    expect(name).toBe("Map 1: O-C (1-3) formed, C-Br (3-4) broken");
    const m = drawn();
    expect(m.atoms.map((a) => `${a.el}${a.numberText!.base}`)).toEqual(["O1", "H2", "C3", "Br4", "C3", "O1", "H2", "Br4"]);
    expect(m.bonds.map((b) => [b.a, b.b])).toEqual([[1, 2], [3, 4], [5, 6], [6, 7]]);
    // (one beside the other, none over another)
    const at = (from: number, to: number) => m.atoms.slice(from, to).map((a) => a.x);
    expect(Math.min(...at(4, 7))).toBeGreaterThan(Math.max(...at(2, 4)));
    expect(drawn()).toBe(m);
  });

  it("draws a hydrogen on carbon where the map moves it, and no other", () => {
    const enol = entry(["C", "C", "O", "H", "H", "H", "H"], [[0, 1, 2], [1, 2], [2, 3], [0, 4], [0, 5], [1, 6]]);
    const aldehyde = entry(["C", "C", "O", "H", "H", "H", "H"], [[0, 1], [1, 2, 2], [0, 3], [0, 4], [0, 5], [1, 6]]);
    const { name, drawn } = choicesDrawn(asked([aldehyde], [enol], [[0, 1, 2, 3, 4, 5, 6]]), into(aldehyde), into(enol))!.get("m0")!;
    expect(name).toBe("Map 1: C-H (1-4) formed, O-H (3-4) broken, C-C (1-2) and C-O (2-3) changed");
    expect(drawn().atoms.map((a) => `${a.el}${a.numberText!.base}`)).toEqual(["C1", "C2", "O3", "H4", "C1", "C2", "O3", "H4"]);
  });

  it("draws an entry matched as itself, and nothing of a question whose entry comes in no more", () => {
    const q = questionOn("row", { kind: "match", said: "2 entries", atoms: [], bonds: [], choices: [entryRow(hydroxide), entryRow(bromide)], every: 0 });
    const others = into(hydroxide, bromide);
    expect([...choicesDrawn(q, new Map(), others)!.values()].map((c) => c.name)).toEqual(["A #1", "A #2"]);
    expect(choicesDrawn(q, new Map(), into(hydroxide))).toBeNull();
    expect(choicesDrawn(substitution, into(methanol), into(hydroxide, bromomethane))).toBeNull();
    expect(choicesDrawn({ ...q, kind: "stereo" }, new Map(), others)).toBeUndefined();
  });

  it("is read back from a file whole, or not at all", () => {
    expect(readAsked(JSON.parse(JSON.stringify([substitution])))).toEqual([substitution]);
    const twice = { ...substitution, pair: { ...substitution.pair!, orders: [[1, 5, 0, 6, 2, 3, 3]] } };
    const { pair: _p, ...none } = substitution;
    expect(readAsked([twice, none])).toEqual([]);
  });

  it("lays a pair over the width of the row, one to a line, and an entry beside another", () => {
    const words = [["aside", "Set aside"]] as const;
    const wide = answersLaid({ pictures: ["m0", "m1"], called: ["Map 1", "Map 2"], wide: true, words });
    const inner = ASKED_W / PX - 2 * ASKED.side;
    expect(wide.map((a) => [a.x, a.w === inner, a.h, a.called])).toEqual([[0, true, ANSWERS.pair, ["Map 1"]], [0, true, ANSWERS.pair, ["Map 2"]], [0, false, ANSWERS.words, undefined]]);
    expect(wide[1].top - wide[0].top).toBe(ANSWERS.pair + ANSWERS.gap);
    expect(answersHigh(linesOf({ pictures: ["m0", "m1"], wide: true, words }))).toBe(wide[2].top + wide[2].h);
    expect(answersLaid({ pictures: ["a", "b"], words }).map((a) => a.x > 0)).toEqual([false, true, false]);
  });

  it("says a map's changes of bonds whole, on the lines they need: its box as much taller, those under it as much further down", () => {
    const long = "C1-C2 breaks, C2-O3 forms, C4-C5 double to single, C5-C6 single to double, C6-C7 double to single, C7-H12 forms, O3-H12 breaks";
    const offered = { pictures: ["m0", "m1"], called: [long, "C1-C2 breaks"], wide: true, words: [["aside", "Set aside"]] as const };
    const [first, second, words] = answersLaid(offered);
    expect(first.called!.length).toBeGreaterThan(1);
    expect(first.called!.join(" ")).toBe(long);
    for (const l of first.called!) expect(textWidth(l, ANSWERS.size - 1)).toBeLessThanOrEqual(first.w - 2 * ANSWERS.side);
    expect([first.h, second.h]).toEqual([ANSWERS.pair + (first.called!.length - 1) * ANSWERS.called, ANSWERS.pair]);
    expect(second.top).toBe(first.top + first.h + ANSWERS.gap);
    // (drawn: each line under the pair, none cut, all within its box)
    const row = { key: "q", row: "q", place: 0, there: 1, slot: 0, said: "2 maps", more: answersHigh(linesOf(offered)), out: 1, offered };
    const card = questionCard({ key: "k", x: 0, y: 0, asks: "Which map?", waiting: 1, of: 1, rows: [row] as never, count: 1, all: { there: 0, more: 0 }, earlier: 0, later: 0, pointed: () => 0 });
    const lines = card.texts.filter((t) => t.key.includes(":called") && first.called!.includes(t.text));
    expect(lines.map((t) => t.text)).toEqual(first.called);
    expect(lines.every((t, k) => k === 0 || t.y < lines[k - 1].y)).toBe(true);
    expect(words.top).toBe(second.top + second.h + ANSWERS.gap);
  });
});
