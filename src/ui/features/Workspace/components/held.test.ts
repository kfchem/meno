import { describe, expect, it } from "vitest";
import { heldShows, heldSpread, HOLD_SPREAD_MS } from "./held";
import { spreadAlongBonds, spreadAround, spreadLevel } from "./holdSpread";
import type { Model } from "../store/types";

/** Every frame of a second, at 60 a second. */
const frames = Array.from({ length: 60 }, (_, i) => (i * 1000) / 60);

describe("the light of a press held still", () => {
  it("is none in any frame of a press of 250 ms, during it or after it is let go", () => {
    const start = 1000;
    for (const f of frames) {
      const t = start + f;
      const held = { start, let: f >= 250 ? start + 250 : undefined };
      expect(heldSpread(undefined, t)).toBe(0);
      if (held.let != null) expect(heldShows(held, t)).toBe(false);
    }
  });

  it("spreads evenly from the moment the press is a long press, held on or let go", () => {
    expect(heldSpread(1260, 1260)).toBe(0);
    expect(heldSpread(1260, 1260 + HOLD_SPREAD_MS / 2)).toBeCloseTo(0.5);
    expect(heldSpread(1260, 1260 + HOLD_SPREAD_MS)).toBe(1);
    expect(heldShows({ start: 1000, done: 1260, let: 1270 }, 1300)).toBe(true);
  });
});

describe("the shade spreading over a structure", () => {
  const atoms = [0, 1, 2, 3].map((id) => ({ id, x: id * 1.5, y: 0, el: "C" }));
  const model = { atoms, bonds: [0, 1, 2].map((i) => ({ id: 10 + i, a: i, b: i + 1, order: 1 })) } as unknown as Model;

  it.each([
    ["along the bonds", spreadAlongBonds(model, 0)],
    ["around a point", spreadAround(model, [0, 1, 2, 3], { x: 0, y: 0 }, 4.5)],
  ])("%s: the nearest first, the farthest last, whole as it ends", (_, s) => {
    const whole = atoms.map((a) => frames.findIndex((f) => spreadLevel(s, s.from.get(a.id)!, f) >= 1));
    expect(atoms.map((a) => spreadLevel(s, s.from.get(a.id)!, 0))).toEqual([0, 0, 0, 0]);
    for (let i = 1; i < 4; i++) expect(whole[i]).toBeGreaterThan(whole[i - 1]);
    expect(spreadLevel(s, s.from.get(3)!, 0.9 * HOLD_SPREAD_MS)).toBeLessThan(1);
    expect(spreadLevel(s, s.from.get(3)!, HOLD_SPREAD_MS)).toBe(1);
  });
});
