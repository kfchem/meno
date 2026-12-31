import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Suspense } from "react";
import { DURATION } from "../../../theme/motion";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { mountedOn } from "./pageMounted.fixture";
import Workflow2D from "./Workflow2D";

// A step's card on the page, shut, goes over to what it says next frame by frame (pageGl/cardWay), and is then drawn no more.

type Said = { key: string; text: string; opacity?: number };
/** What each layer of the page's words was given last. */
const layers = vi.hoisted(() => new Map<object, readonly { key: string; text: string; opacity?: number }[]>());
vi.mock("../pageGl/textLayer", async () => {
  const THREE = await import("three");
  class TextLayer {
    readonly root = new THREE.Group();
    set(items: readonly Said[]) {
      layers.set(this, items);
    }
    setting() {
      return false;
    }
    onSynced() {
      return () => undefined;
    }
    dispose() {
      layers.delete(this);
    }
  }
  return { TextLayer };
});

let now = 0;
let asked: (() => void)[] = [];
beforeEach(() => {
  now = 1000;
  asked = [];
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** How strong `words` are drawn on the page, all that say them together. */
const strength = (words: string) => [...layers.values()].reduce((s, l) => s + l.filter((t) => t.text === words).reduce((sum, t) => sum + (t.opacity ?? 1), 0), 0);

it("has its state's words go as the next ones come, the same share in every frame, and asks for no frame once it is there", async () => {
  const page = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Suspense fallback={null}>
        <Workflow2D />
      </Suspense>
    </DrawnLayoutProvider>
  ));
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => asked.push(f));
  const next = async () => {
    now += 1000 / 60;
    const due = asked;
    asked = [];
    await page.does(() => due.forEach((f) => f()));
  };
  const st = page.store;
  let id = 0;
  await page.does(() => void (id = st.getState().addStep("duplicates", "meno", 0, 0)));
  for (let k = 0; k < 40 && asked.length; k++) await next();
  expect(asked).toEqual([]);
  const state = [...layers.values()].flat().find((t) => t.key === `step:${id}:state:0`)!.text;
  expect(strength(state)).toBeCloseTo(1, 6);
  await page.does(() => st.setState((s) => ({ ...s, menoWorking: { [id]: { since: Date.now(), total: 0, done: 0 } } })));
  const seen = [strength(state)];
  for (let k = 0; k < 60 && asked.length; k++) {
    await next();
    seen.push(strength(state));
  }
  expect(seen[0]).toBeGreaterThan(0.85);
  const share = 1 / 60 / DURATION.base;
  for (let k = 1; k < seen.length; k++) expect(seen[k - 1] - seen[k]).toBeLessThan(share + 1e-6);
  expect(seen[seen.length - 1]).toBe(0);
  expect(asked).toEqual([]);
  await page.unmount();
});
