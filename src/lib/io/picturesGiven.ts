/**
 * The pictures a plugin's reader hands over with a drawing (docs/PLUGINS.md,
 * *Pictures*): their bytes come before the answer, in parts on lines of
 * their own (`PartLine`), so that no line the page reads is long, and are
 * gathered here as they come (`picturesComing`); the drawing's `pictures`
 * then says what each is and where it lies. Each is held to that
 * (`picturesGiven`) - its fields, its length, its header, its size in pixels
 * - and one that is not as said is left out alone and counted: nothing else
 * of the drawing rests on it.
 *
 * All of it runs on the page's thread, a part at a time, the page let go on
 * between two; what the browser does off it is a picture's SHA-256
 * (lib/picture/held) and, as it is drawn, its decoding.
 */
import { holdPicture } from "../picture/held";
import { imageInfo, type ImageInfo } from "../picture/image";
import { fieldsRead, ID_MOST, PICTURE_FIELDS, PICTURE_LIMITS } from "./drawingGiven";

/** A part of a picture's bytes, as a worker writes it: which picture's, by the id the drawing's `pictures` has it by; its place among that picture's parts, from 0; and its bytes, in base64. */
export type PartLine = { picture?: unknown; at?: unknown; bytes?: unknown };

/** What a reader is told Meno takes of pictures (`takes` of its question): the most bytes of one, and of all of a file's; and the most letters of base64 on one line. */
export type PicturesTaken = { pictures: { one: number; all: number; part: number } };

/** The pictures of one question, as their parts come. */
export type PicturesComing = {
  /** What the question says Meno takes. */
  readonly takes: PicturesTaken;
  /** A part come. One out of its turn, one that does not read, or one past what is taken: its picture is let go of, whatever comes of it after. */
  part(line: PartLine): void;
  /** All that came let go of: the question is to be asked anew, of a worker started again. */
  again(): void;
  /** The bytes of the picture `id`, let go of here; none, where it did not come whole. */
  taken(id: number): Uint8Array | null;
};

type Limits = Pick<typeof PICTURE_LIMITS, "count" | "one" | "all" | "part">;

/** A part's bytes, of its base64; none, where it is not that. */
function bytesOfPart(text: unknown, most: number): Uint8Array | null {
  if (typeof text !== "string" || !text || text.length > most) return null;
  try {
    const bin = atob(text);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** The pictures of a question about to be asked: none come yet. */
export function picturesComing({ count, one, all, part }: Limits = PICTURE_LIMITS): PicturesComing {
  // (each put in one run of bytes as it comes, so that however small its parts they take no more room; null, one let go of)
  const come = new Map<number, { bytes: Uint8Array; length: number; next: number } | null>();
  let held = 0;
  return {
    takes: { pictures: { one, all, part } },
    part({ picture, at, bytes: text }) {
      if (typeof picture !== "number" || !Number.isSafeInteger(picture) || picture < 1 || picture > ID_MOST) return;
      const was = come.get(picture);
      if (was === null || (!was && come.size >= count)) return;
      const now = was ?? { bytes: new Uint8Array(0), length: 0, next: 0 };
      const bytes = at === now.next ? bytesOfPart(text, part) : null;
      const length = now.length + (bytes?.length ?? 0);
      if (!bytes || length > one || held + bytes.length > all) {
        held -= now.length;
        come.set(picture, null);
        return;
      }
      if (length > now.bytes.length) {
        const more = new Uint8Array(Math.min(one, Math.max(length, 2 * now.bytes.length)));
        more.set(now.bytes.subarray(0, now.length));
        now.bytes = more;
      }
      now.bytes.set(bytes, now.length);
      now.length = length;
      now.next++;
      held += bytes.length;
      come.set(picture, now);
    },
    again() {
      come.clear();
      held = 0;
    },
    taken(id) {
      const got = come.get(id);
      if (!got) return null;
      come.set(id, null);
      held -= got.length;
      return got.length === got.bytes.length ? got.bytes : got.bytes.slice(0, got.length);
    },
  };
}

/** A picture a reader handed over, held for the session, as Meno's record of a copy has one (`PictureItem`). */
export type PictureGiven = { id: number; name: string; sha256: string; media: ImageInfo["media"]; px: [number, number]; x: number; y: number; w: number; h: number; turn?: number };

/**
 * The pictures of a drawing given (`raw`, as sent), each with the bytes that
 * came for it and held for the session, named by its file (`called`) and its
 * place among the file's; how many were not as said, and are left out
 * (`damaged`); and how many fields were dropped of those taken.
 */
export async function picturesGiven(raw: unknown, coming: PicturesComing, called: string): Promise<{ pictures: PictureGiven[]; damaged: number; details: number }> {
  const list = (raw as { pictures?: unknown } | null | undefined)?.pictures;
  if (list == null) return { pictures: [], damaged: 0, details: 0 };
  if (!Array.isArray(list)) return { pictures: [], damaged: 1, details: 0 };
  const pictures: PictureGiven[] = [];
  let details = 0;
  for (const [i, given] of list.slice(0, PICTURE_LIMITS.count).entries()) {
    const { read, dropped } = fieldsRead(PICTURE_FIELDS, given);
    if (!read) continue;
    // (its bytes are had once: of two with one id, the first)
    const p = read as { id: number; x: number; y: number; w: number; h: number; media: string; bytes: number; turn?: number };
    const bytes = coming.taken(p.id);
    if (!bytes || bytes.length !== p.bytes) continue;
    const is = imageInfo(bytes);
    if (is?.media !== p.media || Math.max(is.width, is.height) > PICTURE_LIMITS.side || is.width * is.height > PICTURE_LIMITS.pixels) continue;
    const held = await holdPicture(bytes);
    if (!held) continue;
    details += dropped;
    pictures.push({ id: p.id, name: `${called} ${i + 1}`, sha256: held.sha256, media: held.media, px: [held.width, held.height], x: p.x, y: p.y, w: p.w, h: p.h, ...(p.turn ? { turn: p.turn } : {}) });
  }
  return { pictures, damaged: list.length - pictures.length, details };
}
