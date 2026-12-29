/**
 * A PNG as a piece of HTML, whole, for a clipboard that hands a picture back written anew: a browser does so with a PNG, and what the file
 * carried beside its pixels - Meno's record (Workspace/picture) - is gone, but the HTML's own is as it was. Other programs have it as a
 * picture of its size among words.
 */
import { toBase64 } from "./clipboard";
import { cssSizeOf } from "./binary/png";

const START = "data:image/png;base64,";

const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** `png` as HTML, `said` where it is not shown. */
export function pictureHtml(png: Uint8Array, said = ""): string {
  const { width, height } = cssSizeOf(png);
  return `<img alt="${escaped(said)}" width="${Math.round(width)}" height="${Math.round(height)}" src="${START}${toBase64(png)}">`;
}

/** The first PNG that `html` holds whole; null where there is none. */
export function pictureInHtml(html: string): Uint8Array | null {
  const from = html.indexOf(START);
  if (from < 0) return null;
  const written = /^[A-Za-z0-9+/=]*/.exec(html.slice(from + START.length))![0];
  try {
    return Uint8Array.from(atob(written), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}
