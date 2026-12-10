/**
 * How each set of a PDF's compounds stands as it fills (docs/PDF.md, *A
 * PDF's compounds as a set*; ./compoundSetFill): for its table, and for the
 * column, which keeps it open as a table while it is still empty - its
 * first pages being read. By workspace: two open at once each have a set 1.
 */
import { create } from "zustand";

/** How a set of a PDF's compounds stands as it fills: its PDF; how many pages have been read, of how many; how many numbered structures could not be read, and on which pages. */
export type CompoundFill = { sha256: string; pdf: number; read: number; of: number; unread: { label: string; page: number }[] };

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
