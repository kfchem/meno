import { afterEach, expect, it, vi } from "vitest";
import { grammarParser, HERE_MOST_MS } from "./grammars";
import { AGAIN_MS } from "../work/keptWorker";

// A plugin's grammar tried in a worker first: what comes of one that does not come back from there.

/** How the stand-in worker takes each grammar asked, in turn. */
let takes: ({ ms: number } | { error: string })[] = [];
let asked = 0;
class Tried {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: unknown = null;
  onmessageerror: unknown = null;
  postMessage(q: { id: number }) {
    asked++;
    const how = takes.shift()!;
    void Promise.resolve().then(() => this.onmessage?.({ data: { id: q.id, ..."error" in how ? { ok: false, error: how.error } : { ok: true, ...how } } } as MessageEvent));
  }
  terminate() {}
}
const GRAMMAR = "@top T { word+ } @tokens { word { $[a-z]+ } space { @whitespace+ } } @skip { space }";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  asked = 0;
});

it("a grammar not made in time is not tried at once again, and is a while after; one that takes too long to be made on the page never is", async () => {
  vi.stubGlobal("Worker", Tried);
  takes = [{ error: "stopped" }, { ms: 1 }, { ms: HERE_MOST_MS + 1 }];
  expect(await grammarParser(GRAMMAR)).toBeNull();
  expect(await grammarParser(GRAMMAR)).toBeNull();
  expect(asked).toBe(1);
  const later = Date.now() + AGAIN_MS;
  vi.spyOn(Date, "now").mockImplementation(() => later);
  expect(await grammarParser(GRAMMAR)).not.toBeNull();
  expect(asked).toBe(2);
  const slow = `${GRAMMAR} `;
  expect(await grammarParser(slow)).toBeNull();
  vi.mocked(Date.now).mockImplementation(() => later + 10 * AGAIN_MS);
  expect(await grammarParser(slow)).toBeNull();
  expect(asked).toBe(3);
});
