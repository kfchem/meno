import { afterEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ read: async () => undefined as unknown }));
vi.mock("./lib/settings/appSettings", () => ({ loadAppSettings: () => settings.read() }));
import { beforeFirstDraw, OPENED_WAIT_MS } from "./startUp";

describe("what the first draw waits for", () => {
  afterEach(() => void vi.useRealTimers());

  it("asks for the files Meno was started with before all else, and gives them", async () => {
    const asked: string[] = [];
    settings.read = async () => void asked.push("settings");
    const opened = await beforeFirstDraw(async () => void asked.push("plugins"), async () => (asked.push("files"), ["/a.pdf"]));
    expect(asked).toEqual(["files", "plugins", "settings"]);
    expect(opened).toEqual(["/a.pdf"]);
  });

  it("waits no longer for them than for the others, the answer there by then; a late one, no longer than the limit", async () => {
    vi.useFakeTimers();
    const after = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
    const took = async (answer: number) => {
      settings.read = () => after(20);
      let opened: string[] | undefined;
      const start = beforeFirstDraw(async () => undefined, () => after(answer).then(() => ["/a.pdf"])).then((o) => (opened = o));
      await vi.runAllTimersAsync();
      await start;
      return opened;
    };
    const times: number[] = [];
    for (const answer of [1, 20 + OPENED_WAIT_MS + 30]) {
      const from = Date.now();
      let at = 0;
      settings.read = () => after(20);
      void beforeFirstDraw(async () => undefined, () => after(answer).then(() => [])).then(() => (at = Date.now() - from));
      await vi.runAllTimersAsync();
      times.push(at);
    }
    expect(times).toEqual([20, 20 + OPENED_WAIT_MS]);
    expect(await took(1)).toEqual(["/a.pdf"]);
    expect(await took(500)).toEqual([]);
  });

  it("starts with none where the app cannot be asked", async () => {
    settings.read = async () => undefined;
    expect(await beforeFirstDraw(async () => undefined, () => Promise.reject(new Error("no app")))).toEqual([]);
  });
});
