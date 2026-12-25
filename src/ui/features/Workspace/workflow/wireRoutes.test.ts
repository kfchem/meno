import { describe, expect, it } from "vitest";
import { follow, TAU } from "../../../theme/motion";
import { CARD_W, goneRound, setGives, stepTakes, wireRoute } from "./look";

const p = { x: 0, y: 0 };
const q = { x: 30, y: 0 };
const from = { x0: -10, x1: 0, y0: -5, y1: 5 };
const to = { x0: 30, x1: 40, y0: -5, y1: 5 };
/** A frame standing between the two ends, across the way a wire would go. */
const between = { x0: 12, x1: 18, y0: -6, y1: 6 };

describe("a wire's way, worked out once", () => {
  it("is the same way, the same object, asked again for the same wire among the same frames", () => {
    const a = wireRoute(p, q, { from, to }, [between]);
    expect(wireRoute({ ...p }, { ...q }, { from: { ...from }, to: { ...to } }, [{ ...between }])).toBe(a);
  });

  it("goes another way when what it goes round moves, or is gone: never a way kept for other frames", () => {
    const round = wireRoute(p, q, { from, to }, [between]);
    const clear = wireRoute(p, q, { from, to }, []);
    expect(clear.pts).not.toEqual(round.pts);
    const moved = wireRoute(p, q, { from, to }, [{ ...between, y0: 20, y1: 30 }]);
    expect(moved.pts).toEqual(clear.pts);
    // (and its ends: a step moved a bond)
    expect(wireRoute({ x: 0, y: 1 }, q, { from, to }, [between]).pts).not.toEqual(round.pts);
  });

  it("keeps apart a way asked with the way it went before, and one without", () => {
    const fresh = wireRoute(p, q, { from, to }, [between]);
    const wasAbove = wireRoute(p, q, { from, to }, [between], "above");
    const wasBelow = wireRoute(p, q, { from, to }, [between], "below");
    expect(wasAbove).not.toBe(fresh);
    expect(wasBelow).not.toBe(wasAbove);
  });
});

describe("a wire, and a set on its way to its place", () => {
  // (a set of structures, a step's card below it, and the step's result set: beside the card, not run yet; then, larger, below it. In
  //  cards' widths of 199)
  const frame = (x0: number, x1: number, top: number, foot: number) => ({ x0: (x0 * CARD_W) / 199, x1: (x1 * CARD_W) / 199, y0: (-foot * CARD_W) / 199, y1: (-top * CARD_W) / 199 });
  const input = frame(48, 1194, 108, 626);
  const card = frame(728, 927, 660, 732);
  const notRun = frame(989, 1187, 660, 732);
  const result = frame(990, 1713, 807, 1563);
  const out = setGives(input);
  const into = stepTakes({ x: card.x0, y: card.y1 }, 0);
  const ends = { from: input, to: card };
  /** The wire from the set into the card, the result set at `at`. */
  const wire = (at: typeof result) => wireRoute(out, into, ends, goneRound(out, into, ends, [input, at, card], input));

  it("goes round the set where it is going to be: the way it ends up on, at once - not round where the set passes, which sends it round the other side", () => {
    // (the way in the end: below the card, above the result - as before the step ran)
    const there = wire(result);
    expect(there.way).toBe("below");
    expect(there.corners).toEqual(wire(notRun).corners);
    // (round each place the set is drawn at as it goes there, it went over the top of the structures' set for a while: what this is for)
    const ways = new Set<string>();
    let at = { ...notRun };
    for (let n = 0; n < 40; n++) {
      const near = (k: "x0" | "x1" | "y0" | "y1") => follow(at[k], result[k], 1 / 60, TAU.place);
      at = { x0: near("x0"), x1: near("x1"), y0: near("y0"), y1: near("y1") };
      ways.add(wire(at).way);
    }
    expect([...ways].sort()).toEqual(["above", "below", "between"]);
  });

  it("does not go round the set it leaves or comes into where that is going, nor lose sight of one it does not", () => {
    // (the set it leaves drawn away from where it is going: not in its own wire's way)
    const drawn = { ...input, x1: input.x1 + 5 };
    const from = setGives(drawn);
    expect(goneRound(from, into, { from: drawn, to: card }, [input, result, card], input)).toEqual([result, card]);
    expect(goneRound(from, into, { from: drawn, to: card }, [input, result, card])).toEqual([input, result, card]);
  });
});
