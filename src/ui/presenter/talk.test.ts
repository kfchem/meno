/** What goes between a talk and its presenter's view (docs/PRESENTING.md, *The presenter's view*; ./talk). */
import { describe, expect, it } from "vitest";
import { actsHeard, NOTHING_TOLD, timeGone, told, withImages, type TalkNow, type Told } from "./talk";

const NOW: TalkNow = { slide: [1, 3], step: [0, 2], notes: "first", now: "a", next: "b", aspect: [16 / 9, 16 / 9], screen: null, began: 5 };
const after = (...said: Told[]) => said.reduce(told, NOTHING_TOLD);

describe("what the presenter's view is told", () => {
  it("is kept: where the talk is, each picture by its key, each image by its name", () => {
    const v = after(
      { is: "now", talk: "t", now: NOW },
      { is: "image", talk: "t", name: "held:0", url: "data:x" },
      { is: "picture", talk: "t", key: "a", picture: { svg: "<svg/>", lacks: [] } },
      { is: "now", talk: "t", now: { ...NOW, step: [1, 2] } },
      { is: "picture", talk: "t", key: "b", picture: { svg: "<svg></svg>", lacks: ["a text"] } },
    );
    expect(v.now!.step).toEqual([1, 2]);
    expect(Object.keys(v.pictures)).toEqual(["a", "b"]);
    expect(v.images).toEqual({ "held:0": "data:x" });
  });

  it("is a new talk's alone, once it says anything", () => {
    const v = after({ is: "picture", talk: "t", key: "a", picture: { svg: "<svg/>", lacks: [] } }, { is: "now", talk: "u", now: NOW });
    expect([v.talk, v.pictures, v.now]).toEqual(["u", {}, NOW]);
  });
});

describe("what the presenter's view asks for", () => {
  it("is done once each, in the talk it was asked of", () => {
    const hear = actsHeard("t");
    const next = { is: "act", talk: "t", n: 1, act: { go: "next" } } as const;
    expect(hear(next)).toEqual({ go: "next" });
    // (heard again)
    expect(hear(next)).toBeNull();
    expect(hear({ ...next, n: 2 })).toEqual({ go: "next" });
    // (one from before)
    expect(hear({ ...next, n: 1 })).toBeNull();
    expect(hear({ ...next, talk: "before", n: 9 })).toBeNull();
    expect(hear({ is: "here" })).toBeNull();
    expect(hear({ ...next, n: 3 })).toEqual({ go: "next" });
  });
});

describe("a picture's images", () => {
  it("are put where the picture names them, whole names only", () => {
    const svg = '<image href="held:1"/><image href="held:10"/><image href="held:2"/>';
    expect(withImages(svg, { "held:1": "data:one", "held:10": "data:ten" })).toBe('<image href="data:one"/><image href="data:ten"/><image href="held:2"/>');
  });
});

describe("the time gone", () => {
  it("is said in minutes and seconds, and hours once there are", () => {
    expect([0, 999, 61_000, 754_321, 3_600_000, 3_725_000].map(timeGone)).toEqual(["0:00", "0:00", "1:01", "12:34", "1:00:00", "1:02:05"]);
    // (a clock set back)
    expect(timeGone(-5)).toBe("0:00");
  });
});
