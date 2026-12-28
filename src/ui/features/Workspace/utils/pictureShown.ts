/**
 * A picture on the page as it shows now, for what is written of the page: a
 * print frame, the slides' PDF (presenting/printPage), Export's SVG
 * (../fileActions).
 */
import type { PictureOnPage } from "../../../../lib/chem/layout2d";
import { toBase64 } from "../../../../lib/chem/svgFonts";
import { levelOf } from "../../../../lib/doc/level";
import { pictureBytes } from "../../../../lib/picture/held";
import { textures } from "../components/pictureTextures";
import type { PictureItem } from "../store/types";
import { decoded } from "./pictures";

/** A film's frame as it shows on the page now, as a PNG: none where it is not on the page, or lies on a transparent background (its alpha is drawn by the page, not by its video). */
async function filmFrame(p: PictureItem): Promise<Uint8Array | null> {
  const video = textures.get(p.sha256)?.video;
  if (p.matte || !video || !video.videoWidth || !video.videoHeight) return null;
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

/** Whether an image can be made of its bytes: as the page found, which crosses one that cannot be opened - or, one not drawn there now, by making it. */
async function opens(p: PictureItem, bytes: Uint8Array): Promise<boolean> {
  const drawn = textures.get(p.sha256);
  if (drawn?.texture || drawn?.unread) return !!drawn.texture;
  return decoded(bytes, p.media).then((image) => (image.close(), true), () => false);
}

/** A picture as it shows now - an image's own bytes, a film's frame on the page - or none, where it cannot be had, or no image can be made of it. */
export async function pictureShown(p: PictureItem): Promise<{ bytes: Uint8Array; media: string } | null> {
  if (p.media === "video/mp4") {
    const png = await filmFrame(p);
    return png ? { bytes: png, media: "image/png" } : null;
  }
  const bytes = pictureBytes(p.sha256);
  return bytes && (await opens(p, bytes)) ? { bytes, media: p.media } : null;
}

/** A picture laid in an SVG of the page, on its level (lib/doc/level). */
export type PictureLaid = PictureOnPage & { level: number };

/** Pictures as an SVG of the page holds them - each its own bytes (`carried` false, for how large the SVG is, without them), where it lies, from the back - and those whose image cannot be had. */
export async function picturesInSvg(pictures: readonly PictureItem[], carried = true): Promise<{ laid: PictureLaid[]; missing: PictureItem[] }> {
  const laid: PictureLaid[] = [];
  const missing: PictureItem[] = [];
  for (const p of pictures) {
    const had = await pictureShown(p);
    if (!had) missing.push(p);
    else laid.push({ href: carried ? `data:${had.media};base64,${toBase64(had.bytes)}` : "", x: p.x, y: p.y, w: p.w, h: p.h, ...(p.turn ? { turn: p.turn } : {}), level: levelOf(p) });
  }
  return { laid, missing };
}

const some = (n: number, one: string, more: string) => (n ? [n === 1 ? `a ${one}` : `${n} ${more}`] : []);
const sentence = (said: string) => `${said.charAt(0).toUpperCase()}${said.slice(1)}.`;

/** What is said of things, by name, that are not in a file or a print, as they cannot be had: "A picture and 2 films could not be read." */
export const couldNotBeRead = (names: readonly string[]) => sentence(`${names.join(" and ")} could not be read`);

/** `couldNotBeRead`, of pictures. */
export function picturesNotHad(missing: readonly Pick<PictureItem, "media">[]): string {
  const films = missing.filter((p) => p.media === "video/mp4").length;
  return couldNotBeRead([...some(missing.length - films, "picture", "pictures"), ...some(films, "film", "films")]);
}

/** What is said of things, by name, that lie on the page and have no drawing in a file, a print or a copy (presenting/notDrawn): "A PDF, 2 texts and a workflow on the page." Null where there are none. */
export const onPageAlone = (names: readonly string[]): string | null =>
  names.length ? sentence(`${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]} on the page`) : null;

/** What an SVG or a PNG leaves out of what it was made of: what lies there that it has no drawing of, by name, and the pictures that cannot be read. Null where nothing is. */
export function notInSvg(of: { left: readonly string[]; missing: readonly Pick<PictureItem, "media">[] }): string | null {
  return [onPageAlone(of.left), of.missing.length ? picturesNotHad(of.missing) : null].filter(Boolean).join(" ") || null;
}
