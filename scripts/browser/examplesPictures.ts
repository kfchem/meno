/** The pictures of the manual's page on Meno in one's own web page, taken of the elements at work: 880 px wide, at twice the size. */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "../figure/still/browser";
import { handsOn } from "./hands";
import { rest } from "./pace";
import { until } from "./served";

const LOOK = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Notes</title>
<style>
@font-face { font-family: "IBM Plex Sans"; src: url("/assets/fonts/IBMPlexSans-Regular.woff2"); }
body { margin: 0; width: 880px; font: 16px/1.6 "IBM Plex Sans", sans-serif; color: #1a1f2b; background: #fff; }
main { padding: 32px 48px 36px; } h1 { font-size: 26px; font-weight: 400; margin: 0 0 12px; } p { margin: 0 0 14px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; align-items: center; justify-items: center; }
</style><script type="module" src="/meno/meno-workspace.js"></script><body><main>`;

const PAGES = {
  page: `${LOOK}<h1>Esters and cages: notes for the course</h1>
<p>Aspirin, on the left, is an ester of acetic acid. Adamantane, on the right, has every angle of a tetrahedron.</p>
<div class="two"><meno-workspace smiles="CC(=O)Oc1ccccc1C(=O)O"></meno-workspace><meno-workspace src="/embed/adamantane.sdf" style="width: 300px; height: 210px"></meno-workspace></div>
<p>An ester is made from an acid and an alcohol. The more methanol, the more of the ester.</p>
<meno-workspace src="/embed/scheme.meno" style="width: 100%; height: 300px"></meno-workspace></main>`,
  edited: `${LOOK}<p>Draw what comes of the reaction.</p>
<meno-workspace id="it" edit="on" zoom="1.6" smiles="COc1cc(C=O)ccc1O" style="width: 100%; height: 280px; box-shadow: 0 0 0 1px #d1d9e0; border-radius: 8px"></meno-workspace></main>`,
};

export async function picturesTaken(page: Page, url: string, out: string, to: string): Promise<void> {
  mkdirSync(to, { recursive: true });
  await page.send("Emulation.setDeviceMetricsOverride", { width: 880, height: 1000, deviceScaleFactor: 2, mobile: false });
  for (const [name, html] of Object.entries(PAGES)) {
    writeFileSync(join(out, `${name}.html`), html);
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    await page.send("Page.navigate", { url: `${url}${name}.html` });
    const all = `[...document.querySelectorAll("meno-workspace")]`;
    await until(`the page "${name}"`, () => page.evaluate<boolean>(`document.readyState === "complete" && ${all}.every((e) => e.ready && e.shadowRoot.querySelector(".page.shown, .frame > svg"))`));
    if (name === "edited") {
      const { enter, press } = handsOn(page);
      await enter("it");
      // (a bond drawn out of the ring's lower left corner, where the drawing has it, by a double click)
      const middle = await page.evaluate<{ x: number; y: number }>(`(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.getElementById("it").getBoundingClientRect())`);
      const at = { x: middle.x - 54, y: middle.y + 22 };
      await press(at, "left", 2);
    }
    await rest(1500);
    const height = await page.evaluate<number>("Math.ceil(document.querySelector('main').getBoundingClientRect().height)");
    const { data } = (await page.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 880, height, scale: 1 } })) as { data: string };
    const png = join(out, `${name}.png`);
    writeFileSync(png, Buffer.from(data, "base64"));
    execFileSync("cwebp", ["-quiet", "-q", "88", png, "-o", join(to, `${name}.webp`)]);
    rmSync(png);
  }
}
