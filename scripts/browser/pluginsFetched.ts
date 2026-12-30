/**
 * What lists the plugins online on an element's page, before it is there (src/ui/features/Workspace/parts/plugins; docs/ARCHITECTURE.md, *A
 * part fetched when it is needed*): a page opened to be edited asks for none of it, nor does a text nothing reads; the line that offers
 * plugins for a name asks ahead, once and quietly; a press made where it cannot be had is said once by the page's mark, and the next asks
 * for it anew, and is done as it comes.
 */
import type { Page } from "../figure/still/browser";
import { handsOn } from "./hands";
import { heldBack } from "./rowsPressed";
import { nothingFor, } from "./pace";
import { came, until } from "./served";

const LIST = "List the plugins online";
const LISTING = "Listing the plugins online\u2026";

/** By folder, the page of a drawing edited. */
export const pluginsPages = (name: string): Record<string, string> => ({
  plugins: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Plugins</title><link rel="icon" href="data:,"></head>
<body><${name} id="plugins" edit="on" smiles="CCO" style="width: 940px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`,
});

export async function pluginsFetched(page: Page, url: string, name: string, errors: string[], held: (what: string, is: boolean) => void): Promise<void> {
  const { asked, end } = await heldBack(page, "plugins");
  const { key, type, enter, has, pressed } = handsOn(page);
  await page.send("Page.navigate", { url: `${url}plugins/` });
  await until("the page a plugin is asked for on", () => page.evaluate<boolean>(`location.pathname === "/plugins/" && document.readyState === "complete" && !!customElements.get("${name}")`));
  await page.evaluate('document.getElementById("plugins").ready');
  await enter("plugins");
  // (as one: so far apart as a slow machine may take them they are two, not one twice)
  await Promise.all([key(" "), key(" ")]);
  await until("Quick Add's field", () => has("plugins", '!!root.activeElement?.matches("input, textarea")'));
  await type("C1CC1)");
  // (Enter as a field hears it, with its own character)
  for (const kind of ["keyDown", "keyUp"]) await page.send("Input.dispatchKeyEvent", { type: kind, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(kind === "keyDown" ? { text: "\r" } : {}) });
  const button = (words: string) => has("plugins", `[...root.querySelectorAll("button")].some((b) => b.textContent.trim() === "${words}")`);
  await until("the text offered to be looked up as a name", () => button("Look it up as a name\u2026"));
  await nothingFor(300);
  held(`a page edited, and a text nothing reads, ask for nothing that lists plugins (${asked.length})`, asked.length === 0);
  const lost = () => has("plugins", 'root.textContent.split("Plugins online: a part of Meno could not be loaded").length === 2');
  const refused = (at: number) => page.send("Fetch.fulfillRequest", { requestId: asked[at], responseCode: 404 });

  await pressed("plugins", "Look it up as a name\u2026");
  held("the line that offers plugins for it asks ahead, once", (await came(async () => asked.length > 0, 5_000)) && (await button(LIST)) && asked.length === 1);
  await refused(0);
  await nothingFor(500);
  held("not to be had, it is said by nothing till a plugin is asked for", !(await lost()));
  await pressed("plugins", LIST);
  await until("the part asked for by the press", async () => asked.length === 2);
  held("a press says at once that they are listed, the line still there", await button(LISTING));
  await refused(1);
  held("the part refused is said by the page's mark, once, and the button is there again", (await came(lost, 10_000)) && (await came(() => button(LIST), 1_000)));
  await pressed("plugins", LIST);
  held("the next press asks for it anew, and waits", (await came(async () => asked.length === 3, 10_000)) && (await button(LISTING)));
  await page.send("Fetch.continueRequest", { requestId: asked[2] });
  await until("the part there", () => page.evaluate<boolean>('performance.getEntriesByType("resource").some((r) => r.name.includes("/editing/plugins-") && r.responseStatus === 200)'));
  // (nor asked for again a moment after)
  await nothingFor(500);
  // (nobody has said yes or no to its asking for the network: so it lists them still)
  held("and as it comes they are asked for, the press not made again", (await button(LISTING)) && asked.length === 3);
  await end();
  // (the browser says in its console what was not there: that is what is tried here)
  errors.splice(0, errors.length, ...errors.filter((e) => !/404|plugins-/.test(e)));
}
