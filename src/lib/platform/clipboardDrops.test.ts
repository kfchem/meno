import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainOnly } from "../../test/plainOnly";
import { RUNS } from "../../test/shellTrace/runs";
import { standInShell, takenAway, type Answers } from "../../test/shellTrace/shell";
import { measured } from "../../testing/timeouts";
import type { Platform } from "./types";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

const PNG = [137, 80, 78, 71];

/** Meno in the app, its shell answering `answers`: the clipboard's functions, and what reached the shell. */
async function inApp(answers: Answers, through: (p: Platform) => Platform = (p) => p) {
  const shell = standInShell(answers);
  const { setPlatform } = await import("./index");
  const { app } = await import("./app");
  setPlatform(through(app()));
  return { shell, c: await import("../clipboard") };
}

const refused = () => {
  throw new Error("refused");
};

describe.each([
  ["as it is", (p: Platform) => p],
  ["held to plain data", plainOnly],
])("the app's clipboard and drops, the platform %s,", (_, through) => {
  it("give a text as text and a picture as its bytes, and nothing where there is none", async () => {
    const answers: Answers = { clipboard_read: { flavor: "png", base64: btoa(String.fromCharCode(...PNG)) }, drag_read: { flavor: "png", base64: btoa(String.fromCharCode(...PNG)) } };
    const { c } = await inApp(answers, through);
    expect(await c.readClipboard(["png"])).toEqual({ flavor: "png", bytes: new Uint8Array(PNG) });
    expect(await c.readDrop(["png"])).toEqual({ flavor: "png", bytes: new Uint8Array(PNG) });
    answers.clipboard_read = { flavor: "smiles", text: "CCO" };
    answers.drag_read = { flavor: "mol" };
    expect(await c.readClipboard(["smiles"])).toEqual({ flavor: "smiles", text: "CCO" });
    expect(await c.readDrop(["mol"])).toEqual({ flavor: "mol", text: "" });
    answers.clipboard_read = answers.drag_read = null;
    expect(await c.readClipboard(["meno"])).toBeNull();
    expect(await c.readDrop(["meno"])).toBeNull();
  });

  it("give the clipboard's files by their names, and the kinds a copy may put there", async () => {
    const { c } = await inApp({ clipboard_file_names: ["a.mol", "b.png"], clipboard_file: ({ index }: { index: number }) => new Uint8Array([index, 7]).buffer, clipboard_takes: ["meno", "png"] }, through);
    const files = await c.clipboardFiles();
    expect(await Promise.all(files.map(async (f) => [f.name, ...new Uint8Array(await f.arrayBuffer())]))).toEqual([["a.mol", 0, 7], ["b.png", 1, 7]]);
    expect(await c.clipboardTakes()).toEqual(new Set(["meno", "png"]));
  });

  it("have, where the shell refuses, every kind to put there, no files and no workspaces opened; a copy or a paste refused is said", async () => {
    const { c } = await inApp({ clipboard_takes: refused, clipboard_file_names: refused, open_workspaces_from: refused, clipboard_write: refused, clipboard_read: refused }, through);
    expect(await c.clipboardTakes()).toBeNull();
    expect(await c.clipboardFiles()).toEqual([]);
    expect(await c.openWorkspacesFrom("drag")).toBe(0);
    await expect(c.writeClipboard([{ flavor: "text", text: "CCO" }])).rejects.toThrow("refused");
    await expect(c.readClipboard(["text"])).rejects.toThrow("refused");
  });

  it.each(["clipboard", "a drag caught by the shell", "a drag the shell does not catch"])(
    "send the shell what is kept of the run in src/test/shellTrace: %s",
    async (name) => {
      const { answers, go } = RUNS[name];
      const { shell } = await inApp(answers!, through);
      await go(shell);
      expect(`${shell.lines.join("\n")}\n`).toBe(readFileSync(new URL(`../../test/shellTrace/traces/${name.replace(/ /g, "-")}.txt`, import.meta.url), "utf8"));
    },
    measured(6_000),
  );

  it("tell where a caught drag goes until that is stopped", async () => {
    const { shell } = await inApp({}, through);
    const { platform } = await import("./index");
    const told: unknown[] = [];
    const stop = platform().drops!.onCaught((d) => told.push(d));
    const settled = () => new Promise((done) => setTimeout(done, 5));
    await settled();
    shell.tell("native-drag", { phase: "over", x: 1, y: 2 });
    await settled();
    stop();
    await settled();
    shell.tell("native-drag", { phase: "drop", x: 3, y: 4 });
    await settled();
    expect(told).toEqual([{ phase: "over", x: 1, y: 2 }]);
  });

  it(
    "ask once for a drag to be caught where the shell refuses it",
    async () => {
      const { shell } = await inApp({ drop_catch: refused, drag_read: null }, through);
      await RUNS["a drag the shell does not catch"].go(shell);
      expect(shell.lines.filter((l) => l.startsWith("drop_"))).toEqual(['drop_catch {"x":10,"y":20,"width":300,"height":200}']);
    },
    measured(6_000),
  );
});

describe.each(["page", "none"] as const)("the clipboard where Meno has no system's (%s)", (which) => {
  const made = async () => (which === "page" ? (await import("./page")).page() : (await import("./none")).none);

  it("keeps what was copied last, and gives the first kind asked for that it holds", async () => {
    // (a whole PNG, of one dot)
    const DOT = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    // (a shell there to be asked: it is not)
    const shell = standInShell();
    // (a page's goes to the browser's clipboard: one that takes what is written, and gives no leave to read - page/clipboard.test.ts has the rest)
    const written = vi.fn(async () => undefined);
    if (which === "page") {
      vi.stubGlobal("ClipboardItem", class {});
      vi.stubGlobal("navigator", { clipboard: { write: written, read: () => Promise.reject(new Error("no leave")) } });
      vi.stubGlobal("window", Object.assign(new EventTarget(), globalThis.window));
    }
    const { setPlatform } = await import("./index");
    setPlatform(await made());
    const c = await import("../clipboard");
    expect(await c.readClipboard(["text"])).toBeNull();
    await c.writeClipboard([{ flavor: "mol", text: "before" }]);
    const items = [{ flavor: "text" as const, text: "CCO" }, { flavor: "png" as const, bytes: DOT }];
    await c.writeClipboard(items);
    items.length = 0;
    expect(await c.readClipboard(["mol", "png", "text"])).toEqual({ flavor: "png", bytes: DOT });
    expect(await c.readClipboard(["mol"])).toBeNull();
    expect(await c.clipboardTakes()).toEqual(which === "page" ? new Set(["meno", "smiles", "text", "html", "png"]) : null);
    expect(written).toHaveBeenCalledTimes(which === "page" ? 2 : 0);
    expect(shell.lines).toEqual([]);
    vi.unstubAllGlobals();
  });

  it("has no files, and nothing comes from other programs but by the page's own drag events", async () => {
    const p = await made();
    expect("files" in p.clipboard).toBe(false);
    expect(p.drops).toBeNull();
    const { setPlatform } = await import("./index");
    setPlatform(p);
    const c = await import("../clipboard");
    expect(await c.clipboardFiles()).toEqual([]);
    expect(await c.openWorkspacesFrom("clipboard")).toBe(0);
    expect(await c.readDrop(["png"])).toBeNull();
  });

  it(
    "routes the page's own drags, and asks for none to be caught",
    async () => {
      const shell = standInShell();
      const { setPlatform } = await import("./index");
      setPlatform(await made());
      await RUNS["a drag the shell does not catch"].go(shell);
      expect(shell.lines.filter((l) => !l.startsWith("#"))).toEqual([]);
      expect(shell.lines.filter((l) => l.startsWith("# the zone: dropped"))).toHaveLength(2);
    },
    measured(6_000),
  );
});
