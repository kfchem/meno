/**
 * The first part of the page a browser fetches as it is needed (src/ui/features/Workspace/parts; docs/ARCHITECTURE.md, *A part fetched when it
 * is needed*): a picture pasted on an element's page and read as a structure, as the app reads one. Its part is asked for as the picture's
 * menu opens; one that is refused is said once by the page's notice mark, with nothing changed; the next press asks for it anew, waits
 * for it, and is done once it has come.
 */
import type { Page } from "../figure/still/browser";
import { drawnFromSmiles } from "../../src/ui/features/Workspace/utils/smilesDrawn";
import { identityOfStructure } from "../../src/ui/features/Workspace/chem/identityOf";
import { came, until } from "./served";

/** What is drawn in the picture, and what is to be read from it. */
export const IN_THE_PICTURE = "CC(=O)Oc1ccccc1C(=O)O";
const compound = (smiles: string) => identityOfStructure(drawnFromSmiles(smiles)).text;
const ROW = "Read as structure";
const el = 'document.getElementById("reads")';
const root = `${el}.shadowRoot`;

export const picturePage = (name: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>A picture</title><link rel="icon" href="data:,"></head>
<body><${name} id="reads" edit="on" style="width: 900px; height: 560px"></${name}>
<script type="module" src="/meno/meno-workspace.js"></script></body></html>`;

/** `svg` holds `IN_THE_PICTURE` drawn, on the page `url`, of elements called `name`. */
export async function pictureRead(page: Page, url: string, name: string, svg: string, errors: string[], held: (what: string, is: boolean) => void): Promise<void> {
  await page.send("Browser.setPermission", { permission: { name: "clipboard-read" }, setting: "granted" });
  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  // (each asking for the part, waiting for what the check does with it)
  const asked: string[] = [];
  page.on("Fetch.requestPaused", (p) => asked.push((p as { requestId: string }).requestId));
  await page.send("Fetch.enable", { patterns: [{ urlPattern: "*/editing/pictureReading-*" }] });
  await page.send("Page.navigate", { url });
  await until("the page a picture is read on", () => page.evaluate<boolean>(`location.pathname === "/pictures/" && document.readyState === "complete" && !!customElements.get("${name}")`));
  await page.evaluate(`(async () => {
    await ${el}.ready;
    const img = Object.assign(new Image(), { src: ${JSON.stringify(`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`)} });
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: 4 * img.width, height: 4 * img.height });
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise((go) => canvas.toBlob(go, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
  })()`);
  const mid = await page.evaluate<{ x: number; y: number }>(`((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))(${el}.getBoundingClientRect())`);
  const click = async (at: { x: number; y: number }, button = "left") => {
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at, button: "none" });
    for (const type of ["mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, ...at, button, clickCount: 1 });
  };
  await click(mid);
  await until("the keys on the page", () => page.evaluate<boolean>(`!!${root}.activeElement?.className.includes("shown")`));
  const v = { key: "v", code: "KeyV", modifiers: 2, windowsVirtualKeyCode: 86 };
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...v, commands: ["paste"] });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...v });
  const row = () =>
    page.evaluate<{ x: number; y: number } | null>(`((b) => b && b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null)([...${root}.querySelectorAll("[role=menu] button, [role=menuitem]")].find((b) => (b.ariaLabel || b.textContent).trim() === "${ROW}")?.getBoundingClientRect())`);
  /** The picture's menu opened, and where its row lies once it has come to rest. */
  const menu = async (): Promise<{ x: number; y: number }> => {
    let at: { x: number; y: number } | null = null;
    await until(`"${ROW}" in the picture's menu`, async () => {
      if (!(await row())) await click(mid, "right");
      return came(async () => {
        const [was, now] = [at, await row()];
        at = now;
        return !!was && !!now && was.x === now.x && was.y === now.y;
      }, 2_000);
    });
    return at!;
  };
  /** The row pressed, and its menu gone. */
  const press = async (at: { x: number; y: number }) => {
    await click(at);
    await until("the menu shut", async () => !(await row()));
  };
  const smiles = () => page.evaluate<string>(`${el}.get("smiles").catch((e) => "none: " + e.message)`);
  const said = () => page.evaluate<string>(`${root}.textContent`).then((words) => words.split("could not be loaded").length - 1);
  const before = asked.length;
  let at = await menu();
  held(`nothing asked for what reads pictures before a picture's menu opened, and the menu asks once (${before}, ${asked.length})`, before === 0 && (await came(async () => asked.length === 1, 10_000)));
  await press(at);
  const nothing = await smiles();
  await page.send("Fetch.fulfillRequest", { requestId: asked[0], responseCode: 404 });
  held("a part refused is said by the page's notice mark", await came(async () => (await said()) === 1, 10_000));
  held(`once, and nothing of the page was changed (${await smiles()})`, (await said()) === 1 && (await smiles()) === nothing);
  at = await menu();
  await press(at);
  const again = await came(async () => asked.length === 2, 10_000);
  held("the next press asks for it anew", again);
  if (again) {
    held("and waits for it, the page as it was", (await smiles()) === nothing);
    await page.send("Fetch.continueRequest", { requestId: asked[1] });
    await came(async () => (await smiles()) !== nothing, 60_000);
    const read = await smiles();
    held(`it comes, and the picture is read, the press not made again (${read})`, !read.startsWith("none") && compound(read) === compound(IN_THE_PICTURE));
  }
  await page.send("Fetch.disable");
  await page.send("Network.setCacheDisabled", { cacheDisabled: false });
  // (the browser says in its console what was not there: that is what is tried here)
  errors.splice(0, errors.length, ...errors.filter((e) => !/404|pictureReading-/.test(e)));
}
