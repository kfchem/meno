/**
 * Which entry a rendered picture is of (`PictureItem.entry`), in a workspace's file (docs/FILE-IO.md): written only where the slides
 * have steps, so that a file without them is as it was; and never which molecule on the page it was rendered of, whose id is of this
 * page while it is open - opened, a file's molecules are numbered anew, and another would have it.
 */
import type { EntryMark, PictureItem } from "../store/types";

/** The pictures as a file holds them; `marks`, the slides have steps. */
export const picturesSaved = (pictures: readonly PictureItem[], marks: boolean): PictureItem[] =>
  pictures.map((p) => {
    if (!p.entry) return p;
    const { entry, ...rest } = p;
    const { from: _, ...told } = entry;
    return marks ? { ...rest, entry: told } : rest;
  });

/** What a file or a copy says of which entry a picture is of, as far as it reads. */
export function entryMarkOf(v: unknown): EntryMark | null {
  const e = v as { at?: unknown; made?: unknown; is?: unknown } | null | undefined;
  const reads = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{32}$/.test(x);
  if (!e || !reads(e.at)) return null;
  return { at: e.at, ...(reads(e.made) ? { made: e.made } : {}), ...(reads(e.is) ? { is: e.is } : {}) };
}
