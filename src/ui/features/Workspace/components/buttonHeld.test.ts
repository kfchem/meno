import { expect, it, vi } from "vitest";
import { buttonHeld, colourGiven } from "./buttonHeld";
import { heard, pressHeld } from "./pressHeld";

it("whether a button is held is one thing, as the last event says, and none is once the window has lost the front", () => {
  const both = () => [buttonHeld(), pressHeld()];
  heard({ type: "pointerdown", buttons: 1 });
  expect(both()).toEqual([true, true]);
  heard({ type: "keydown" });
  expect(both()).toEqual([true, true]);
  heard({ type: "pointerup", buttons: 0 });
  expect(both()).toEqual([false, false]);
  heard({ type: "pointerdown", buttons: 2 });
  heard({ type: "blur" });
  expect(both()).toEqual([false, false]);
});

it("a colour the system's chooser gives is followed as a drag is, no button held, till the page is drawn with it", () => {
  const frames: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => frames.push(f));
  const frame = () => frames.splice(0).forEach((f) => f());
  const given = (type: string) => colourGiven({ composedPath: () => [{ type }] } as unknown as Event);
  given("text");
  expect(pressHeld()).toBe(false);
  given("color");
  expect([pressHeld(), buttonHeld()]).toEqual([true, false]);
  frame();
  // (another before the first is let go: held on for that one)
  given("color");
  frame();
  expect(pressHeld()).toBe(true);
  frame();
  expect(pressHeld()).toBe(false);
  vi.unstubAllGlobals();
});
