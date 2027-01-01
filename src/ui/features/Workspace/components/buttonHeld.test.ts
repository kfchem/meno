import { expect, it } from "vitest";
import { buttonHeld } from "./buttonHeld";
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
