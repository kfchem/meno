/**
 * How each set of a PDF's compounds stands as it fills (docs/PDF.md, *A
 * PDF's compounds as a set*; ./compoundSetFill): for its table, and for the
 * column, which keeps it open as a table while it is still empty - its
 * first pages being read. By workspace: two open at once each have a set 1.
 */
import { create } from "zustand";

/**
 * How a set of a PDF's compounds stands as it fills: its PDF; how many pages have been read, of how many, and whether they are being
 * read now; how many numbered structures could not be read, and on which pages; and the page of each figure read that is a picture,
 * whose structures are not taken.
 */
export type CompoundFill = { sha256: string; pdf: number; read: number; of: number; reading: boolean; unread: { label: string; page: number }[]; pictures: number[] };

/** What a set's table head says of its PDF being read: the page it is on, while its pages are being read - nothing once none is left to read, a page that could not be read included. */
export const fillReading = (fill: CompoundFill | undefined): string | null =>
  fill?.reading && fill.read < fill.of ? `reading p. ${Math.min(fill.read + 1, fill.of)} of ${fill.of}` : null;

/** What a set's table head says of the figures that are pictures, which gives none of their structures - and, resting on it, their pages: nothing where there is none. */
export function fillPictures(fill: CompoundFill | undefined): { said: string; pages: string } | null {
  const n = fill?.pictures.length ?? 0;
  if (!n) return null;
  return { said: `${n.toLocaleString("en-US")} ${n === 1 ? "figure is a picture" : "figures are pictures"}`, pages: [...new Set(fill!.pictures.map((p) => `p. ${p + 1}`))].join(", ") };
}

/** Each set of a PDF's compounds filling - or filled - this session, by its workspace and id (`fillKey`). */
export const useCompoundFills = create<{ fills: Record<string, CompoundFill> }>(() => ({ fills: {} }));

const serials = new WeakMap<object, number>();
let nextSerial = 1;
/** A set's key among those filling: its workspace's document, by a number of its own this session, and its id. */
export function fillKey(doc: object, id: number): string {
  let n = serials.get(doc);
  if (n == null) serials.set(doc, (n = nextSerial++));
  return `${n}:${id}`;
}

/** How set `id` of a workspace's document stands as it fills, where it is one of a PDF's compounds filling this session. */
export const fillOf = (fills: Record<string, CompoundFill>, doc: object | undefined, id: number): CompoundFill | undefined => (doc ? fills[fillKey(doc, id)] : undefined);

/** Whether set `id` of a workspace's document is one of a PDF's compounds filling this session: read as a table, empty or not. */
export const isFilling = (doc: object | undefined, id: number): boolean => !!fillOf(useCompoundFills.getState().fills, doc, id);
