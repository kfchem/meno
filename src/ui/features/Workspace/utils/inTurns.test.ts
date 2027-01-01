/**
 * Work done in turns (./inTurns), by a clock of the test's own: how long a turn is, what it is given up by, and how often it says
 * how far it is.
 */
import { describe, expect, it } from "vitest";
import { atOnce, inTurns, stepsInTurns, TURN_MOST_MS, type Steps, type Turns } from "./inTurns";

/** Forty pieces of work of a millisecond each, the page taking `drawing` milliseconds between two turns: how many pieces each turn had, and what came of it. */
async function worked(drawing: number, how: Turns = {}) {
  let clock = 0;
  let [done, before] = [0, 0];
  const turns: number[] = [];
  const out = await inTurns(
    function* (due) {
      for (; done < 40; done++) {
        if (due()) yield done;
        clock++;
      }
      return "all";
    },
    {
      now: () => clock,
      slice: 5,
      ...how,
      pause: async () => {
        clock += drawing;
        turns.push(done - before);
        before = done;
      },
    },
  );
  return { out, turns, done };
}

describe("work in turns", () => {
  it("each as long as is asked, and four times as long as the page takes, up to the most", async () => {
    expect((await worked(0)).turns).toEqual([5, 5, 5, 5, 5, 5, 5]);
    expect((await worked(2)).turns).toEqual([5, 8, 8, 8, 8]);
    expect((await worked(10, { most: 15 })).turns).toEqual([5, 15, 15]);
    expect(TURN_MOST_MS).toBe(50);
  });
  it("is given up between two, and gives what it made otherwise", async () => {
    let turns = 0;
    expect(await worked(0, { stopped: () => ++turns === 3 })).toMatchObject({ out: null, done: 15 });
    expect(await worked(0)).toMatchObject({ out: "all", done: 40 });
  });
  it("says how far it is no oftener than is asked", async () => {
    const said: number[] = [];
    await worked(0, { tell: 12, onDone: (n) => said.push(n) });
    expect(said).toEqual([15, 30]);
  });
});

describe("work written once as steps", () => {
  /** Twenty steps of five milliseconds by `clock`, and what they come to. */
  function* steps(clock: { at: number }): Steps<number> {
    let sum = 0;
    for (let i = 0; i < 20; i++) {
      clock.at += 5;
      sum += i;
      yield;
    }
    return sum;
  }
  const by = (clock: { at: number }, pause: () => Promise<void>, how: Turns = {}): Turns => ({ now: () => clock.at, slice: 11, pause, ...how });

  it("comes to the same at once and in turns, a turn ending at the first step after it is up", async () => {
    expect(atOnce(steps({ at: 0 }))).toBe(190);
    const clock = { at: 0 };
    const ends: number[] = [];
    expect(await stepsInTurns(steps(clock), by(clock, async () => void ends.push(clock.at)))).toBe(190);
    // (15 ms each: the third step is the first past 11)
    expect(ends).toEqual([15, 30, 45, 60, 75, 90]);
  });

  it("is given up between two turns where it is stopped", async () => {
    const clock = { at: 0 };
    let turns = 0;
    expect(await stepsInTurns(steps(clock), by(clock, async () => void turns++, { stopped: () => turns === 2 }))).toBeNull();
    expect(clock.at).toBe(30);
  });
});
