import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { storage } from "../platform/page/storage";
import { closeGuide, shownStep } from "./guide";
import { showStepsOnce } from "./once";

/** A browser's storage; one that is full, or lets nothing be read, refuses. */
const browsers = (refuses?: "getItem" | "setItem") => {
  const kept = new Map<string, string>();
  const refused = () => {
    throw new DOMException("refused", "QuotaExceededError");
  };
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), ...(refuses && { [refuses]: refused }) });
  return kept;
};

beforeEach(closeGuide);
afterEach(() => vi.unstubAllGlobals());

it("shows the first steps once in a site, and keeps that alone", async () => {
  const kept = browsers();
  await showStepsOnce(storage());
  expect(shownStep()).toMatchObject({ at: 0, of: 4 });
  expect([...kept]).toEqual([["meno.first-steps", "seen"]]);
  closeGuide();
  await showStepsOnce(storage());
  expect(shownStep()).toBeNull();
  expect(kept.size).toBe(1);
});

it.each([["there is no storage", undefined], ["nothing can be read", "getItem"], ["nothing can be written", "setItem"]] as const)("shows none, and fails at nothing, where %s", async (_, refuses) => {
  if (refuses) browsers(refuses);
  else vi.stubGlobal("localStorage", undefined);
  await showStepsOnce(storage());
  expect(shownStep()).toBeNull();
});
