/** Words on their way as they go into other lines while they are written (./wordsOnWay): from where each is drawn, by how they stood and stand now. */
import { describe, expect, it } from "vitest";
import { itemsOnWay, offNow, roomNow, wayOn, type WordsStand, type WordsWay } from "./wordsOnWay";
import type { TextItem } from "../../../../lib/chem/layout2d";

/** Words standing with each letter 1 wide, their lines given from the top down, 2 apart from `y` on, each from `x`. */
const stand = (lines: string[], x = 0, y = 0, over: string | null = "1", past: WordsStand["past"] = []): WordsStand => ({
  text: lines.join(""),
  at: [...lines.flatMap((l, line) => [...l].map((_, i) => ({ x: x + i, y: y - 2 * line, line }))), { x: x + lines[lines.length - 1].length, y: y - 2 * (lines.length - 1), line: lines.length - 1 }],
  lines: lines.length,
  over,
  room: { x, y, halfW: 1, halfH: lines.length },
  past,
});

describe("words written over an arrow", () => {
  it("are at once where they stand while they stay in their lines", () => {
    expect(wayOn(null, stand(["ab c"]), stand(["ab cd"], -0.5))).toBeNull();
    expect(wayOn(null, stand(["ab ", "cd"]), stand(["ab ", "cde"], -0.5))).toBeNull();
  });

  it("go over by another arm, their lines the same, from where they were - a letter just typed from where the caret was", () => {
    const [was, now] = [stand(["ab c"], 0, 0, "1,,0/2"), stand(["ab c d"], 5, 5, "1,,1/2")];
    const way = wayOn(null, was, now)!;
    expect([0, 2, 3, 5].map((i) => offNow(way, i))).toEqual([{ x: -5, y: -5 }, { x: -5, y: -5 }, { x: -5, y: -5 }, { x: -6, y: -5 }]);
    expect(roomNow(way, now.room)).toEqual(was.room);
  });

  it("go on with what is left of their way as they are written on, and over no arrow are on none", () => {
    const way = { ...wayOn(null, stand(["ab cd"]), stand(["ab ", "cd"]))!, left: 0.5 };
    expect(offNow(way, 3)).toEqual({ x: 1.5, y: 1 });
    const on = wayOn(way, stand(["ab ", "cd"]), stand(["ab ", "cde"]))!;
    expect([on.left, offNow(on, 3), offNow(on, 6)]).toEqual([0.5, { x: 1.5, y: 1 }, { x: 1.5, y: 1 }]);
    // (into one line again on the way: from where each is)
    const back = wayOn(way, stand(["ab ", "cd"]), stand(["ab cd"]))!;
    expect([back.left, offNow(back, 3)]).toEqual([1, { x: -1.5, y: -1 }]);
    expect(wayOn(way, stand(["ab ", "cd"]), stand(["ab ", "cd"], 0, 0, null))).toBeNull();
  });

  it("go through no line of their arrow: one that comes to stand on its other side fades where it was as it comes, and turned back on the way goes on from as strong as it is", () => {
    // (the arrow's line level at -1, between the lines at 0 and at -2)
    const line = [[{ x: -20, y: -1 }, { x: 20, y: -1 }]];
    const [one, two] = [stand(["ab cd"], 0, 0, "1", line), stand(["ab ", "cd"], 0, 0, "1", line)];
    const items = (w: WordsStand): TextItem[] => [{ text: "ab", x: w.at[0].x, y: w.at[0].y, fontPx: 1 }, { text: "cd", x: w.at[3].x, y: w.at[3].y, fontPx: 1 }];
    const drawn = (way: WordsWay, w: WordsStand) => itemsOnWay(way, w, items(w)).map((t) => [t.text, t.x, t.y, t.opacity ?? 1]);
    const under = wayOn(null, one, two)!;
    expect(drawn(under, two)).toEqual([["ab", 0, 0, 1], ["cd", 0, -2, 0], ["cd", 3, 0, 1]]);
    expect(drawn({ ...under, left: 0.25 }, two)).toEqual([["ab", 0, 0, 1], ["cd", 0, -2, 0.75], ["cd", 3, 0, 0.25]]);
    // (written on: it stands and fades where it did)
    const on = stand(["ab ", "cde"], -1, 0, "1", line);
    expect(drawn(wayOn({ ...under, left: 0.25 }, two, on)!, on).slice(1)).toEqual([["cd", -1, -2, 0.75], ["cd", 3, 0, 0.25]]);
    // (back over it, a quarter there still: that quarter goes on, the rest fades under it)
    const back = wayOn({ ...under, left: 0.25 }, two, one)!;
    expect(drawn(back, one)).toEqual([["ab", 0, 0, 1], ["cd", 3, 0, 0.25], ["cd", 0, -2, 0.75]]);
    expect(drawn({ ...back, left: 0 }, one).slice(0, 2)).toEqual([["ab", 0, 0, 1], ["cd", 3, 0, 1]]);
    // (past the line's end there is nothing to go through: it goes there)
    const short = [[{ x: -20, y: -1 }, { x: -5, y: -1 }]];
    expect(drawn(wayOn(null, stand(["ab cd"], 0, 0, "1", short), stand(["ab ", "cd"], 0, 0, "1", short))!, stand(["ab ", "cd"], 0, 0, "1", short))).toEqual([["ab", 0, 0, 1], ["cd", 3, 0, 1]]);
  });
});
