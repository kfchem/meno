import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Suspense } from "react";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { mountedOn } from "./pageMounted.fixture";
import Workflow2D from "./Workflow2D";

// A running step's clock goes on by the second on its card, by one timer, and draws nothing but its own line.

/** Every set of words given to WebGL, in the order given. */
const set = vi.hoisted(() => [] as string[][]);
vi.mock("../pageGl/textLayer", async () => {
  const THREE = await import("three");
  class TextLayer {
    readonly root = new THREE.Group();
    set(items: readonly { text: string }[]) {
      set.push(items.map((t) => t.text));
    }
    setting() {
      return false;
    }
    onSynced() {
      return () => undefined;
    }
    dispose() {}
  }
  return { TextLayer };
});

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("goes on by the second while its step runs, its line alone drawn, and no timer is left once nothing runs", async () => {
  const page = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Suspense fallback={null}>
        <Workflow2D />
      </Suspense>
    </DrawnLayoutProvider>
  ));
  const st = page.store;
  let id = 0;
  await page.does(() => void (id = st.getState().addStep("duplicates", "meno", 0, 0)));
  const idle = vi.getTimerCount();
  await page.does(() => st.setState((s) => ({ ...s, menoWorking: { [id]: { since: Date.now(), total: 0, done: 0 } } })));
  expect(set.flat().filter((t) => t.startsWith("Running")).pop()).toBe("Running 0:00");
  expect(vi.getTimerCount()).toBe(idle + 1);
  set.length = 0;
  for (let s = 0; s < 14; s++) await page.does(() => void vi.advanceTimersByTime(1000));
  expect(set).toEqual(Array.from({ length: 14 }, (_, s) => [`Running 0:${String(s + 1).padStart(2, "0")}`]));
  await page.does(() => st.setState((s) => ({ ...s, menoWorking: {} })));
  expect(vi.getTimerCount()).toBe(idle);
  await page.unmount();
});
