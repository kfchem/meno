/**
 * What reading a file came to, apart from who reads it (./read), for the
 * document and the page: what a reader found, that one could not read it,
 * and that nothing reads it.
 */
import type { Dropped, NotCarried } from "../io/drawingGiven";
import { checkedStructures, type StructureRead } from "../io/structures";
import type { ReaderOutput } from "./output";

/**
 * Why a file is not read: no plugin added reads it. `suggest` holds the
 * plugins not added that read it, by id - those here, and those on offer
 * online, made for this system - each to add.
 */
export class NotRead extends Error {
  constructor(
    message: string,
    readonly suggest: readonly string[] = [],
  ) {
    super(message);
  }
}

/** What is said of file `name` where nothing here reads its kind. */
export const nothingReads = (name: string) => new NotRead(`No plugin added reads ${name}.`);

/** What one reader found in an output: the reader, by id, its version, and its answer. */
export type Found = { from: string; version: string; output: ReaderOutput };
/** A reader that could not read an output, by id, and why. */
export type Unread = { from: string; why: string };

/** A reader as a molecule keeps it: its id, and its version where it has one ("cclib 1.9rc1"). */
export const readerLine = (f: { from: string; version: string }) => (f.version ? `${f.from} ${f.version}` : f.from);

/** Whether a reader's atoms are those of the geometries: the same elements, in the same order. */
export function sameAtoms(atoms: readonly unknown[] | undefined, of: readonly string[]): boolean {
  return Array.isArray(atoms) && atoms.length === of.length && atoms.every((el, i) => typeof el === "string" && el.toLowerCase() === String(of[i]).toLowerCase());
}

/** The structures of `out`, what `reader` made of the file `called`, checked as the page takes any reader's answer. */
export function structuresFound(out: ReaderOutput | undefined, reader: string, called: string): StructureRead {
  if (!out?.structures) throw new Error(`${reader} found no structure in ${called}.`);
  return checkedStructures(out.structures, called);
}

/** A drawing read from a file: a record made of what a drawing may hold and no more, what of the answer was dropped, and what the reader says it did not carry. */
export type DrawingOfFile = { record: Record<string, unknown>; dropped: Dropped; notCarried: { list: NotCarried[]; more: number } };
