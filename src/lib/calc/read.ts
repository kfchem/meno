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
import { onlineEntry } from "../plugins/online";
import { frameReads, givenResults, marksOf, OUTPUT_SCHEMA, type ReaderOutput } from "./output";
import { readResults, type Result } from "./results";
import { addedReaders, readerClient, useReaders } from "./workers";
import { publishReading } from "./readings";
import { checkedStructures, type StructureRead } from "../io/structures";
import { drawingGiven, notCarriedGiven, type Dropped, type HChosen, type NotCarried } from "../io/drawingGiven";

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
    : new NotRead(`No plugin added reads ${name}.`);
}

/** What was read, where it has a geometry to stand on the page; or why it is no use. */
export function checked(output: ReaderOutput, kind: Kind, name: string): ReaderOutput {
  if (!output.atoms?.length || !output.frames?.some((f) => f.length === 3 * output.atoms.length)) {
    throw new Error(
      `${name} (${kind.name}) holds no geometry for its molecule: ${kind.output?.program ?? "the program"} can leave it to another file. Open that one (its .xyz, say) to see the molecule.`,
    );
  }
  return output;
}

/** What one reader found in an output: the reader, by id, its version, and its answer. */
export type Found = { from: string; version: string; output: ReaderOutput };
/** A reader that could not read an output, by id, and why. */
export type Unread = { from: string; why: string };

/** A reader as a molecule keeps it: its id, and its version where it has one ("cclib 1.9rc1"). */
export const readerLine = (f: { from: string; version: string }) => (f.version ? `${f.from} ${f.version}` : f.from);

/**
 * What readers found in one output, put together - `found` in the order
 * their findings count, where two find the same thing. The geometries are
 * the first's that gives any; a reader whose atoms are not those, in that
 * order, is left out, since nothing it says of them could be placed. Each
 * frame's energy, and each thing the calculation was, are the first's
 * that gives them; every reader's results are kept, each with the reader
 * it came from - a name is its reader's own, matched against no other's -
 * the first's first. What belongs to frames is kept only from a reader that
 * read as many as the geometries are - and so are the imaginary frequencies
 * the program judged the last of them has (none judged, `[]`, as well as
 * some: a mark that it is no minimum) - and what the program warned of, the
 * first's that gives any; and each geometry's population and degeneracy,
 * from one that read as many. Also: the readers whose findings were put
 * together.
 */
export function combine(found: readonly Found[]): { output: ReaderOutput; readers: string[] } {
  const framesOf = (o: ReaderOutput) =>
    Array.isArray(o.frames) ? o.frames.filter((f) => frameReads(f, o.atoms?.length ?? 0)) : [];
  const base = found.find((f) => f.output.atoms?.length && framesOf(f.output).length);
  if (!base) return { output: found[0]?.output ?? { atoms: [], frames: [] }, readers: [] };
  const atoms = base.output.atoms;
  const frames = framesOf(base.output);
  const taken = found.filter((f) => f === base || sameAtoms(f.output.atoms, atoms));
  const sameFrames = (o: ReaderOutput) => framesOf(o).length === frames.length;
  const first = <T>(pick: (o: ReaderOutput) => T | null | undefined): T | undefined =>
    taken.map((f) => pick(f.output)).find((v) => v != null && v !== "") ?? undefined;
  // (which geometries an optimisation or a scan converged on, by the first reader that marks them - of those that
  // read, each its own mark: one that does not read left out with its mark, never all marks with it)
  const marking = taken.find((f) => sameFrames(f.output) && marksOf(f.output));
  const marks = marking ? marksOf(marking.output) : null;
  const results: Result[] = taken.flatMap((f) => readResults(givenResults(f.output), atoms.length, sameFrames(f.output) ? frames.length : 0, f.from));
  const perFrame = <K extends "populations" | "degeneracies">(pick: (o: ReaderOutput) => ReaderOutput[K], key: K) => {
    const v = first((o) => {
      const got = pick(o);
      return sameFrames(o) && got?.length === frames.length ? got : null;
    });
    return v ? { [key]: v } : {};
  };
  const imaginary = taken.find((f) => sameFrames(f.output) && Array.isArray(f.output.imaginary))?.output.imaginary;
  const warnings = first((o) => (Array.isArray(o.warnings) && o.warnings.length ? o.warnings : null));
  const masses = first((o) => (Array.isArray(o.masses) && o.masses.length === atoms.length ? o.masses : null));
  return {
    output: {
      schema: OUTPUT_SCHEMA,
      program: first((o) => o.program),
      version: first((o) => o.version),
      method: first((o) => o.method),
      basis: first((o) => o.basis),
      solvation: first((o) => o.solvation),
      charge: first((o) => o.charge),
      multiplicity: first((o) => o.multiplicity),
      optimised: first((o) => o.optimised),
      atoms,
      // (each atom's mass as the program used it, from the first that gives one to each)
      ...(masses ? { masses } : {}),
      frames,
      energies: first((o) => (sameFrames(o) && o.energies?.length === frames.length ? o.energies : null)),
      // (each geometry's population and degeneracy, where a reader gives them - of these geometries, as energies are)
      ...perFrame((o) => o.populations, "populations"),
      ...perFrame((o) => o.degeneracies, "degeneracies"),
      ...(marks ? { converged: marks.converged, ...(marks.unmarked ? { unmarked: marks.unmarked } : {}) } : {}),
      // (the program's own verdicts on the run: left out here, a saddle point read through a reader was never marked one)
      ...(imaginary ? { imaginary } : {}),
      ...(warnings ? { warnings } : {}),
      results,
      // (of a file of several jobs, its jobs as its reader read them: each opens as a molecule of its own)
      ...(base.output.job ? { job: base.output.job } : {}),
      ...(Array.isArray(base.output.jobs) && base.output.jobs.length > 1 ? { jobs: base.output.jobs } : {}),
    },
    readers: taken.map(readerLine),
  };
}

/** Whether a reader's atoms are those of the geometries: the same elements, in the same order. */
export function sameAtoms(atoms: readonly unknown[] | undefined, of: readonly string[]): boolean {
  return Array.isArray(atoms) && atoms.length === of.length && atoms.every((el, i) => typeof el === "string" && el.toLowerCase() === String(of[i]).toLowerCase());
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
  if (!out?.structures) throw new Error(`${who.reader.name} found no structure in ${called}.`);
  return checkedStructures(out.structures, called);
}

/** A drawing read from a file: a record made of what a drawing may hold and no more, what of the answer was dropped, what the reader says it did not carry - and, with it, what Meno drew as the nearest there is - and the H the file does not place (`chosen`) and the captions placed by where their words start (`starts`). */
export type DrawingOfFile = { record: Record<string, unknown>; dropped: Dropped; notCarried: { list: NotCarried[]; more: number }; chosen: HChosen[]; starts: number[] };

/**
 * Reads a file of a kind whose reader gives a drawing (`Kind.drawing`):
 * the plugin's answer, held to what a drawing may be (lib/io/drawingGiven)
 * before anything else is done with it. Anything of a calculation's in the
 * answer besides is not looked at. Its reader reads it alone: drawings are
 * not put together. `held` is the file's text, or, of a kind that is
 * bytes, its bytes.
 */
export async function readDrawingFile(name: string, held: string | Uint8Array, kind: Kind): Promise<DrawingOfFile> {
  const called = name || "the file";
  // (its text, put back into bytes, would not be the file's)
  if (kind.bytes && typeof held === "string") throw new Error(`${called} (${kind.name}) is read from a file, not from a text.`);
  const who = whoReads(kind, called, await addedReaders(), useAppSettings.getState().files);
  if (who instanceof Error) throw who;
  const out = await (await readerClient(who.reader)).read(kind.id, name, held);
  if (out?.drawing == null) throw new Error(`${who.reader.name} found no drawing in ${called}.`);
  const read = drawingGiven(out.drawing);
  if ("problem" in read) throw new Error(`${called}: ${who.reader.name} gave a drawing ${read.problem === "large" ? `too large for Meno: more than ${read.most}` : "this Meno does not read"}.`);
  const { nearly, bondIds, ...rest } = read;
  const { list, more } = notCarriedGiven(out.notCarried, bondIds);
  return { ...rest, notCarried: { list: [...list, ...nearly], more } };
}
