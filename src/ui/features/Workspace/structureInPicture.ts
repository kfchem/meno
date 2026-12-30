/**
 * The structure a picture on the clipboard carries, if it carries one: a PNG of Meno's, and the one in the HTML beside it, read by the page
 * itself, as a paste in a browser brings them; the forms Office hands over by what writes them too (./picture), which is fetched there.
 */
import { textOf } from "../../../lib/binary/png";
import type { ClipItem } from "../../../lib/clipboard";
import { pictureInHtml } from "../../../lib/pictureHtml";
import { PNG_KEY } from "./copiedPng";
import { askedOf } from "./parts/asked";
import type { Drawn } from "./store/types";
import { readRecord } from "./utils/copyPaste";

export async function structureInPicture(item: ClipItem): Promise<Drawn | null> {
  if (item.flavor === "html") {
    const png = pictureInHtml(item.text ?? "");
    return png && fromPng(png);
  }
  if (!item.bytes) return null;
  if (item.flavor === "png") return fromPng(item.bytes);
  if (item.flavor !== "object" && item.flavor !== "gvml") return null;
  return askedOf("exporting", async (made) => made.structureInOffices(item));
}

export function fromPng(png: Uint8Array): Drawn | null {
  const text = textOf(png, PNG_KEY);
  return text ? readRecord(text) : null;
}
