import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { wayFound, type WorkerClass } from "./workerWays";

type Made = { url: string; asked: unknown[]; ended: boolean };
let made: Made[] = [];
/** What a page does with a worker of an address: starts it, refuses it at once, or says later that it was refused. */
let lets: (url: string) => "starts" | "throws" | "fails";

class Browser {
  onmessage: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  private at: Made;
  constructor(url: URL | string) {
    if (lets(String(url)) === "throws") throw new Error("SecurityError");
    made.push((this.at = { url: String(url), asked: [], ended: false }));
    if (lets(String(url)) === "fails") setTimeout(() => this.onerror?.({}), 0);
  }
  postMessage(q: { id: number }): void {
    this.at.asked.push(q);
    if (lets(this.at.url) === "starts") setTimeout(() => this.onmessage?.({ data: { id: q.id, ok: true } }), 0);
  }
  terminate(): void {
    this.at.ended = true;
  }
}

const AT = "https://files.example/parts/worker.js";
const startedBy = (by: WorkerClass) => new by(new URL(AT), { type: "module" });
let lines: string[] = [];

beforeEach(() => {
  made = [];
  lines = [];
  vi.stubGlobal("Worker", Browser);
  vi.stubGlobal("Blob", class { constructor([text]: string[]) { lines.push(text); } });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:page/1");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("starts a worker from its own address where the page lets it, the one that answered being the first given", async () => {
  lets = () => "starts";
  const start = (await wayFound(startedBy, { batch: [] }))!;
  expect(made).toEqual([{ url: AT, asked: [{ batch: [], id: 0 }], ended: false }]);
  start();
  expect(made).toHaveLength(1);
  start();
  expect(made.map((m) => m.url)).toEqual([AT, AT]);
  expect(lines).toEqual([]);
});

it.each(["throws", "fails"] as const)("starts it from a line of the page's own that imports it, where its address is refused (%s)", async (how) => {
  lets = (url) => (url === AT ? how : "starts");
  const start = (await wayFound(startedBy, { batch: [] }))!;
  start();
  start();
  expect(made.filter((m) => !m.ended).map((m) => m.url)).toEqual(["blob:page/1", "blob:page/1"]);
  // (one line for all of them)
  expect(lines).toEqual([`import "${AT}";`]);
});

it.each(["throws", "fails"] as const)("gives none where the page refuses both (%s), and leaves none running", async (how) => {
  lets = () => how;
  expect(await wayFound(startedBy, { batch: [] })).toBeNull();
  expect(made.every((m) => m.ended)).toBe(true);
});
