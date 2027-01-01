import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { followPress } from "./followPress";

// A press on a conversation's tab, edge or thumb, followed by the window's own events: lost - the pointer taken away, the window left -
// it is over, and neither a move nor a button coming up after that is its own.

const was = (globalThis as { window?: unknown }).window;
let win: EventTarget;
beforeEach(() => void ((globalThis as { window?: unknown }).window = win = new EventTarget()));
afterEach(() => void ((globalThis as { window?: unknown }).window = was));

const fire = (type: string, x = 0, y = 0) => void win.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y }));

/** A press at (100, 100), the page a tenth of the screen; what it was told of, in order. */
function followed() {
  const told: string[] = [];
  followPress({ x: 100, y: 100 }, (e) => ({ x: e.clientX / 10, y: e.clientY / 10 }), {
    move: (at) => void told.push(`move ${at.x} ${at.y}`),
    end: (moved) => void told.push(moved ? "end" : "click"),
    lost: () => void told.push("lost"),
  });
  return told;
}

describe("a press followed (followPress)", () => {
  it("within a click's reach it is a click, told of no move", () => {
    const told = followed();
    fire("pointermove", 103, 100);
    fire("pointerup", 103, 100);
    expect(told).toEqual(["click"]);
  });

  it("past it, each move is told, back within it too, and its end is no click", () => {
    const told = followed();
    fire("pointermove", 120, 100);
    fire("pointermove", 101, 100);
    fire("pointerup", 101, 100);
    expect(told).toEqual(["move 12 10", "move 10.1 10", "end"]);
  });

  for (const how of ["pointercancel", "blur"]) {
    it(`lost by ${how}: told once, and nothing after it - no move, no click`, () => {
      const told = followed();
      fire(how);
      fire("pointermove", 200, 100);
      fire("pointerup", 100, 100);
      fire(how);
      expect(told).toEqual(["lost"]);
    });
  }
});
