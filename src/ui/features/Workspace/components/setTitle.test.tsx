import { afterEach, expect, it, vi } from "vitest";
import { Suspense } from "react";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { mountedOn } from "./pageMounted.fixture";
import Workflow2D from "./Workflow2D";

// A set's name and count stand inside its frame, cut where it is narrow; the page's tip over them has them all.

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

/** What the page's tips are told to say. */
const tips = vi.hoisted(() => [] as string[]);
vi.mock("./PageTip", () => ({ default: ({ at }: { at: { text: string } | null }) => (at && tips.push(at.text), null) }));

afterEach(() => vi.unstubAllGlobals());

const NAME = "Esters of the second series, methyl to butyl";
/** The page's words, and its tips', with a set `wide` page units wide under the pointer. */
async function said(wide: number): Promise<{ words: string[]; tips: string[] }> {
  set.length = tips.length = 0;
  const page = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Suspense fallback={null}>
        <Workflow2D />
      </Suspense>
    </DrawnLayoutProvider>
  ));
  await page.does(() => page.store.setState((s) => ({ ...s, sets: [{ id: 1, name: NAME, x0: 0, x1: wide, y0: -8, y1: 0 }], hoveredSet: 1 })));
  await page.unmount();
  return { words: set.flat(), tips: [...tips] };
}

it("is cut inside a narrow frame, and told whole in the tip while the pointer is on it; whole in a wide one, with no tip", async () => {
  const narrow = await said(8);
  expect(narrow.words.some((t) => /^Esters.*\u2026$/.test(t))).toBe(true);
  expect(narrow.words).not.toContain(NAME);
  expect(narrow.tips[narrow.tips.length - 1]).toBe(`${NAME} \u00b7 Empty`);
  const wide = await said(60);
  expect(wide.words).toContain(NAME);
  expect(wide.tips).toEqual([]);
});
