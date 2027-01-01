/** What is seen on a page in a browser, read off its picture. */
import type { Page } from "../figure/still/browser";
import { nothingFor } from "./pace";
import { came } from "./served";

/** How far apart the red, green and blue of a pixel are that is of a colour: what is grey and lit from the side is a little blue (up to 10 of 255, seen on a slow machine), a mark or a light round a thing far more. */
const COLOURED = 24;

export type Box = { x: number; y: number; width: number; height: number };

/** Where the ink of what is on the screen in `box` lies: its box and its middle in CSS px, and how much of it there is, darkness added up; and how many of its pixels are of any colour, the first of them. */
export async function inkIn(page: Page, box: Box): Promise<Ink> {
  const data = await pictureIn(page, box);
  const ink = await page.evaluate<Omit<Ink, "picture">>(`(async () => {
    const img = Object.assign(new Image(), { src: "data:image/png;base64,${data}" });
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
    c.drawImage(img, 0, 0);
    const { data } = c.getImageData(0, 0, img.width, img.height);
    let [x0, y0, x1, y1, sum, sx, sy, coloured] = [1e9, 1e9, -1, -1, 0, 0, 0, 0];
    let at = "";
    for (let i = 0; i < data.length; i += 4) {
      if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > ${COLOURED}) [coloured, at] = [coloured + 1, at || [data[i], data[i + 1], data[i + 2]].join()];
      const dark = 255 - (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (dark < 6) continue;
      const [x, y] = [(i / 4) % img.width, Math.floor(i / 4 / img.width)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      [sum, sx, sy] = [sum + dark, sx + dark * x, sy + dark * y];
    }
    const k = img.width / ${box.width};
    return { x0: x0 / k, y0: y0 / k, x1: x1 / k, y1: y1 / k, sum, x: sx / sum / k, y: sy / sum / k, coloured, first: at };
  })()`);
  return { ...ink, picture: data };
}
/** What is on the screen in `box`, a PNG: the same to the byte as long as nothing there is drawn otherwise. */
export const pictureIn = async (page: Page, box: Box) => (await page.send<{ data: string }>("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })).data;

/** Two frames drawn by the page, however long it takes to draw them. */
export const framesDrawn = (page: Page) => page.evaluate("new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(() => go(null))))");

/**
 * All of the window drawn anew: a browser that draws without a graphics card draws only what changed, and can leave a line at the edge of
 * that as it was a frame before, till something else changes there.
 */
export const allDrawnAnew = async (page: Page) => {
  await page.evaluate(`void document.body.append(Object.assign(document.createElement("div"), { id: "all-drawn-anew", style: "position: fixed; inset: 0; z-index: 2147483647; background: white; pointer-events: none" }))`);
  await framesDrawn(page);
  await page.evaluate(`document.getElementById("all-drawn-anew").remove()`);
  await framesDrawn(page);
};
/** Whether what `picture` takes comes to stand still: twice the same, half a second and two frames between. What never stands is waited for no longer than 10 s. */
export async function comesToRest(page: Page, picture: () => Promise<string>): Promise<boolean> {
  let last = await picture();
  return came(async () => {
    await nothingFor(500);
    await framesDrawn(page);
    const before = last;
    last = await picture();
    return last === before;
  }, 10_000);
}
/** Whether what `picture` takes goes on being drawn otherwise, a second after it first was too, when what only eased is over: within 10 s each, as a machine may take long to draw the next frame, and what stands still never does. */
export async function goesOn(picture: () => Promise<string>): Promise<boolean> {
  const changes = async () => {
    const first = await picture();
    return came(async () => (await picture()) !== first, 10_000);
  };
  if (!(await changes())) return false;
  await nothingFor(1000);
  return changes();
}
/** How much of the ink of `a` is otherwise in `b`, the one's laid on the other's by their corners: near 0 where a thing was moved and is seen as it was, whatever it is a picture of. */
export const otherwise = (page: Page, a: Ink, b: Ink) =>
  page.evaluate<number>(`(async () => {
    const [a, b] = await Promise.all(${JSON.stringify([a.picture, b.picture])}.map(async (data) => {
      const img = Object.assign(new Image(), { src: "data:image/png;base64," + data });
      await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
      c.drawImage(img, 0, 0);
      return c.getImageData(0, 0, img.width, img.height);
    }));
    const dark = (p, x, y) => (x < 0 || y < 0 || x >= p.width || y >= p.height ? 0 : 255 - (p.data[4 * (y * p.width + x)] + p.data[4 * (y * p.width + x) + 1] + p.data[4 * (y * p.width + x) + 2]) / 3);
    const [dx, dy] = [${Math.round(b.x0 - a.x0)}, ${Math.round(b.y0 - a.y0)}];
    let [apart, all] = [0, 0];
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      const was = dark(a, x, y);
      all += was;
      apart += Math.abs(was - dark(b, x + dx, y + dy));
    }
    return apart / all;
  })()`);
export type Ink = { x0: number; y0: number; x1: number; y1: number; sum: number; x: number; y: number; coloured: number; first: string; picture: string };
