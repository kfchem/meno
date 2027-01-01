import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { measured } from "../../testing/timeouts";
import { RUNS } from "./runs";
import { recorded, said, standInShell, takenAway } from "./shell";

const fileOf = (run: string) => `${run.replace(/[ ,]+/g, "-")}.txt`;

beforeEach(() => vi.resetModules());
afterEach(takenAway);

describe("what reaches the desktop shell (README.md)", () => {
  it.each(Object.keys(RUNS))(
    "is, to the byte and in order, what is kept in traces/: %s",
    async (name) => {
      const { answers, go } = RUNS[name];
      const shell = standInShell(answers);
      // (the app's platform, as lib/platform/start has it, what goes through its one way to the shell written down there too)
      const through: string[] = [];
      const { setPlatform } = await import("../../lib/platform");
      const { app } = await import("../../lib/platform/app");
      const { desktop } = await import("../../lib/platform/app/transport");
      setPlatform(app(recorded(desktop, through)));
      await go(shell);
      expect(shell.lines.some((l) => !l.startsWith("#"))).toBe(true);
      await expect(`${shell.lines.join("\n")}\n`).toMatchFileSnapshot(`./traces/${fileOf(name)}`);
      // the platform's own part of it: Meno's commands, none of them sent past its one way, and none of a package's own sent by name
      const calls = through.filter((l) => !/^(listen|tell) /.test(l));
      expect(calls.filter((l) => l.startsWith("plugin:"))).toEqual([]);
      const names = new Set(calls.map((l) => l.split(" ")[0]));
      expect(shell.lines.filter((l) => names.has(l.split(" ")[0]))).toEqual(calls);
      if (through.length || existsSync(new URL(`./traces/platform/${fileOf(name)}`, import.meta.url))) await expect(`${through.join("\n")}\n`).toMatchFileSnapshot(`./traces/platform/${fileOf(name)}`);
    },
    // (each run loads the modules it goes through afresh, the workspace's among them)
    measured(6_000),
  );
});

describe("the stand-in shell", () => {
  it("writes down each command, its arguments and its headers, in the order they came, and answers it", async () => {
    const shell = standInShell({ two: (a: { n: number }) => a.n * 2, one: "1" });
    expect(await invoke("one")).toBe("1");
    expect(await invoke("two", { n: 4 })).toBe(8);
    expect(await invoke("three", new Uint8Array([104, 105]), { headers: { a: "b" } })).toBeNull();
    expect(shell.lines).toEqual(["one {}", 'two {"n":4}', 'three {"bytes":2,"text":"hi"} {"headers":{"a":"b"}}']);
  });

  it("tells one trace from another by a byte, an argument, a header or an order", async () => {
    const lines = async (...calls: Parameters<typeof invoke>[]) => {
      const shell = standInShell();
      for (const c of calls) await invoke(...c);
      return shell.lines.join("\n");
    };
    const as = await lines(["a", { x: 1 }], ["b", new Uint8Array([0, 1])]);
    expect(await lines(["a", { x: 1 }], ["b", new Uint8Array([0, 1])])).toBe(as);
    expect(await lines(["a", { x: 1 }], ["b", new Uint8Array([0, 2])])).not.toBe(as);
    expect(await lines(["a", { x: 2 }], ["b", new Uint8Array([0, 1])])).not.toBe(as);
    expect(await lines(["a", { x: 1 }], ["b", new Uint8Array([0, 1]), { headers: { h: "1" } }])).not.toBe(as);
    expect(await lines(["b", new Uint8Array([0, 1])], ["a", { x: 1 }])).not.toBe(as);
  });

  it("says long bytes, and those that are no text, by their length and SHA-256", () => {
    expect(said({ a: new Uint8Array([0]) })).toBe('{"a":{"bytes":1,"sha256":"6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d"}}');
    expect(JSON.parse(said(new Uint8Array(5000).fill(65)))).toMatchObject({ bytes: 5000, sha256: expect.any(String) });
  });

  it("reads the fixed moment the same in every time zone, and gives the machine's own clock back", () => {
    const own = Object.getOwnPropertyNames(Date.prototype).length;
    standInShell();
    const now = new Date();
    expect([now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getTimezoneOffset()]).toEqual([2020, 0, 1, 0, 0, 0]);
    // a moment in the middle of a year, where zones that change their clocks differ from themselves in January
    const july = new Date(Date.UTC(2020, 6, 1, 13, 30));
    expect([july.getDate(), july.getHours(), july.getMinutes(), july.getDay()]).toEqual([1, 13, 30, july.getUTCDay()]);
    takenAway();
    expect(Object.getOwnPropertyNames(Date.prototype).length).toBe(own);
    expect(new Date(2020, 0, 1, 5).getHours()).toBe(5);
  });

  it("tells an event to who listens for it, and to nobody who has stopped", async () => {
    const shell = standInShell();
    const heard: unknown[] = [];
    const stop = await listen("came", (e) => heard.push(e.payload));
    shell.tell("came", 1);
    stop();
    shell.tell("came", 2);
    expect(heard).toEqual([1]);
  });
});
