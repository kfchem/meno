import { container, type FakeNode } from "../../test/fakeDom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import ConfirmDiscard from "./ConfirmDiscard";
import { QUESTION_ARRIVING_MS } from "../theme/leaving";

// The question mounted into a stand-in document (src/test/fakeDom), its window in front: whether it takes a click, as time goes on.

let root: Root;
let now = 0;
beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  Object.assign(document, { hasFocus: () => true });
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
});

const props = (el: FakeNode) => Object.entries(el).find(([k]) => k.startsWith("__reactProps$"))![1] as Record<string, (e: unknown) => void>;

describe("a question", () => {
  it("takes no click for a moment as it comes, nor as what it asks changes; the same words drawn again change nothing", async () => {
    const at = container();
    root = createRoot(at as unknown as Element);
    const ask = (title: string, message = "Its runs go with it.") => act(async () => root.render(<ConfirmDiscard title={title} message={message} discardLabel="Delete" onCancel={() => {}} onDiscard={() => {}} />));
    const takes = () => {
      let kept = false;
      props(at.all("div")[0]).onClickCapture({ stopPropagation: () => (kept = true), preventDefault: () => {} });
      return !kept;
    };
    await ask("Delete the step?");
    expect(takes()).toBe(false);
    now += QUESTION_ARRIVING_MS + 1;
    expect(takes()).toBe(true);
    await ask("Delete the step?");
    expect(takes()).toBe(true);
    await ask("Delete 2 steps?");
    expect(takes()).toBe(false);
    now += QUESTION_ARRIVING_MS + 1;
    expect(takes()).toBe(true);
    await ask("Delete 2 steps?", "One step is running.");
    expect(takes()).toBe(false);
  });
});
