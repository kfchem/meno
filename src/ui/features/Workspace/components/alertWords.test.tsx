import { container, FakeNode } from "../../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MotionGlobalConfig } from "motion/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CleanUpRefused } from "../chem/cleanUpSaid";
import { AlertWords } from "./AlertWords";

// What Clean-up left as drawn of many structures is one line over the canvas, and each of them, with why, once it is opened.
MotionGlobalConfig.skipAnimations = true;
Object.assign(FakeNode.prototype, { getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
let root: Root | null = null;
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  vi.unstubAllGlobals();
});

async function shown(text: string) {
  const at = container();
  const on = (root = createRoot(at as unknown as Element));
  const say = (words: string) => act(async () => on.render(<AlertWords text={words} />));
  await say(text);
  const button = () => at.all("button")[0];
  const pressed = () => (Object.entries(button()).find(([k]) => k.startsWith("__reactProps$"))![1] as { onClick: (e: unknown) => void }).onClick({ stopPropagation: () => undefined });
  return { at, say, button, press: () => act(async () => pressed()), open: () => button().getAttribute("aria-expanded"), items: () => at.all("li").map((li) => li.textContent) };
}
const refused = (n: number) => new CleanUpRefused(Array.from({ length: n }, (_, i) => ({ formula: `C${i + 4}H10`, why: "it would put one atom on another, so nothing was moved" })), 108).message;

describe("words over the canvas", () => {
  it("of several structures say how many in one line, and each with why once opened", async () => {
    const { at, press, items, open } = await shown(refused(3));
    expect(at.textContent).toBe("Clean-up left 3 of 108 structures as drawn");
    expect(items()).toEqual([]);
    expect(open()).toBe("false");
    await press();
    expect(open()).toBe("true");
    expect(items()).toEqual([4, 5, 6].map((c) => `C${c}H10: it would put one atom on another, so it was left as it is${c === 6 ? "." : ""}`));
    await press();
    expect(open()).toBe("false");
  });

  it("said in the place of others that were open begin shut", async () => {
    const { say, press, open } = await shown(refused(3));
    await press();
    await say(refused(2));
    expect(open()).toBe("false");
  });

  it("of one thing are said whole", async () => {
    const words = "Clean-up left C6H12Si as drawn: it would put one atom on another - so it was left.";
    const { at, button } = await shown(words);
    expect(at.textContent).toBe(words);
    expect(button()).toBeUndefined();
  });
});
