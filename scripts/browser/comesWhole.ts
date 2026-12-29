/**
 * An element's page comes with its drawing (src/ui/features/Workspace/components/pageSeen): what it is given before it is seen stands
 * there, and it waits for no easing. Told by the page's own clock, which is stopped as the page is reached into: an easing goes on by
 * that clock, and one that is waited for never ends. Once the page is seen the clock goes on, and what comes on it eases in.
 */
import type { Page } from "../figure/still/browser";
import { came, until } from "./served";

/** A drawing with no letters, one with some, and one only looked at. */
const GIVEN = { bare: 'edit="on" smiles="c1ccccc1"', lettered: 'edit="on" smiles="CC(=O)Oc1ccccc1C(=O)O"', looked: 'smiles="CC(=O)Oc1ccccc1C(=O)O"' };

export const comesWholePage = (name: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Whole</title><link rel="icon" href="data:,"></head>
<body><script>document.body.innerHTML = ${JSON.stringify(Object.fromEntries(Object.entries(GIVEN).map(([id, given]) => [id, `<${name} id="${id}" ${given} style="display: block; width: 480px; height: 320px"></${name}>`])))}[location.search.slice(1)];</script>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`;

export async function comesWhole(page: Page, url: string, name: string, held: (what: string, is: boolean) => void): Promise<void> {
  for (const id of Object.keys(GIVEN)) {
    // (each on a page of its own, its files in the browser's cache)
    await page.send("Page.navigate", { url: `${url}?${id}` });
    await until("the elements whose pages come", () => page.evaluate<boolean>(`location.search === "?${id}" && document.readyState === "complete" && !!customElements.get("${name}")`));
    const at = await page.evaluate<{ x: number; y: number }>(`(async () => {
      const el = document.getElementById("${id}");
      await el.ready;
      const now = performance.now.bind(performance);
      el.addEventListener("pointerenter", () => { const stopped = now(); performance.now = () => stopped; }, { once: true, capture: true });
      window.goesOn = () => void (performance.now = now);
      const { x, y } = el.getBoundingClientRect();
      return { x: x + 30, y: y + 30 };
    })()`);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at, button: "none" });
    const shown = await came(() => page.evaluate<boolean>(`!!document.getElementById("${id}").shadowRoot.querySelector(".page.shown:not([inert])")`), 20_000);
    await page.evaluate("goesOn()");
    held(`the page of a drawing (${id}) comes with no easing waited for, its clock stopped`, shown);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 790, button: "none" });
  }
}
