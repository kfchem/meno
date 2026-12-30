/**
 * A drag goes on whatever part of the page comes under it (src/ui/features/Workspace/parts/usePart; docs/ARCHITECTURE.md, *A part fetched
 * when it is needed*): the page is drawn anew as one comes, and what is dragged stays with the pointer to where it is let go. The menus of
 * an empty place, of a molecule in 3D and of a step's result ask ahead for four parts, held back till the result is being dragged by its tab.
 */
import type { Page } from "../figure/still/browser";
import { CTRL, handsOn } from "./hands";
import { heldBack } from "./rowsPressed";
import { rest } from "./pace";
import { until } from "./served";
import { placeOn, type Framed } from "./stepsShown";

const root = 'document.getElementById("dragged").shadowRoot';
/** By folder, the page of a workflow that has been run, edited. */
export const draggedPages = (name: string): Record<string, string> => ({
  dragged: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Dragged</title><link rel="icon" href="data:,"></head>
<body><${name} id="dragged" edit="on" src="/files/steps.meno" style="width: 1400px; height: 900px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`,
});

export async function draggedMeanwhile(page: Page, url: string, name: string, bytes: Uint8Array, read: (file: Uint8Array) => Record<string, unknown>, held: (what: string, is: boolean) => void): Promise<void> {
  const PARTS = ["presenting", "cleaning", "column", "exporting"];
  const { asked, end } = await heldBack(page, ...PARTS);
  const { mouse, press, key, enter, has, catchFiles, saved } = handsOn(page);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  await page.send("Network.clearBrowserCache");
  await page.send("Page.navigate", { url: `${url}dragged/` });
  await until("the page of a workflow", () => page.evaluate<boolean>(`location.pathname === "/dragged/" && document.readyState === "complete" && !!customElements.get("${name}") && !!${root}?.querySelector(".page.shown [data-set-diagram]")`));
  await catchFiles();
  await enter("dragged");
  const given = read(bytes).sets as Framed[];
  const [table, chart] = [given.find((s) => s.table)!, given.find((s) => s.made?.holds === "chart")!];
  const place = placeOn(page, table);
  const tab = () => place("dragged", chart.x0, chart.y1, 24, 9);
  const row = `!!root.querySelector("[role=menuitem], [role=menuitemcheckbox]")`;
  // (an empty place, left of the diagram; a molecule in 3D; the diagram's own tab)
  for (const [what, at] of [["the page", () => place("dragged", chart.x0, chart.y1, -60, -60)], ["a molecule in 3D", () => place("dragged", 5, -14)], ["a step's result", tab]] as const) {
    await press(await at(), "right");
    await until(`the menu of ${what}`, () => has("dragged", row));
    await key("Escape");
    await until("the menu shut", () => has("dragged", `!(${row})`));
  }
  await until("the parts the menus ask ahead for", async () => asked.length === PARTS.length);
  const there = () => page.evaluate<number>(`performance.getEntriesByType("resource").filter((e) => /editing\\/(${PARTS.join("|")})-/.test(e.name) && e.responseEnd > 0).length`);
  const before = await there();
  const [from, scale] = [await tab(), (await place("dragged", chart.x0 + 1, chart.y1, 24, 9)).x - (await tab()).x];
  const by = (k: number) => ({ x: from.x + 6 * k, y: from.y + 3 * k });
  await mouse("mouseMoved", from);
  await mouse("mousePressed", from, { button: "left", clickCount: 1 });
  for (let k = 1; k <= 20; k++) {
    await mouse("mouseMoved", by(k), { button: "left", buttons: 1 });
    // (one after the other, the pointer going on between them)
    if (k % 4 === 0 && k <= 4 * PARTS.length) {
      await page.send("Fetch.continueRequest", { requestId: asked[k / 4 - 1] });
      await until("a part come under the drag", async () => (await there()) === before + k / 4);
      await rest(100);
    }
  }
  await mouse("mouseReleased", by(20), { button: "left", clickCount: 1 });
  await rest(300);
  const now = ((await saved("dragged", read, CTRL)).holds.sets as Framed[]).find((s) => s.id === chart.id)!;
  // (as far as the pointer went, but for the last of it: it is lined up with what is near)
  const [right, down] = [(now.x0 - chart.x0) * scale, (chart.y1 - now.y1) * scale];
  held(`a step's result dragged by its tab goes on with the pointer, 120 px and 60, though ${PARTS.length} parts of the page come under the drag, ${before} there before (${right.toFixed(0)} px, ${down.toFixed(0)} px)`, !before && Math.abs(right - 120) < 12 && Math.abs(down - 60) < 12);
  await end();
  await page.send("Emulation.clearDeviceMetricsOverride");
}
