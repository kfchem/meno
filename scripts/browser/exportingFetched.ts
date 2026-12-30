/**
 * The first copy in an element, before what makes its pictures is there (src/ui/features/Workspace/parts/exporting; docs/ARCHITECTURE.md, *A
 * part fetched when it is needed*): a page only opened asks for none of it, one with something selected asks ahead; a copy made meanwhile
 * goes on the browser's clipboard once it has come, its picture with it, three seconds after the press too; and where it cannot be had,
 * the structure is copied without its picture. How long the first copy takes over a line of 50 Mbit/s is printed.
 */
import type { Page } from "../figure/still/browser";
import { heldBack } from "./rowsPressed";
import { nothingFor } from "./pace";
import { until } from "./served";

const el = 'document.getElementById("copied")';

/** By folder, the page of a structure edited. */
export const exportingPages = (name: string): Record<string, string> => ({
  copied: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Copy</title><link rel="icon" href="data:,"></head>
<body><${name} id="copied" edit="on" smiles="OCC" style="width: 940px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`,
});

export async function exportingFetched(page: Page, url: string, name: string, errors: string[], held: (what: string, is: boolean) => void): Promise<void> {
  await page.send("Browser.setPermission", { permission: { name: "clipboard-read" }, setting: "granted" });
  const { asked, end } = await heldBack(page, "exporting");
  const press = async (key: string, command: string) => {
    const code = { key, code: `Key${key.toUpperCase()}`, modifiers: 2, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) };
    await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...code, commands: [command] });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...code });
  };
  const go = async () => {
    await page.send("Network.clearBrowserCache", {});
    await page.evaluate("window.gone = true");
    await page.send("Page.navigate", { url: `${url}copied/` });
    await until("the page of a structure to copy", () => page.evaluate<boolean>(`!window.gone && location.pathname === "/copied/" && document.readyState === "complete" && !!customElements.get("${name}")`));
    await page.evaluate(`${el}.ready`);
    const at = await page.evaluate<{ x: number; y: number }>(`((b) => ({ x: b.x + 60, y: b.y + 60 }))(${el}.getBoundingClientRect())`);
    for (const [type, button] of [["mouseMoved", "none"], ["mousePressed", "left"], ["mouseReleased", "left"]] as const) await page.send("Input.dispatchMouseEvent", { type, ...at, button, clickCount: button === "left" ? 1 : 0 });
    await until("the page reached into", () => page.evaluate<boolean>(`!!${el}.molfile && !!${el}.shadowRoot.querySelector(".page.shown")`));
    await page.evaluate(`navigator.clipboard.writeText("before")`);
  };
  /** The kinds on the browser's clipboard, but where it still has what was there before; as the copy is there. */
  const there = () => page.evaluate<string[]>(`(async () => { const [item] = await navigator.clipboard.read(); return (await (await item.getType("text/plain")).text()) === "before" ? [] : item.types; })()`);
  const copied = async () => {
    let kinds: string[] = [];
    await until("the first copy on the clipboard", async () => (kinds = await there()).length > 0);
    return kinds;
  };

  await go();
  held("a page of a structure opened to be edited asks for nothing of what makes copied pictures and exported files", !asked.length);
  await press("a", "SelectAll");
  await until("the part asked for ahead, something selected", async () => asked.length === 1);
  await press("c", "Copy");
  await nothingFor(3000);
  held("a copy asked before its part has come waits for it", !(await there()).length);
  await page.send("Fetch.continueRequest", { requestId: asked[0] });
  held("and goes on the browser's clipboard as it comes, its picture with it, three seconds after the press", (await copied()).includes("image/png"));

  await go();
  await press("a", "SelectAll");
  await until("the part asked for on a page opened anew", async () => asked.length === 2);
  const before = errors.length;
  await press("c", "Copy");
  await page.send("Fetch.failRequest", { requestId: asked[1], errorReason: "Failed" });
  const kinds = await copied();
  errors.push(...errors.splice(before).filter((e) => !/Failed to load resource|net::ERR_FAILED|copied without its pictures/.test(e)));
  held("where the part cannot be had the structure is copied, without its picture", kinds.includes("text/plain") && !kinds.includes("image/png"));
  await end();

  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.send("Network.emulateNetworkConditions", { offline: false, latency: 20, downloadThroughput: 50e6 / 8, uploadThroughput: 50e6 / 8 });
  await go();
  const from = performance.now();
  await press("a", "SelectAll");
  await press("c", "Copy");
  const first = await copied();
  console.log(`the first copy over 50 Mbit/s: ${(performance.now() - from).toFixed(0)} ms from selecting to the clipboard, its part fetched`);
  held("a first copy pressed at once after selecting has its picture", first.includes("image/png"));
  await page.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.send("Network.setCacheDisabled", { cacheDisabled: false });
  await page.send("Browser.setPermission", { permission: { name: "clipboard-read" }, setting: "denied" });
}
