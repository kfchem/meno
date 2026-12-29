/** What is seen on a page in a browser, read off its picture. */
import type { Page } from "../figure/still/browser";

export type Box = { x: number; y: number; width: number; height: number };

/** Where the ink of what is on the screen in `box` lies: its box and its middle in CSS px, and how much of it there is, darkness added up; and how many of its pixels are of any colour, the first of them. */
export async function inkIn(page: Page, box: Box): Promise<Ink> {
  const { data } = (await page.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 1 } })) as { data: string };
  return page.evaluate<Ink>(`(async () => {
    const img = Object.assign(new Image(), { src: "data:image/png;base64,${data}" });
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }).getContext("2d");
    c.drawImage(img, 0, 0);
    const { data } = c.getImageData(0, 0, img.width, img.height);
    let [x0, y0, x1, y1, sum, sx, sy, coloured] = [1e9, 1e9, -1, -1, 0, 0, 0, 0];
    let at = "";
    for (let i = 0; i < data.length; i += 4) {
      if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 8) [coloured, at] = [coloured + 1, at || [data[i], data[i + 1], data[i + 2]].join()];
      const dark = 255 - (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (dark < 6) continue;
      const [x, y] = [(i / 4) % img.width, Math.floor(i / 4 / img.width)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
      [sum, sx, sy] = [sum + dark, sx + dark * x, sy + dark * y];
    }
    const k = img.width / ${box.width};
    return { x0: x0 / k, y0: y0 / k, x1: x1 / k, y1: y1 / k, sum, x: sx / sum / k, y: sy / sum / k, coloured, first: at };
  })()`);
}
export type Ink = { x0: number; y0: number; x1: number; y1: number; sum: number; x: number; y: number; coloured: number; first: string };
