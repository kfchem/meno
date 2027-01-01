/**
 * Reading a calculation's output (docs/FILE-IO.md): the kind it is, told
 * once (lib/io/kinds); its reader - the one chosen for the kind in
 * Settings, Files, or else Meno where Meno reads it, or else the first
 * added that reads it - whose answer is shown as soon as it comes; and the
 * readers chosen to read it as well, whose results join it as they come,
 * so that a slow one never holds the file up. Every reader's results are
 * kept, each its own; Meno's own forms - the geometries, what the
 * calculation was - are the reader's. What nothing added reads says which
 * plugins not added would, as each says it reads (lib/io/kinds `offeredKinds`).
 */
import type { Kind } from "../io/kinds";
import { useAppSettings } from "../settings/appSettings";
import { alsoReadersFor, anyPluginById, READERS, readerFor, readersUndecided, type FileChoices, type ReaderPlugin } from "./catalog";
import { forThisSystem } from "../plugins/here";
import { onlineEntry } from "../plugins/listed";
import { nothingReads, NotRead, readerLine, sameAtoms, structuresFound, type DrawingOfFile, type Found, type Unread } from "./found";
import type { ReaderOutput } from "./output";
import { checked, combine } from "./together";
import { addedReaders, readerClient, useReaders } from "./workers";
import { publishReading } from "./readings";
import type { StructureRead } from "../io/structures";
import { drawingGiven, notCarriedGiven, type NotCarried } from "../io/drawingGiven";
import { picturesComing, picturesGiven } from "../io/picturesGiven";

export { checked, combine, NotRead, readerLine, sameAtoms, type DrawingOfFile, type Found, type Unread };

/**
 * Who reads a file of `kind`: its reader, and those that read it as well;
 * or why no one can - no reader added reads it - with the plugins not
 * added that read it (`kind.suggest`, as each says it reads). Meno itself
 * names none.
 */
export function whoReads(
  kind: Kind,
  name: string,
  added: ReadonlySet<string>,
  choices: FileChoices,
  readers: readonly ReaderPlugin[] = READERS,
): { reader: ReaderPlugin; also: ReaderPlugin[] } | NotRead {
  const reader = readerFor(kind.id, added, choices, readers);
  if (reader) return { reader, also: alsoReadersFor(kind.id, added, choices, readers) };
  // (several added read it, and nothing says which: the chemist chooses - never the first by its name)
  const undecided = readersUndecided(kind.id, added, choices, readers);
  if (undecided.length) return new NotRead(`${name} (${kind.name}): ${undecided.map((p) => p.name).join(" and ")} each read it - choose which in Settings, Files.`);
  // (a plugin here, not added; or one on offer online, made for this system and this Meno, as its kinds were registered)
  const could = (kind.suggest ?? []).flatMap((id): { id: string; name: string }[] => {
    const p = anyPluginById(id);
    if (p) return !added.has(p.id) && forThisSystem(p) ? [p] : [];
    const entry = onlineEntry(id);
    return entry ? [entry] : [];
  });
  return could.length
    ? new NotRead(`${name} (${kind.name}): ${could.map((p) => p.name).join(" or ")} would read it.`, could.map((p) => p.id))
    : nothingReads(name);
}

/**
 * Reads a calculation's output with its reader, for the molecule to stand
 * on the page as soon as that answers: the output, and the reader that
 * read it. The readers chosen to read it as well read it alongside, and
 * what each finds - or that it could not read it - is put out as it comes,
 * by the output's SHA-256 (./readings), to join the molecule wherever it
 * stands. Where the reader cannot read it, that is said.
 */
export async function readOutput(
  name: string,
  text: string,
  kind: Kind,
  sha256: string,
): Promise<{ output: ReaderOutput; readers: string[] }> {
  const who = whoReads(kind, name, await addedReaders(), useAppSettings.getState().files);
  if (who instanceof Error) throw who;
  const readWith = async (p: ReaderPlugin): Promise<Found> => {
    const client = await readerClient(p);
    return { from: p.id, version: client.version || p.version, output: await client.read(kind.id, name, text) };
  };
  for (const p of who.also) {
    void readWith(p)
      .catch((e: unknown): Unread => ({ from: p.id, why: e instanceof Error ? e.message : String(e) }))
      .then((r) => publishReading(sha256, r));
  }
  const { output, readers } = combine([await readWith(who.reader)]);
  return { output: checked(output, kind, name), readers };
}

/**
 * Reads a structure's file - a MOL, SD, RXN or XYZ file - with its reader,
 * Meno's own unless a plugin added is chosen for its kind, run off the page:
 * what it holds, checked as the page takes any reader's answer.
 */
export async function readStructureFile(name: string, text: string, kind: Kind): Promise<StructureRead> {
  const called = name || "the file";
  // (the plugins added as last looked at: Meno's own reads these without asking)
  const now = useReaders.getState().state;
  const added = new Set(Object.keys(now).filter((id) => now[id] === "added"));
  const who = whoReads(kind, called, added, useAppSettings.getState().files);
  if (who instanceof Error) throw who;
  const out = await (await readerClient(who.reader)).read(kind.id, name, text);
  return structuresFound(out, who.reader.name, called);
}

/**
 * Reads a file of a kind whose reader gives a drawing (`Kind.drawing`):
 * the plugin's answer, held to what a drawing may be (lib/io/drawingGiven)
 * before anything else is done with it. Anything of a calculation's in the
 * answer besides is not looked at. Its reader reads it alone: drawings are
 * not put together. `held` is the file's text, or, of a kind that is
 * bytes, its bytes. The pictures it handed over (lib/io/picturesGiven) are
 * held for the session and in the record, as a copy carries them; those not
 * as said are counted with what was damaged.
 */
export async function readDrawingFile(name: string, held: string | Uint8Array, kind: Kind): Promise<DrawingOfFile> {
  const called = name || "the file";
  // (its text, put back into bytes, would not be the file's)
  if (kind.bytes && typeof held === "string") throw new Error(`${called} (${kind.name}) is read from a file, not from a text.`);
  const who = whoReads(kind, called, await addedReaders(), useAppSettings.getState().files);
  if (who instanceof Error) throw who;
  const coming = picturesComing();
  const out = await (await readerClient(who.reader)).read(kind.id, name, held, coming);
  if (out?.drawing == null) throw new Error(`${who.reader.name} found no drawing in ${called}.`);
  const read = drawingGiven(out.drawing);
  if ("problem" in read) throw new Error(`${called}: ${who.reader.name} gave a drawing ${read.problem === "large" ? `too large for Meno: more than ${read.most}` : "this Meno does not read"}.`);
  const { nearly, curves, bondIds, bracketsOf, ...rest } = read;
  const { list, more } = notCarriedGiven(out.notCarried, { bondIds, bracketsOf });
  const { pictures, damaged, details } = await picturesGiven(out.drawing, coming, called);
  if (pictures.length) rest.record.pictures = pictures;
  rest.dropped.details += details;
  const lost: NotCarried[] = damaged ? [{ what: damaged === 1 ? "picture" : "pictures", count: damaged, how: "damaged" }] : [];
  return { ...rest, notCarried: { list: [...list, ...nearly, ...curves, ...lost], more } };
}
