/** Words on their way as they go into other lines while they are written (./wordsOnWay): from where each is drawn, by how they stood and stand now. */
import { describe, expect, it } from "vitest";
import { offNow, roomNow, wayOn, type WordsStand } from "./wordsOnWay";

/** Words standing with each letter 1 wide, their lines given from the top down, 2 apart from `y` on, each from `x`. */
const stand = (lines: string[], x = 0, y = 0, over: string | null = "1"): WordsStand => ({
  text: lines.join(""),
  at: [...lines.flatMap((l, line) => [...l].map((_, i) => ({ x: x + i, y: y - 2 * line, line }))), { x: x + lines[lines.length - 1].length, y: y - 2 * (lines.length - 1), line: lines.length - 1 }],
  lines: lines.length,
  over,
  room: { x, y, halfW: 1, halfH: lines.length },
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
});
