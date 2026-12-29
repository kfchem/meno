import { expect, it } from "vitest";
import { noPageZoom } from "./noPageZoom";

it("keeps a pinch from zooming the page where it hears, leaves a plain turn of the wheel alone, and lets go", () => {
  const where = new EventTarget();
  const turn = (ctrlKey: boolean) => {
    const e = Object.assign(new Event("wheel", { cancelable: true }), { ctrlKey });
    where.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const off = noPageZoom(where);
  expect([turn(true), turn(false)]).toEqual([true, false]);
  off();
  expect(turn(true)).toBe(false);
});
