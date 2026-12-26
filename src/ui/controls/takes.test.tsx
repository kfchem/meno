import { container, FakeNode } from "../../test/fakeDom";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import CornersCard from "../features/Workspace/CornersCard";
import NumberField from "./NumberField";
import { takesSaid } from "./number";

// What a number field takes, said under it as long as its edge says that it refused what was typed (docs/LOOK.md, Controls).

MotionGlobalConfig.skipAnimations = true;
Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
const roots: Root[] = [];
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  Object.assign(window, { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: never) => clearTimeout(t), innerWidth: 800, innerHeight: 600 });
});
afterEach(async () => {
  for (const r of roots.splice(0)) await act(async () => r.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Handlers = { onChange: (e: unknown) => void; onKeyDown: (e: unknown) => void };
const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Handlers;
async function mounted(what: React.ReactElement) {
  const at = container();
  const root = createRoot(at as unknown as Element);
  roots.push(root);
  await act(async () => root.render(what));
  const field = () => at.all("input")[0];
  return {
    type: (text: string) => act(async () => props(field()).onChange({ target: { value: text } })),
    enter: () => act(async () => props(field()).onKeyDown({ key: "Enter" })),
    red: () => /border-accel-accent/.test(String(field().getAttribute("class"))),
    said: () => (document.body as unknown as FakeNode).all("div").filter((d) => d.getAttribute("role") === "status").map((d) => d.textContent),
  };
}

describe("a number field that refuses", () => {
  it("says what it takes under it, in one short line, as long as its edge is red", async () => {
    vi.useFakeTimers();
    const set: number[] = [];
    const f = await mounted(<NumberField label="Passes" value={3} min={1} max={100} whole onChange={(n) => set.push(n)} />);
    expect(f.said()).toEqual([]);
    await f.type("300");
    expect([f.red(), f.said()]).toEqual([false, []]);
    await f.enter();
    expect([f.red(), f.said(), set]).toEqual([true, ["A whole number from 1 to 100"], []]);
    await act(async () => void vi.advanceTimersByTime(1600));
    expect([f.red(), f.said()]).toEqual([false, []]);
  });

  it("says nothing of a number it takes, and goes as another is typed", async () => {
    const f = await mounted(<NumberField label="Passes" value={3} min={1} max={100} onChange={() => undefined} />);
    await f.type("30");
    await f.enter();
    expect(f.said()).toEqual([]);
    await f.type("0");
    await f.enter();
    expect(f.said()).toEqual(["From 1 to 100"]);
    await f.type("5");
    expect([f.red(), f.said()]).toEqual([false, []]);
  });

  it("says so wherever a number is typed: a corner's radius past the most it can be", async () => {
    const f = await mounted(<CornersCard now={0} most={12.3} rounded={4} onCorners={() => undefined} x={0} y={0} within={{ width: 800, height: 600 }} onClose={() => undefined} />);
    expect([f.red(), f.said()]).toEqual([false, []]);
    await f.type("50");
    expect([f.red(), f.said()]).toEqual([true, ["From 0 to 12.3"]]);
    await f.type("5");
    expect([f.red(), f.said()]).toEqual([false, []]);
  });

  it("has a line for every number's red edge in the app", () => {
    const files = readdirSync("src/ui", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !f.includes(".test."));
    const red = files.filter((f) => {
      const text = readFileSync(`src/ui/${f}`, "utf8");
      return /inputMode="(numeric|decimal)"/.test(text) && /className=[^\n]*border-accel-accent|\? "border-accel-accent"/.test(text);
    });
    expect(red.length).toBeGreaterThan(4);
    expect(red.filter((f) => !readFileSync(`src/ui/${f}`, "utf8").includes("<Takes "))).toEqual([]);
  });

  it("says that it takes a number where it takes any", () => {
    expect([takesSaid({}), takesSaid({ min: 0 }), takesSaid({ max: 5 }), takesSaid({ min: 1, whole: true })]).toEqual(["A number", "At least 0", "At most 5", "A whole number, at least 1"]);
  });
});
