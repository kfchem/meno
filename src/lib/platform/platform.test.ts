import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import { plainOnly } from "../../test/plainOnly";
import type { Platform } from "./types";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

/** A browser's storage of its own. */
function browserStorage() {
  const held = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v) });
  return held;
}

/** Longer than Settings wait before they are written (appSettings `SAVE_DELAY_MS`). */
const saved = () => new Promise((done) => setTimeout(done, 600));

describe("the platform (docs/ARCHITECTURE.md, The platform)", () => {
  it("is, where no shell has said which it is - a script, a test, a worker - the one that keeps nothing", async () => {
    browserStorage();
    const { platform } = await import("./index");
    const { none } = await import("./none");
    expect(platform()).toBe(none);
    expect(platform().storage).toBeNull();
  });

  it("is the app's in the app: its settings a file in the data folder, written by the app", async () => {
    const held = browserStorage();
    const shell = standInShell({ "plugin:fs|exists": true, "plugin:fs|read_text_file": () => new TextEncoder().encode("{}").buffer });
    await import("./start");
    const { platform } = await import("./index");
    expect(await platform().storage!.read("settings")).toBe("{}");
    await platform().storage!.write("settings", "{ }");
    expect(shell.lines.map((l) => l.split(" ")[0])).toEqual(["plugin:fs|exists", "plugin:fs|read_text_file", "write_app_file"]);
    expect(held.size).toBe(0);
  });

  it("is, in the app with no file there yet, asked for none", async () => {
    const shell = standInShell({ "plugin:fs|exists": false });
    await import("./start");
    const { platform } = await import("./index");
    expect(await platform().storage!.read("settings")).toBeNull();
    expect(shell.lines).toHaveLength(1);
  });

  it("is a browser page's in one: the browser's storage, under the name it had before", async () => {
    const held = browserStorage();
    await import("./start");
    const { platform } = await import("./index");
    expect(await platform().storage!.read("settings")).toBeNull();
    await platform().storage!.write("settings", "{ }");
    expect([...held]).toEqual([["meno.settings", "{ }"]]);
    expect(await platform().storage!.read("settings")).toBe("{ }");
  });

  it("has no storage in a page the browser keeps none for, by its absence or by a refusal", async () => {
    const { page } = await import("./page");
    vi.stubGlobal("localStorage", undefined);
    expect(page().storage).toBeNull();
    vi.unstubAllGlobals();
    const own = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get: () => {
        throw new Error("SecurityError");
      },
    });
    try {
      expect(page().storage).toBeNull();
    } finally {
      if (own) Object.defineProperty(globalThis, "localStorage", own);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it("has the same parts in each shell", async () => {
    const [{ app }, { page }, { none }] = [await import("./app"), await import("./page"), await import("./none")];
    expect(Object.keys(page())).toEqual(Object.keys(app()));
    expect(Object.keys(none)).toEqual(Object.keys(app()));
  });

  it("answers no call at once: what is known without one is this computer alone, for plugins", async () => {
    standInShell();
    const parts = [(await import("./app")).app(), (await import("./page")).page(), (await import("./none")).none].flatMap((p) => Object.entries(p));
    const known = parts.flatMap(([part, of]) => Object.entries(of ?? {}).flatMap(([name, is]) => (typeof is === "function" ? [] : [`${part}.${name}`])));
    expect(known).toEqual(["plugins.computer"]);
  });

  it("is said by the page's entry before the app is loaded and Settings are read", () => {
    const main = readFileSync(new URL("../../main.tsx", import.meta.url), "utf8");
    const at = main.indexOf('import "./lib/platform/start";');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(main.indexOf('import App from "./App";'));
    expect(at).toBeLessThan(main.indexOf('from "./startUp";'));
  });
});

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("Settings, the platform %s,", (_, through) => {
  it("are read and written through the platform alone, never past it", async () => {
    // (the app's shell and the browser's storage both there to be written to, and the platform another)
    const held = browserStorage();
    const shell = standInShell({ "plugin:fs|exists": true, "plugin:fs|read_text_file": () => new TextEncoder().encode("{}").buffer });
    const { setPlatform } = await import("./index");
    const { none } = await import("./none");
    const asked: string[] = [];
    const storage: Platform["storage"] = {
      read: async (key) => (asked.push(`read ${key}`), '{ "format": 1, "pictures": { "dpi": 300 } }'),
      write: async (key, text) => void asked.push(`write ${key} ${text}`),
    };
    setPlatform(through({ ...none, storage }));
    const { loadAppSettings, useAppSettings } = await import("../settings/appSettings");
    await loadAppSettings();
    expect(useAppSettings.getState().pictures).toEqual({ dpi: 300 });
    useAppSettings.getState().setPictures({ dpi: 1200 });
    await saved();
    expect(asked).toEqual(["read settings", 'write settings {\n  "format": 1,\n  "pictures": {\n    "dpi": 1200\n  }\n}\n']);
    expect(shell.lines).toEqual([]);
    expect(held.size).toBe(0);
  });

  it("are kept by the app and by a page, and read again", async () => {
    browserStorage();
    let file = "{}";
    standInShell({ "plugin:fs|exists": true, "plugin:fs|read_text_file": () => new TextEncoder().encode(file).buffer, write_app_file: (b: Uint8Array) => ((file = new TextDecoder().decode(b)), null) });
    const { app } = await import("./app");
    const { page } = await import("./page");
    for (const p of [through(app()), through(page())]) {
      await p.storage!.write("settings", '{ "a": "\u03b1" }\n');
      expect(await p.storage!.read("settings")).toBe('{ "a": "\u03b1" }\n');
    }
    expect(file).toBe('{ "a": "\u03b1" }\n');
  });

  it("are the defaults, and changed for as long as Meno runs, where nothing is kept", async () => {
    const { loadAppSettings, useAppSettings, DEFAULT_APP_SETTINGS } = await import("../settings/appSettings");
    await loadAppSettings();
    expect(useAppSettings.getState()).toMatchObject({ ...DEFAULT_APP_SETTINGS, loaded: true, error: null });
    useAppSettings.getState().setPictures({ dpi: 300 });
    await saved();
    expect(useAppSettings.getState()).toMatchObject({ pictures: { dpi: 300 }, error: null });
  });

  it("say so where they could not be written", async () => {
    const { setPlatform } = await import("./index");
    const { none } = await import("./none");
    setPlatform(through({ ...none, storage: { read: async () => null, write: () => Promise.reject(new Error("full")) } }));
    const { useAppSettings } = await import("../settings/appSettings");
    useAppSettings.getState().setPictures({ dpi: 300 });
    await saved();
    expect(useAppSettings.getState().error).toBe("Settings could not be saved: Error: full");
  });
});
