/**
 * Every kind of file Meno takes in, and the one place that says what a
 * file is (docs/FILE-IO.md). Open, a drop and pasted text all ask here,
 * once; what reads the file then is the kind's - Meno itself, or the
 * readers (lib/calc).
 *
 * Meno knows its own kinds only: its workspace and records, the structure
 * files, and the cube, which it reads itself. It knows no program. Every
 * kind of a program's output is brought by the plugins that read it, in
 * their manifests (lib/plugins/manifest), and registered while a plugin
 * that brings it is added - told by marks, text, never a pattern. A mark
 * that would claim one of Meno's own sample files is refused, so that no
 * plugin takes a molfile for its own.
 *
 * A file is told by what it holds, the strongest evidence first:
 * 1. Meno's own records - a workspace, a structure's record;
 * 2. a program's banner - the one that comes first in the file, where it
 *    holds more than one (an output quoting another program's);
 * 3. an RXN file's or a molfile's markers;
 * 4. a PDB file's records;
 * 5. a cube's layout;
 * 6. an XYZ file's layout.
 * Its name decides only where what it holds does not - a molfile Meno
 * cannot make out is still a molfile, and says why it cannot be read - and
 * a kind its plugin tells, asked (`probe`), is asked about last.
 */
import { create } from "zustand";
import { holdsMark } from "../plugins/declared";
import type { KindDecl, Manifest, Mark, QuotedEnergyDecl, XyzEnergyDecl, XyzStepsDecl } from "../plugins/manifest";
import type { CatalogueEntry } from "../plugins/catalogue";
import type { QuotedTables } from "./coordinates";
import { lettersOf } from "./text";
import sampleSdf from "../../samples/cholesterol.sdf?raw";
import sampleXyz from "../../samples/cholesterol.xyz?raw";
import sampleRxn from "../../samples/diels-alder.rxn?raw";
import samplePdb from "../../samples/cholesterol.pdb?raw";
import { MARK_REACH, type Kind, type PluginGrammar, MENO_KINDS, headOf, kindAmong, extensionOf } from "./kindTold";

export { MARK_REACH, type Kind, type PluginGrammar, MENO_KINDS, headOf, kindAmong, extensionOf } from "./kindTold";

/**
 * A kind of text a plugin knows by its files' names - one it writes, or an
 * input to its program written by hand - coloured by its grammar: told by
 * its name, and, where it says, by what one of its first lines begins with
 * (the manifest's `lines`, each a mark at a line's start).
 */
export type TextKind = { id: string; extensions: readonly string[]; marks: readonly Mark[]; grammar: PluginGrammar };

/** Files of Meno's own kinds a plugin's marks are tried on: a mark one of them holds is not the plugin's to claim. */
const MENO_SAMPLES: readonly string[] = [
  sampleSdf,
  sampleXyz,
  sampleRxn,
  samplePdb,
  '{"format":"meno-workspace","version":1,"atoms":[],"bonds":[],"arrows":[],"pluses":[],"molecules3d":[]}',
  '{"format":"meno-structure","version":1,"atoms":[],"bonds":[]}',
];

/** What of a plugin tells the kinds of file it reads: its manifest's, or - one on offer, not got - its catalogue entry's (`broughtBy`). */
export type Brings = Pick<Manifest, "id" | "kinds" | "reads">;

/** What a plugin on offer, not got, says of the kinds of file it reads: its entry's, as its manifest says them (lib/plugins/catalogue `FileKind`). */
export const broughtBy = (entry: CatalogueEntry): Brings => ({ id: entry.id, reads: entry.reads, kinds: entry.fileKinds.map((k) => ({ ...k, lines: [] })) });

/** A mark refused, and why: the plugin, the kind, the mark, and the kind of Meno's it would have claimed. */
export type Refused = { plugin: string; kind: string; mark: string };

/**
 * The kinds of Meno's and those `manifests` bring: a kind two plugins bring,
 * by one id, is one kind - the first's name, their marks and file names put
 * together - and a plugin's kind of the id of one of Meno's is Meno's. Marks
 * that would claim one of Meno's samples are refused, and said; a kind left
 * with no way to be told is left out.
 */
export function registered(manifests: readonly Brings[]): { kinds: Kind[]; refused: Refused[]; texts: TextKind[] } {
  const samples = MENO_SAMPLES.map(headOf);
  const refused: Refused[] = [];
  const brought = new Map<string, Kind>();
  // (the kinds coloured by their own program's plugin's grammar already: the first such, in Meno's order, as it is the first that reads it)
  const ownGrammar = new Set<string>();
  const own = new Set(Object.values(MENO_KINDS).map((k) => k.id as string));
  for (const m of manifests) {
    // (the kinds it reads: one it only colours or writes is no file Meno takes in by it)
    for (const k of m.kinds.filter((k) => m.reads.includes(k.id))) {
      if (own.has(k.id)) continue;
      const marks = k.marks.filter((mark) => {
        const claims = samples.some((s) => holdsMark(s, mark));
        if (claims) refused.push({ plugin: m.id, kind: k.id, mark: mark.text });
        return !claims;
      });
      if (!marks.length && !k.probe) continue;
      const was = brought.get(k.id);
      brought.set(
        k.id,
        was
          ? {
              ...was,
              extensions: [...new Set([...was.extensions, ...k.extensions])],
              marks: [...(was.marks ?? []), ...marks.filter((x) => !was.marks?.some((y) => y.text === x.text && y.at === x.at))],
              ...(k.probe || was.probe ? { probe: true as const } : {}),
              // (coloured by its own program's plugin's grammar - the first that says its program writes it (`writtenBy`), the
              //  plugin that reads it by default (lib/calc/catalog `readerFor`) - else by the first's that has one)
              ...(k.grammar && k.writtenBy && !ownGrammar.has(k.id) ? { grammar: { plugin: m.id, decl: k.grammar } } : was.grammar ? { grammar: was.grammar } : k.grammar ? { grammar: { plugin: m.id, decl: k.grammar } } : {}),
            }
          : kindFrom(k, marks, m.id),
      );
      if (k.grammar && k.writtenBy) ownGrammar.add(k.id);
    }
  }
  // (the kinds it knows but does not read - those it writes, inputs to its program written by hand - as texts it colours)
  const texts = manifests.flatMap((m) =>
    m.kinds.flatMap((k): TextKind[] =>
      !m.reads.includes(k.id) && k.grammar && k.extensions.length
        ? [{ id: k.id, extensions: k.extensions, marks: k.lines.map((line) => ({ text: line, at: "line-start" as const })), grammar: { plugin: m.id, decl: k.grammar } }]
        : [],
    ),
  );
  return { kinds: [...Object.values(MENO_KINDS), ...brought.values()], refused, texts };
}

/**
 * The kinds of file the plugins offered but not added read, told by their
 * own marks - none of Meno's, nor one a plugin added reads - each with those
 * plugins, by id: what a file no plugin added reads is told as, to name the
 * plugins that would. Worked out from what each plugin says it reads, never
 * from a list of plugins: the one whose program writes the kind (`writtenBy`)
 * first, then the others in Meno's order.
 */
export function offeredKinds(offered: readonly Brings[], added: readonly Brings[]): Kind[] {
  const addedIds = new Set(added.map((m) => m.id));
  const others = offered.filter((m) => !addedIds.has(m.id));
  const known = new Set(registered(added).kinds.map((k) => k.id));
  const writes = (m: Brings, id: string) => !!m.kinds.find((k) => k.id === id)?.writtenBy;
  return registered(others)
    .kinds.filter((k) => !known.has(k.id) && k.marks?.length)
    .map((k) => {
      const readers = others.filter((m) => m.reads.includes(k.id));
      return { ...k, suggest: [...readers.filter((m) => writes(m, k.id)), ...readers.filter((m) => !writes(m, k.id))].map((m) => m.id) };
    });
}

const kindFrom = (k: KindDecl, marks: Mark[], plugin: string): Kind => ({
  id: k.id,
  name: k.name,
  extensions: k.extensions,
  ...(k.gives === "drawing" ? { drawing: true as const, ...(k.bytes ? { bytes: true as const } : {}) } : { output: k.program ? { program: k.program } : {} }),
  ...(marks.length ? { marks } : {}),
  ...(k.probe ? { probe: true as const } : {}),
  ...(k.grammar ? { grammar: { plugin, decl: k.grammar } } : {}),
});

/**
 * The kinds registered: Meno's own, and those the plugins added bring
 * (lib/calc/workers registers them as plugins are added and taken away) -
 * and those only plugins not added read, each with those plugins
 * (`offeredKinds`).
 */
export const useKinds = create<{
  kinds: readonly Kind[];
  texts: readonly TextKind[];
  catalogued: readonly Kind[];
  xyzEnergies: readonly XyzEnergyDecl[];
  xyzSteps: readonly XyzStepsDecl[];
  quotedEnergies: readonly QuotedEnergyDecl[];
  quotedTables: QuotedTables;
}>(() => ({
  kinds: registered([]).kinds,
  texts: [],
  catalogued: [],
  xyzEnergies: [],
  xyzSteps: [],
  quotedEnergies: [],
  quotedTables: { added: [], offered: [] },
}));

/**
 * Registers the kinds `manifests` - the plugins added - bring, with Meno's
 * own, in place of those registered before; and those only plugins not added
 * read (`offeredKinds`): those here, `offered`, and those on offer online
 * and not got, `online` - the plugins here first.
 */
export function registerKinds(manifests: readonly Manifest[], offered: readonly Manifest[] = [], online: readonly CatalogueEntry[] = []): void {
  const { kinds, texts } = registered(manifests);
  const catalogued = offeredKinds([...offered, ...online.filter((e) => !offered.some((m) => m.id === e.id)).map(broughtBy)], manifests);
  // (and how the programs of the plugins added write an XYZ frame's energy, in the order the plugins are - and
  // which of their XYZ files are an optimisation's steps)
  // (and their programs' lines and tables of atoms as papers quote them - and those of the plugins only offered, to say whose
  // a table is that none added reads)
  const tablesOf = (ms: readonly Manifest[]) => ms.flatMap((m) => (m.quotedTables ?? []).map((t) => ({ ...t, plugin: m.name })));
  const notAdded = offered.filter((o) => !manifests.some((m) => m.id === o.id));
  // (and those of the plugins on offer online, not got, as their entries declare them: each with its entry's name)
  const onlineTables = online.filter((e) => !offered.some((m) => m.id === e.id) && !manifests.some((m) => m.id === e.id)).flatMap((e) => e.quotedTables.map((t) => ({ ...t, plugin: e.name })));
  const quotedTables = { added: tablesOf(manifests), offered: [...tablesOf(notAdded), ...onlineTables] };
  useKinds.setState({ kinds, texts, catalogued, xyzEnergies: manifests.flatMap((m) => m.xyzEnergies ?? []), xyzSteps: manifests.flatMap((m) => m.xyzSteps ?? []), quotedEnergies: manifests.flatMap((m) => m.quotedEnergies ?? []), quotedTables });
}

/** The energy lines the programs of the plugins added print, as papers quote them: none, where none is added. */
export function quotedEnergies(): readonly QuotedEnergyDecl[] {
  return useKinds.getState().quotedEnergies;
}

/** The tables of atoms the programs of the plugins added print, as papers quote them - and those only plugins not added declare, each with its plugin's name. */
export function quotedTables(): QuotedTables {
  return useKinds.getState().quotedTables;
}

/** How programs write XYZ files, as their plugins say: a frame's energy on its comment line, and which files' frames are an optimisation's steps. */
export type XyzWays = { energies: readonly XyzEnergyDecl[]; steps: readonly XyzStepsDecl[] };

/**
 * How the programs of the plugins added write XYZ files: nothing said, where none is added. Known on the page alone, where the
 * plugins are registered: a file read off it is read by what its question brings along (lib/calc/builtin).
 */
export function xyzWays(): XyzWays {
  const { xyzEnergies, xyzSteps } = useKinds.getState();
  return { energies: xyzEnergies, steps: xyzSteps };
}

/** The kinds only plugins not added read, each with those plugins (`offeredKinds`): what a file no plugin added reads is told as, to suggest a plugin that would. */
export function cataloguedKinds(): readonly Kind[] {
  return useKinds.getState().catalogued;
}

/** Every kind registered. */
export function kinds(): readonly Kind[] {
  return useKinds.getState().kinds;
}

/** The kinds of text the plugins added know by their files' names. */
export function textKinds(): readonly TextKind[] {
  return useKinds.getState().texts;
}

/** The kind of that id, among those registered or `among`. */
export function kindById(id: string, among: readonly Kind[] = kinds()): Kind | undefined {
  return among.find((k) => k.id === id);
}

/** What a file is, from what it holds and then its name, among the kinds registered or `among`; null where neither says - text, say, a kind no plugin added brings, or one only its plugin tells (`probeCandidates`). `bytes` are the file's, or its first: a kind that is bytes is told by them alone, so never where what is asked about is a text pasted. */
export function kindOf(name: string, text: string, among: readonly Kind[] = kinds(), bytes?: Uint8Array): Kind | null {
  const letters = bytes && among.some((k) => k.bytes) ? headOf(lettersOf(bytes.subarray(0, MARK_REACH))) : null;
  return kindAmong(name, text, among, letters);
}

/** The kinds a plugin could tell a file to be, asked: those told by asking, whose files go by its name's extension. */
export function probeCandidates(name: string, among: readonly Kind[] = kinds()): Kind[] {
  const ext = extensionOf(name);
  return ext ? among.filter((k) => k.probe && k.extensions.includes(ext)) : [];
}
