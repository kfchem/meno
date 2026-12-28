/**
 * What a file opened or dropped is (lib/io/kinds), told once, by what it
 * holds: among the kinds registered - Meno's, and those of the plugins
 * added, looked at afresh - and those only plugins not added read, as
 * each says it reads (lib/io/kinds `offeredKinds`), so that a file only a
 * plugin not added would read is told as that, and Meno says which plugins
 * would (lib/calc/read `whoReads`). A plugin not added is never looked at. Where
 * nothing it holds tells, a plugin added is asked (`probe`): last, only the
 * plugins added that read such a kind, only where the file's name is one
 * such a kind's files go by - asking starts the plugin, as opening the file
 * would.
 */
import { cataloguedKinds, headOf, kindById, kindOf, kinds, MARK_REACH, probeCandidates, type Kind } from "../io/kinds";
import { readersOf } from "./catalog";
import { addedReaders, readerClient } from "./workers";

/**
 * A calculation's output in a text pasted or chosen - told by its program's
 * banner, as a file's is (`kindOf`), among the kinds of the plugins added and
 * those only plugins not added read - so that it is read as one opened is,
 * by its reader, or said to be what a plugin not added reads: never read in
 * part as coordinates in a text (lib/io/coordinates). None where it is no
 * calculation's output, or nothing in it tells.
 */
export function outputKindIn(text: string): Kind | null {
  const kind = kindOf("", text, [...kinds(), ...cataloguedKinds().filter((k) => !kindById(k.id))]);
  return kind?.output ? kind : null;
}

/** What a file is: told by what it holds, or by a plugin added, asked; or what a plugin not added reads it as. None, where nothing says. `bytes` are the file's, or its first `MARK_REACH`: without them - a text pasted - it is told as no kind that is bytes. */
export async function kindOfFile(name: string, text: string, bytes?: Uint8Array): Promise<Kind | null> {
  // (the plugins added, looked at afresh: their kinds registered)
  await addedReaders().catch(() => null);
  // told among every kind there is to be had - a banner of a kind only a
  // plugin not added reads is still stronger evidence than a molfile's markers -
  // and where that kind is not registered, it is what a plugin not added reads
  const all = [...kinds(), ...cataloguedKinds().filter((k) => !kindById(k.id))];
  const told = kindOf(name, text, all, bytes);
  if (told && !kindById(told.id)) return told;
  return told ?? (await probeKind(name, text, bytes));
}

/** The kind a plugin added says a file is, asked - by its start as text, or, for a kind that is bytes, by its first `MARK_REACH` bytes; none, where none says so. */
export async function probeKind(name: string, text: string, bytes?: Uint8Array): Promise<Kind | null> {
  const candidates = probeCandidates(name);
  if (!candidates.length) return null;
  const added = await addedReaders();
  const head = headOf(text);
  for (const kind of candidates) {
    const start = kind.bytes ? bytes?.subarray(0, MARK_REACH) : head;
    if (start == null) continue;
    for (const p of readersOf(kind.id).filter((r) => !r.builtin && added.has(r.id))) {
      const yes = await readerClient(p)
        .then((c) => c.probe(kind.id, name, start))
        .catch(() => false);
      if (yes) return kind;
    }
  }
  return null;
}
