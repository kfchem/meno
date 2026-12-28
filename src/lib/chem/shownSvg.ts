/**
 * A picture's SVG (./levelledPicture `pictureSvg`) as a page of another's shows it: as large as asked, on its own paper or in the ink of the
 * words round it. What is drawn is the picture's own, byte for byte.
 */
import type { DrawingStyle } from "./style";

/** `style` with its bonds and letters in the colour of the text they stand among; what has a colour of its own keeps it. */
export const inSurroundingInk = (style: DrawingStyle): DrawingStyle => ({ ...style, bondColor: "currentColor", labelColor: "currentColor" });

/** `svg` shown `zoom` times its own size, laid on `paper`, a colour, where one is given. */
export function shownSvg(svg: string, zoom: number, paper?: string): string {
  const root = /^<svg [^>]*>/.exec(svg)?.[0];
  const said = root && /viewBox="(\S+) (\S+) (\S+) (\S+)" width="([^"]+)" height="([^"]+)"/.exec(root);
  if (!said) throw new Error("This is no picture of Meno's.");
  const [, x, y, w, h, width, height] = said;
  const sized = zoom === 1 ? root : root.replace(/ width="[^"]+" height="[^"]+"/, () => ` width="${Number(width) * zoom}" height="${Number(height) * zoom}"`);
  return sized + (paper ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${paper}" stroke="none" />` : "") + svg.slice(root.length);
}
