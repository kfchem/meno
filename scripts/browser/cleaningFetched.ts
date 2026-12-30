/**
 * Clean-up in an element, before what does it is there (src/ui/features/Workspace/parts/cleaning; docs/ARCHITECTURE.md, *A part fetched when
 * it is needed*): a page only opened and drawn on asks for none of it, nor for the layout's worker; asked, it is refused once in the page's
 * words where the part cannot be had, nothing moved; kept and done once as it comes; let go of where the drawing was changed meanwhile; and
 * the drawing is the same as with the part there. How long the first takes over a line of 50 Mbit/s is printed.
 */
import type { Page } from "../figure/still/browser";
import { HOLD_MOST, ticking } from "./partsFetched";
import { heldBack } from "./rowsPressed";
import { came, until } from "./served";

const el = 'document.getElementById("clean")';
const root = `${el}.shadowRoot`;

/** Isobutylbenzene drawn askew, by its places. */
const ASKEW = [[0, 0], [1.3, 0.4], [2.1, -0.9], [1.5, -2.1], [0.2, -2.3], [-0.6, -1.1], [-1.2, 1.1], [-2.7, 0.7], [-3.1, 2.4], [-4, -0.2]];
const JOINED = [[1, 2, 2], [2, 3, 1], [3, 4, 2], [4, 5, 1], [5, 6, 2], [6, 1, 1], [1, 7, 1], [7, 8, 1], [8, 9, 1], [8, 10, 1]];
const of3 = (n: number) => String(n).padStart(3);
const MOLFILE = ["", "", "", `${of3(ASKEW.length)}${of3(JOINED.length)}  0  0  0  0  0  0  0  0999 V2000`, ...ASKEW.map(([x, y]) => `${x.toFixed(4).padStart(10)}${y.toFixed(4).padStart(10)}    0.0000 C   0  0`), ...JOINED.map((b) => `${b.map(of3).join("")}  0`), "M  END", ""].join("\n");

/** By folder, the page of a drawing edited, given by its places. */
export const cleaningPages = (name: string): Record<string, string> => ({
  clean: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Clean up</title><link rel="icon" href="data:,"></head>
<body><${name} id="clean" edit="on" style="width: 940px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`,
});

export async function cleaningFetched(page: Page, url: string, name: string, errors: string[], held: (what: string, is: boolean) => void): Promise<void> {
  const { asked, end } = await heldBack(page, "cleaning");
  const go = async () => {
    // (the same page once more, nothing of it kept by the browser: the one that goes is told from the one that comes)
    await page.send("Network.clearBrowserCache", {});
    await page.evaluate("window.gone = true");
    await page.send("Page.navigate", { url: `${url}clean/` });
    await until("the page of a drawing askew", () => page.evaluate<boolean>(`!window.gone && location.pathname === "/clean/" && document.readyState === "complete" && !!customElements.get("${name}")`));
    await page.evaluate(`(${el}.value = ${JSON.stringify(MOLFILE)}, ${el}.ready)`);
    const at = await page.evaluate<{ x: number; y: number }>(`((b) => ({ x: b.x + 60, y: b.y + 60 }))(${el}.getBoundingClientRect())`);
    for (const [type, buttons] of [["mouseMoved", 0], ["mousePressed", 1], ["mouseReleased", 1]] as const) await page.send("Input.dispatchMouseEvent", { type, ...at, button: buttons ? "left" : "none", buttons, clickCount: buttons });
    await until("the page reached into", () => page.evaluate<boolean>(`${el}.molfile !== null && !!${root}.querySelector(".page.shown")`));
  };
  const drawn = () => page.evaluate<string>(`${el}.molfile`);
  const cleaned = () => page.evaluate<string>(`(async () => { window.done = "no"; window.cleaning = ${el}.cleanUp().then(() => (window.done = "yes"), (e) => (window.done = e.message)); return ""; })()`);
  const done = () => page.evaluate<string>("window.done");

  await go();
  const given = await drawn();
  const files = await page.evaluate<string[]>(`performance.getEntriesByType("resource").map((r) => r.name)`);
  held("a page of a drawing opened to be edited asks for nothing of Clean-up, nor for the layout's worker", !asked.length && !files.some((f) => /\/editing\/(cleaning|layOut|layoutWorker)-/.test(f)));

  await cleaned();
  await until("Clean-up asked for", async () => asked.length === 1);
  const before = errors.length;
  await page.send("Fetch.failRequest", { requestId: asked[0], errorReason: "Failed" });
  await until("Clean-up refused", async () => (await done()) !== "no");
  errors.push(...errors.splice(before).filter((e) => !/Failed to load resource|net::ERR_FAILED/.test(e)));
  held("where Clean-up cannot be fetched it says so and moves nothing", (await done()).includes("a part of Meno could not be loaded") && (await drawn()) === given);

  await cleaned();
  await until("Clean-up asked for anew", async () => asked.length === 2);
  held("till it is there the drawing stands as it was", (await drawn()) === given && (await done()) === "no");
  await page.send("Fetch.continueRequest", { requestId: asked[1] });
  await until("Clean-up done", async () => (await done()) !== "no");
  const kept = await drawn();
  held("Clean-up asked before its part has come is done once as it comes", (await done()) === "yes" && kept !== given);
  await page.evaluate(`${el}.undo()`);
  held("and is one step to undo", (await drawn()) === given);
  await cleaned();
  await until("Clean-up done again", async () => (await done()) !== "no");
  held("the drawing is the same with its part there", (await drawn()) === kept);

  await go();
  await cleaned();
  await until("Clean-up asked for on a page opened anew", async () => asked.length === 3);
  await page.evaluate(`${el}.clear()`);
  await page.send("Fetch.continueRequest", { requestId: asked[2] });
  const over = await came(async () => (await done()) !== "no", 10_000);
  await page.evaluate(`${el}.undo()`);
  held("a drawing taken away meanwhile is not cleaned up as the part comes", over && (await drawn()) === given);
  await end();

  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.send("Network.emulateNetworkConditions", { offline: false, latency: 20, downloadThroughput: 50e6 / 8, uploadThroughput: 50e6 / 8 });
  await go();
  const waits: number[] = [];
  for (let k = 0; k < 2; k++) {
    waits.push(await page.evaluate<number>(`(async () => { const from = performance.now(); await ${el}.cleanUp(); return performance.now() - from; })()`));
    await page.evaluate(`${el}.undo()`);
  }
  await page.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.send("Network.setCacheDisabled", { cacheDisabled: false });
  const file = await page.evaluate<string>(`performance.getEntriesByType("resource").map((r) => r.name).find((f) => f.includes("/editing/cleaning-"))`);
  await go();
  const { still, holds, whole, brought } = await ticking(page, file);
  console.log(`cleaning, with nothing of it there: fetched and read in within ${whole.toFixed(1)} ms, the page held ${holds.toFixed(1)} ms at the longest (${still.toFixed(1)} ms with nothing coming; with it came ${brought.join(", ") || "nothing"})`);
  held(`cleaning, with nothing of it there, holds the page no longer than ${HOLD_MOST} ms as it is read in`, holds <= Math.max(HOLD_MOST, 2 * still));
  console.log(`Clean up over 50 Mbit/s: ${waits[0].toFixed(0)} ms the first time, its part fetched; ${waits[1].toFixed(0)} ms the next`);
}
