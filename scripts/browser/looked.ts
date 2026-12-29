/**
 * A page given to be looked at, walked over in a browser without a window (README.md): the app's own page, whole, on a document that holds
 * one of every kind of thing (page/looked.tsx). On each kind: every entry of its menu is pressed, every key is sent with the thing
 * selected and the pointer on it, and it is dragged; and words, a structure and files are pasted and dropped as the browser gives them.
 * After each, what was given is as it was, to the byte; nothing was thrown; no notice is on the page.
 * Built as in development, where the document's guard throws and names what it refuses (lib/doc/document `keepGiven`).
 *
 *   npm run browser-looked                   # the walk, a line for each kind
 *   npm run browser-looked -- "a set"        # over one kind, or those named, alone
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { browserOptions, foundBrowser, NO_BROWSER, withBrowserPage, type Page } from "../figure/still/browser";
import type { LookedDoor } from "./page/looked";
import { errorsHeard, served, until } from "./served";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const REPORT = join(ROOT, ".cache", "browser-looked");
const PAGE = "scripts/browser/page/looked.html";

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

type Key = { name: string; key: string; code: string; vk: number; modifiers: number; text?: string };
const [ALT, CTRL, META, SHIFT] = [1, 2, 4, 8];

/** Every key there is on a keyboard Meno might know: alone, with Shift, with the command key and with both; the letters with Alt too. */
function everyKey(mac: boolean): Key[] {
  const MOD = mac ? META : CTRL;
  const letters = [..."abcdefghijklmnopqrstuvwxyz"].map((c) => ({ key: c, code: `Key${c.toUpperCase()}`, vk: c.toUpperCase().charCodeAt(0), typed: true }));
  const digits = [..."0123456789"].map((c) => ({ key: c, code: `Digit${c}`, vk: c.charCodeAt(0), typed: true }));
  const signs = ([["+", "Equal", 187], ["=", "Equal", 187], ["-", "Minus", 189], [".", "Period", 190], [",", "Comma", 188], ["/", "Slash", 191], ["\\", "Backslash", 220], ["[", "BracketLeft", 219], ["]", "BracketRight", 221], ["*", "Digit8", 56], ["#", "Digit3", 51], [" ", "Space", 32]] as const).map(([key, code, vk]) => ({ key, code, vk, typed: true }));
  const named = ([["Enter", 13], ["Tab", 9], ["Backspace", 8], ["Delete", 46], ["ArrowLeft", 37], ["ArrowUp", 38], ["ArrowRight", 39], ["ArrowDown", 40], ["PageUp", 33], ["PageDown", 34], ["Home", 36], ["End", 35], ["F2", 113], ["F5", 116], ["Escape", 27]] as const).map(([key, vk]) => ({ key, code: key, vk, typed: false }));
  const all = [...letters, ...digits, ...signs, ...named];
  const held = (modifiers: number, said: string, of: typeof all): Key[] =>
    of.map(({ key, code, vk, typed }) => {
      const shown = modifiers & SHIFT && /^[a-z]$/.test(key) ? key.toUpperCase() : key;
      return { name: `${said}${key === " " ? "Space" : key}`, key: shown, code, vk, modifiers, ...(typed && !(modifiers & (MOD | ALT)) ? { text: shown } : {}) };
    });
  return [...held(0, "", all), ...held(SHIFT, "Shift+", all), ...held(MOD, "Mod+", all), ...held(MOD | SHIFT, "Mod+Shift+", all), ...held(ALT, "Alt+", [...letters, ...named])];
}

/** What the walk found that should not be: where, and what. */
type Found = { where: string; what: string };

async function walked(page: Page, url: string, errors: string[], found: Found[]): Promise<void> {
  await errorsHeard(page, errors);
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  // (the browser's clipboard is given it, as a visitor's own press on Copy is)
  await page.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await page.send("Page.navigate", { url });
  const ask = <K extends keyof LookedDoor>(name: K, ...given: Parameters<LookedDoor[K]>) => page.evaluate<ReturnType<LookedDoor[K]>>(`window.looked.${name}(${given.map((g) => JSON.stringify(g) ?? "undefined").join(",")}) ?? null`);
  await until("the page to draw its canvas", async () => !!(await ask("kinds")));
  await pause(1500);
  await ask("settled");

  const mac = await page.evaluate<boolean>("navigator.platform.startsWith('Mac')");
  const press = async (k: Key) => {
    const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, modifiers: k.modifiers };
    await page.send("Input.dispatchKeyEvent", { type: k.text ? "keyDown" : "rawKeyDown", ...base, ...(k.text ? { text: k.text } : {}) });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  };
  const escape = () => press({ name: "Escape", key: "Escape", code: "Escape", vk: 27, modifiers: 0 });
  const mouse = (type: string, at: { x: number; y: number }, more: object = {}) => page.send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, ...more });
  const click = async (at: { x: number; y: number }, button: "left" | "right" = "left") => {
    await mouse("mouseMoved", { x: at.x - 1, y: at.y });
    await mouse("mouseMoved", at);
    await pause(60);
    await mouse("mousePressed", at, { button, buttons: button === "left" ? 1 : 2, clickCount: 1 });
    await mouse("mouseReleased", at, { button, clickCount: 1 });
    await pause(80);
  };

  /** The pointer pressed at `from` and taken 80 pixels right and 40 down. */
  const drag = async (from: { x: number; y: number }) => {
    await mouse("mouseMoved", from);
    await mouse("mousePressed", from, { button: "left", buttons: 1, clickCount: 1 });
    for (let k = 1; k <= 8; k++) await mouse("mouseMoved", { x: from.x + 10 * k, y: from.y + 5 * k }, { button: "left", buttons: 1 });
    await mouse("mouseReleased", { x: from.x + 80, y: from.y + 40 }, { button: "left", clickCount: 1 });
    await pause(100);
  };

  /** Begun anew: nothing selected or open, the page as it first stood. */
  const fresh = async () => {
    for (let k = 0; k < 3; k++) await escape();
    await ask("fresh");
    // (till the view has begun to go to all of the page, and come to rest)
    await pause(400);
    let [was, now] = ["", ""];
    do {
      await pause(200);
      [was, now] = [now, JSON.stringify(await ask("view"))];
    } while (now !== was);
    await pause(100);
  };
  let heard = errors.length;
  const seen = new Set<string>();
  /** What was given still as it was, nothing thrown, no notice; said once for each place and thing. */
  const holds = async (where: string) => {
    const said = (what: string) => {
      const line = `${where}: ${what}`;
      if (seen.has(line)) return;
      seen.add(line);
      found.push({ where, what });
    };
    const { changed, notices, more, selected } = await ask("now");
    if (changed.length) said(`changed ${changed.join(", ")}`);
    // (a copy's own word of what its picture leaves out is the app's, on any page)
    for (const n of notices) if (!n.startsWith("Not in the copied picture")) said(`notice "${n}"`);
    for (; heard < errors.length; heard++) said(errors[heard].slice(0, 400));
    return { more, selected };
  };

  const keys = everyKey(mac);
  const lines = { push: (line: string) => console.log(line) };
  await fresh();
  await ask("bare");
  const bare = new Set(await ask("words"));
  /** The words on the page that were not there as it was given. */
  const newWords = async () => [...new Set((await ask("words")).filter((w) => !bare.has(w)))];

  for (const kind of (await ask("kinds"))!.filter((k) => !process.argv[2] || process.argv.slice(2).includes(k))) {
    await fresh();
    const at = await ask("at", kind);
    await click(at);
    const selected = await ask("selected");
    if (!selected.length && !["the empty page", "a molecule in 3D, off its atoms"].includes(kind)) found.push({ where: `${kind}, clicked`, what: "nothing is selected: the walk is not on it" });
    await holds(`${kind}, clicked`);
    // its menu, each entry pressed on a menu opened anew
    await click(at, "right");
    await pause(250);
    const entries = (await ask("menu")).map((e) => e.name);
    for (const [i, name] of entries.entries()) {
      await fresh();
      const again = await ask("at", kind);
      await click(again);
      await click(again, "right");
      await pause(250);
      const entry = (await ask("menu"))[i];
      if (entry?.name !== name) {
        found.push({ where: `${kind}, ${name}`, what: `not there again: ${entry?.name ?? "no menu"}` });
        continue;
      }
      await click(entry);
      await pause(350);
      await holds(`${kind}, ${name}`);
      const words = await newWords();
      if (words.length) lines.push(`  ${kind}, ${name}: on the page ${JSON.stringify(words.slice(0, 12))}`);
    }
    // every key, the thing selected and the pointer on it
    await fresh();
    const here = await ask("at", kind);
    await click(here);
    const said = new Set<string>();
    for (const k of keys) {
      await press(k);
      const now = await holds(`${kind}, key ${k.name}`);
      if (now.more || (selected.length && !now.selected)) {
        // (each said once for a kind: a line that stays on the page a while is no key's after it)
        const words = now.more ? (await newWords()).filter((w) => !said.has(w)) : [];
        words.forEach((w) => said.add(w));
        if (!words.length && (!selected.length || now.selected)) continue;
        if (words.length) lines.push(`  ${kind}, key ${k.name}: on the page ${JSON.stringify(words.slice(0, 8))}`);
        await fresh();
        await click(await ask("at", kind));
      }
    }
    await pause(400);
    await holds(`${kind}, after all the keys`);
    // a drag of it
    await fresh();
    const from = await ask("at", kind);
    const view = await ask("view");
    await drag(from);
    await holds(`${kind}, dragged`);
    const moved = (await ask("view")).some((v, i) => Math.abs(v - view[i]) > 1e-6);
    lines.push(`${kind} | click selects ${selected.join(", ") || "nothing"} | menu ${entries.length}: ${entries.join(", ") || "none"} | keys ${keys.length} | a drag moves ${moved ? "the view" : "not the view"}`);
  }

  // what is laid over the page with a drag of its own keeps it: the chip that goes through frames, and the column a text is read in
  await fresh();
  for (const what of ["the frames' chip", "the column"]) {
    if (what === "the column") {
      await ask("read");
      await pause(900);
    }
    const from = what === "the column" ? await ask("written", "notes.txt") : await ask("at", what);
    // (pressed, the chip opens to its bars, one a frame)
    if (from && what !== "the column") {
      await click(from);
      await pause(700);
    }
    if (!from) {
      found.push({ where: what, what: "not on the page" });
      continue;
    }
    const [view, frames] = [JSON.stringify(await ask("view")), JSON.stringify(await ask("frames"))];
    await drag(from);
    await holds(`${what}, dragged`);
    const [stood, gone] = [JSON.stringify(await ask("view")) === view, JSON.stringify(await ask("frames")) !== frames];
    lines.push(`${what} | a drag moves ${stood ? "not the view" : "the view"}${gone ? ", and goes through the frames" : ""}`);
    if (what !== "the column" && !gone) found.push({ where: `${what}, dragged`, what: "no other frame" });
    if (!stood) found.push({ where: `${what}, dragged`, what: "the view moved" });
  }

  // given as the browser gives them
  await fresh();
  const MOL = "\n  x\n\n  2  1  0  0  0  0            999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    1.5000    0.0000    0.0000 C   0  0\n  1  2  1  0\nM  END\n";
  for (const how of ["paste", "drop"] as const)
    for (const [what, text, file] of [["words", "some words"], ["a SMILES", "CCO"], ["a structure", MOL], ["a structure's file", MOL, "ethane.mol"], ["a text file", "a line", "notes.txt"], ["a picture's file", "no picture", "dot.png"]] as const) {
      await ask("give", how, text, file);
      await pause(300);
      await holds(`${how} of ${what}`);
      const words = await newWords();
      if (words.length) found.push({ where: `${how} of ${what}`, what: `on the page ${JSON.stringify(words.slice(0, 8))}` });
      await fresh();
    }
  lines.push(`keys the page took for its own: ${(await ask("taken")).filter((k) => !k.startsWith("Alt+")).length}`);
  if (found.length) {
    mkdirSync(REPORT, { recursive: true });
    const { data } = await page.send<{ data: string }>("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(REPORT, "end.png"), Buffer.from(data, "base64"));
  }
}

async function main(): Promise<number> {
  const browser = foundBrowser();
  if (!browser) {
    console.error(NO_BROWSER);
    return 1;
  }
  // (a build of development: the guard throws there, and React says what it finds wrong)
  process.env.NODE_ENV = "development";
  const out = mkdtempSync(join(tmpdir(), "meno-browser-looked-"));
  const errors: string[] = [];
  const found: Found[] = [];
  const began = Date.now();
  let server: Server | undefined;
  let failed: string | null = null;
  try {
    await build({ configFile: join(ROOT, "vite.config.ts"), root: ROOT, mode: "development", logLevel: "error", build: { outDir: out, emptyOutDir: true, minify: false, reportCompressedSize: false, chunkSizeWarningLimit: 100_000, rollupOptions: { input: join(ROOT, PAGE) } } });
    console.log(`built, ${((Date.now() - began) / 1000).toFixed(0)} s`);
    const at = await served(out);
    server = at.server;
    await withBrowserPage(browser, "about:blank", "true", (page) => walked(page, `${at.url}${PAGE}`, errors, found), browserOptions());
  } catch (e) {
    failed = e instanceof Error ? e.message : String(e);
  } finally {
    server?.closeAllConnections();
    server?.close();
    rmSync(out, { recursive: true, force: true });
  }
  if (found.length) console.error(`Found (${found.length}):\n${found.map(({ where, what }) => `${where}: ${what}`).join("\n")}`);
  if (failed) console.error(`Failed: ${failed}\n${errors.slice(0, 10).join("\n")}`);
  const ok = !failed && !found.length;
  console.log(`${ok ? "Passed" : "Not passed"}: a page looked at, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  return ok ? 0 : 1;
}

process.exit(await main());
