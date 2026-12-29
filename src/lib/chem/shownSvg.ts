/**
 * A picture's SVG (./levelledPicture `pictureSvg`) as a page of another's shows it: as large as asked, on paper of its own. What is drawn is the
 * picture's own, byte for byte.
 */
/** `svg` shown `zoom` times its own size, laid on `paper`, a colour. */
export function shownSvg(svg: string, zoom: number, paper: string): string {
  const root = /^<svg [^>]*>/.exec(svg)?.[0];
  const said = root && /viewBox="(\S+) (\S+) (\S+) (\S+)" width="([^"]+)" height="([^"]+)"/.exec(root);
  if (!said) throw new Error("This is no picture of Meno's.");
  const [, x, y, w, h, width, height] = said;
  const sized = zoom === 1 ? root : root.replace(/ width="[^"]+" height="[^"]+"/, () => ` width="${Number(width) * zoom}" height="${Number(height) * zoom}"`);
  return sized + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${paper}" stroke="none" />` + svg.slice(root.length);
}
