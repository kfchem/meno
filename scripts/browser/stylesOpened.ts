/**
 * The styles' panel opened on an element's page (src/ui/features/Workspace/parts/looks; docs/ARCHITECTURE.md, *A part fetched when it is
 * needed*): asked for as the page's menu that offers it opens; a press made before it is there opens it once it is, whole from its first
 * frame, the page giving way to it without a jump; and from then on it opens as it is pressed, as in the app.
 */
import type { Page } from "../figure/still/browser";
import { heldBack, rowsPressed } from "./rowsPressed";
import { came, until } from "./served";

const ROW = "Styles\u2026";
const el = 'document.getElementById("styled")';
const root = `${el}.shadowRoot`;
const PANEL = `${root}.querySelector("aside[aria-label='Styles for this workspace']")`;

export const stylesPage = (name: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Styles</title><link rel="icon" href="data:,"></head>
<body><${name} id="styled" edit="on" smiles="CCO" style="width: 940px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`;

export async function stylesOpened(page: Page, url: string, name: string, held: (what: string, is: boolean) => void): Promise<void> {
  const { asked, end } = await heldBack(page, "looks");
  await page.send("Page.navigate", { url });
  await until("the page whose styles are opened", () => page.evaluate<boolean>(`location.pathname === "/styles/" && document.readyState === "complete" && !!customElements.get("${name}")`));
  await page.evaluate(`${el}.ready`);
  const { click, menu, press } = rowsPressed(page, root);
  const free = await page.evaluate<{ x: number; y: number }>(`((b) => ({ x: b.x + 90, y: b.y + 70 }))(${el}.getBoundingClientRect())`);
  await click(free);
  await until("the keys on the page", () => page.evaluate<boolean>(`!!${root}.activeElement?.className.includes("shown")`));
  const before = asked.length;
  await menu(free, ROW);
  await press(ROW);
  held(`nothing asked for the styles' panel before the menu that offers it opened, and the menu asks once (${before}, ${asked.length})`, before === 0 && asked.length === 1);
  // (what is there as it opens, at each frame: how wide the panel stands, and whether it holds what it holds at rest)
  await page.evaluate(`(() => { const seen = (window.seen = []); (function look() { const p = ${PANEL}; if (p) seen.push([p.parentElement.getBoundingClientRect().width, p.querySelectorAll("button, input").length]); requestAnimationFrame(look); })(); })()`);
  held("a press made before it is there opens nothing yet", !(await came(() => page.evaluate<boolean>(`!!${PANEL}`), 500)));
  await page.send("Fetch.continueRequest", { requestId: asked[0] });
  const wide = () => page.evaluate<number>(`${PANEL}?.parentElement.getBoundingClientRect().width ?? 0`);
  const stood = async () => {
    let was = -1;
    return came(async () => {
      const now = await wide();
      const still = now > 0 && now === was;
      was = now;
      return still;
    }, 20_000);
  };
  held("it opens once it has come, the press not made again", await stood());
  const seen = await page.evaluate<[number, number][]>("window.seen");
  const full = await wide();
  held(`it slides open without a jump, from ${seen[0]?.[0].toFixed(0)} to ${full.toFixed(0)} px in ${seen.filter(([w], i) => i > 0 && w !== seen[i - 1][0]).length} steps`, seen.length > 1 && seen[0][0] < full / 2 && seen.every(([w], i) => i === 0 || w >= seen[i - 1][0]));
  held(`and holds all it holds from its first frame (${seen[0]?.[1]} controls)`, seen.length > 0 && seen[0][1] > 0 && seen.every(([, n]) => n === seen[0][1]));
  await page.evaluate(`${PANEL}.querySelector("[aria-label^=Close]").click()`);
  await until("the panel shut", async () => (await wide()) === 0);
  await menu(free, ROW);
  await press(ROW);
  held("from then on it opens as it is pressed, and nothing is asked for", (await came(async () => (await wide()) > 0, 1_000)) && asked.length === 1);
  await stood();
  await end();
}
