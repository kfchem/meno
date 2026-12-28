/**
 * The readers Meno knows of (docs/PLUGINS.md, docs/FILE-IO.md): the plugins
 * on offer, each from its manifest in its folder (lib/plugins/known) - those
 * Meno carries, for now; a list fetched online needs a way to trust it, and
 * comes later - and Meno itself, which reads some kinds under the same
 * contract (./menoReads). The kinds a plugin brings are registered while it
 * is added (lib/io/kinds, ./workers); those of every plugin on offer are
 * looked at only to say which plugin would read a file nothing added reads.
 *
 * A reader is known by its id. What it gave - results, the readers a
 * molecule was read by - keeps the id; its name is looked up only to show
 * it.
 */
import { lockOf, WORKER, type DownloadDecl, type InstalledDecl, type LookDecl, type Manifest, type MotionDecl, type PackageBytes, type PresetsDecl, type StepDecl, type System, type UsesDecl, type WriteDecl } from "../plugins/manifest";
import type { Option } from "../options";
import { listedName, MANIFESTS, onPluginsChanged, PLUGINS_ROOT } from "../plugins/known";
import { dependencyOrder, dependentsOf, dependsRefused, filesRefused, filesTaken, missingWhy, stoppedWhy, type DependDecl, type InterfaceDecl } from "../plugins/depends";
import type { RoleId } from "../plugins/roles";
import type { AcceptsDecl } from "../plugins/accepts";
import { MENO_READS } from "./menoReads";
import { cataloguedKinds, kindById, MENO_KINDS, registered, type Kind } from "../io/kinds";

type Described = {
  id: string;
  name: string;
  /** Its own version (docs/PLUGINS.md, *Versions*); Meno's own, none. */
  version: string;
  /** The programs and libraries it wraps, each with the version its lock or pin fixes. */
  uses: readonly UsesDecl[];
  /** One line on what it is. */
  description: string;
  licence: string;
  homepage: string;
};
type ReaderBase = Described & {
  /** The kinds it reads, by id. */
  reads: readonly string[];
  /** Of those, the kinds one of its own programs writes (its manifest's `writtenBy`): its own program's output, which it reads unless another is chosen. */
  ownKinds?: readonly string[];
};
/** What any plugin says besides what it runs: the systems it can be added on, the plugins it uses, the interfaces it declares and what it brings through another's. */
type Brings = {
  /** The systems it can be added on; none, every one. */
  systems: readonly System[];
  /** The other plugins it uses, where it declares any: each by id, with the versions it works with and the programs and interfaces of it it uses (lib/plugins/depends). */
  depends?: readonly DependDecl[];
  /** The interfaces it declares, for other plugins to use it through. */
  interfaces?: readonly InterfaceDecl[];
  /** What it brings another plugin through that one's interface (lib/plugins/manifest `PresetsDecl`). */
  presets?: PresetsDecl;
};
/** A plugin that runs something: what it reads and writes, the roles it fills besides, and what it runs - a worker in a Python environment of its own. */
export type PythonPlugin = ReaderBase &
  Brings & {
    builtin?: undefined;
    /** The roles it fills besides reading files (lib/plugins/roles). */
    roles: readonly RoleId[];
    /** The kinds it writes (lib/io/writers): none of Meno's, which Meno writes itself. */
    writes: readonly WriteDecl[];
    /** The options it takes for the roles it fills, by role (Settings, where each role is chosen). */
    roleOptions: Partial<Record<RoleId, readonly Option[]>>;
    /** The roles whose search takes how many to try, which Meno sends (the conformers role's: lib/chem/conformersSought). */
    roleTries: readonly RoleId[];
    /** Of those, the roles whose search gives another set of tries for each draw Meno asks for, so that it can ask in rounds (`draw`: lib/plugins/manifest `RoleDecl.draws`). */
    roleDraws: readonly RoleId[];
    /** Of those that take a number of tries, the roles whose search takes a share of them free of its own rules for torsions, where any does: Meno always asks it so (lib/plugins/searchFree; lib/plugins/manifest `RoleDecl.free`). */
    roleFree?: readonly RoleId[];
    /** The looks it can make for a role, by role, where it declares any (Render: docs/RENDER.md). */
    roleLooks: Partial<Record<RoleId, readonly LookDecl[]>>;
    /** The motions it makes of a film for a role, by role, where it declares any (Render: docs/RENDER.md). */
    roleMotions: Partial<Record<RoleId, readonly MotionDecl[]>>;
    /** The programs it runs for a role, by role, where it runs one as a job (Render). */
    rolePrograms: Partial<Record<RoleId, readonly string[]>>;
    /** The confidence of its model's below which what it reads for a role is unsure, by role, where it declares one (Structures read from pictures). */
    roleUnsure: Partial<Record<RoleId, number>>;
    /** The hosts it talks to for a role, by role, where the role has them (Talking with a model): its only way out, read again by the backend from its manifest in place. */
    roleHosts?: Partial<Record<RoleId, readonly string[]>>;
    /** What text it takes for a role, by role, where it declares it (A structure found by its name: lib/plugins/accepts); none declared, every name. */
    roleAccepts?: Partial<Record<RoleId, AcceptsDecl>>;
    /** The roles whose model is given a picture as a picture (`pictures`: lib/plugins/manifest `RoleDecl.pictures`) - Talking with a model's alone. */
    rolePictures?: readonly RoleId[];
    /** The kinds of a workflow's step it fills (docs/WORKFLOWS.md). */
    steps: readonly StepDecl[];
    /** The programs installed separately that its steps run: found or located, never fetched (lib/plugins/installed). */
    installed: readonly InstalledDecl[];
    /** The files it needs downloaded besides its environment - a model's weights - fetched as it is set up (src-tauri/src/plugfiles.rs). */
    downloads: readonly DownloadDecl[];
    /** About how much room its environment takes once set up, in bytes, as measured (its manifest's `setUpBytes`). */
    setUpBytes?: number;
    /** About how much the packages of its environment are to download, by system (its manifest's `packageBytes`). */
    packageBytes?: readonly PackageBytes[];
    /** Its Python environment's profile, and its lock and worker, in its folder among Meno's resources. */
    profile: `plugin-${string}`;
    lock: string;
    worker: string;
    /** What makes its environment: uv from PyPI (unsaid), or pixi - its lock a pixi.lock - where it needs conda-forge. */
    env?: "pixi";
    /** The requests of its worker that can take long, by name, where its manifest says (lib/plugins/long). */
    long?: readonly string[];
  };
/** A plugin that runs nothing: what it brings is data, used by Meno. Nothing to download, nothing to start; added or taken away at once. */
export type DataPlugin = Described & Brings & { builtin?: undefined; data: true };
/** A plugin, whether it runs something or not. */
export type Plugin = PythonPlugin | DataPlugin;
/** Meno itself, reading what it reads under the readers' contract: nothing to add or take away, nothing downloaded. */
export type MenoReader = ReaderBase & { builtin: true };
export type ReaderPlugin = PythonPlugin | MenoReader;

/** Whether a plugin runs something - a worker in an environment of its own - rather than bring data alone. */
export const runs = (p: Plugin): p is PythonPlugin => !("data" in p);

const MENO_IDS: ReadonlySet<string> = new Set(Object.values(MENO_KINDS).map((k) => k.id));

const brings = (m: Manifest): Brings => ({
  systems: m.systems,
  ...(m.depends ? { depends: m.depends } : {}),
  ...(m.interfaces ? { interfaces: m.interfaces } : {}),
  ...(m.presets ? { presets: m.presets } : {}),
});

/** A plugin, from its manifest. */
export const pluginOf = (m: Manifest): Plugin => {
  const described = { id: m.id, name: m.name, version: m.version, uses: m.uses, description: m.description, licence: m.licence, homepage: m.homepage };
  if (!m.environment) return { ...described, ...brings(m), data: true };
  return {
    ...described,
    ...brings(m),
    // (its own kinds, and Meno's: never another plugin's, which it does not know)
    reads: m.reads.filter((id) => MENO_IDS.has(id) || m.kinds.some((k) => k.id === id)),
    // (of those, its own program's output: a kind one of its programs writes)
    ownKinds: m.reads.filter((id) => m.kinds.some((k) => k.id === id && k.writtenBy)),
    roles: m.roles.map((r) => r.role),
    writes: m.writes.filter((w) => !MENO_IDS.has(w.id)),
    steps: m.steps,
    installed: m.installed,
    downloads: m.downloads,
    ...(m.setUpBytes ? { setUpBytes: m.setUpBytes } : {}),
    ...(m.packageBytes ? { packageBytes: m.packageBytes } : {}),
    roleOptions: Object.fromEntries(m.roles.filter((r) => r.options.length).map((r) => [r.role, r.options])),
    roleTries: m.roles.filter((r) => r.tries).map((r) => r.role),
    roleDraws: m.roles.filter((r) => r.tries && r.draws).map((r) => r.role),
    ...(m.roles.some((r) => r.tries && r.free) ? { roleFree: m.roles.filter((r) => r.tries && r.free).map((r) => r.role) } : {}),
    roleLooks: Object.fromEntries(m.roles.filter((r) => r.looks?.length).map((r) => [r.role, r.looks!])),
    roleMotions: Object.fromEntries(m.roles.filter((r) => r.motions?.length).map((r) => [r.role, r.motions!])),
    rolePrograms: Object.fromEntries(m.roles.filter((r) => r.programs.length).map((r) => [r.role, r.programs])),
    roleUnsure: Object.fromEntries(m.roles.filter((r) => r.unsure).map((r) => [r.role, r.unsure!.below])),
    ...(m.roles.some((r) => r.hosts) ? { roleHosts: Object.fromEntries(m.roles.filter((r) => r.hosts).map((r) => [r.role, r.hosts!])) } : {}),
    ...(m.roles.some((r) => r.accepts) ? { roleAccepts: Object.fromEntries(m.roles.filter((r) => r.accepts).map((r) => [r.role, r.accepts!])) } : {}),
    ...(m.roles.some((r) => r.pictures) ? { rolePictures: m.roles.filter((r) => r.pictures).map((r) => r.role) } : {}),
    profile: `plugin-${m.id}`,
    // (in the folder of its version in use, in Meno's local data folder: lib/plugins/known)
    lock: `${PLUGINS_ROOT}/${m.id}/${m.version}/${lockOf(m.environment)}`,
    worker: `${PLUGINS_ROOT}/${m.id}/${m.version}/${WORKER}`,
    ...(m.environment === "pixi" ? { env: "pixi" as const } : {}),
    ...(m.long ? { long: m.long } : {}),
  };
};

/**
 * The plugins Meno knows of refused for the plugins they use, each with why
 * (lib/plugins/depends `dependsRefused`): one that uses a plugin Meno does
 * not know, or a program it does not declare, and every one of a circle.
 * Not offered.
 */
export let DEPENDS_REFUSED: ReadonlyMap<string, string> = new Map();

/** Every plugin Meno knows of, in Meno's order: those that run something, and those that bring data alone. */
export let ALL_PLUGINS: readonly Plugin[] = [];

/** The plugins Meno knows of that run something, in Meno's order: each that reads or writes something, or fills a role or a kind of step. */
export let PLUGINS: readonly PythonPlugin[] = [];

/** The plugins that read files. */
export let READER_PLUGINS: readonly PythonPlugin[] = [];

/** The plugins that write files. */
export let WRITER_PLUGINS: readonly PythonPlugin[] = [];

/** A plugin of that id, whether it runs something or not. */
export const anyPluginById = (id: string): Plugin | undefined => ALL_PLUGINS.find((p) => p.id === id);

/** A plugin's name, by its id: the one Meno knows of, or else the list of plugins online's - one used, not got yet - or else its id. */
export const pluginName = (id: string): string => anyPluginById(id)?.name ?? listedName(id) ?? id;

/** What a plugin not added is called where the chemist is told of it: its name as Settings, Plugins shows it - the one Meno knows of, or else the list of plugins online's - and, where Meno knows neither, "a plugin Meno does not know the name of": never its id. */
export const absentName = (id: string): string => anyPluginById(id)?.name ?? listedName(id) ?? UNNAMED_PLUGIN;

/** Where plugins are added, said where one is needed that Meno knows no name of (`absentName`): what the chemist can do. */
export const PLUGINS_ADDED_WHERE = "plugins are added in Settings, Plugins";

/** A plugin Meno knows no name of, said (`absentName`). */
export const UNNAMED_PLUGIN = "a plugin Meno does not know the name of";

/** The plugin of that id. */
export const pluginById = (id: string): PythonPlugin | undefined => PLUGINS.find((p) => p.id === id);

/** The manifests of the plugins offered: what the use of plugins is worked out from. */
let OFFERED: readonly Manifest[] = [];

/** The plugins a plugin uses, and those they use in turn, in the order they are set up - each before any that uses it. */
export const pluginsUsedBy = (id: string): Plugin[] => dependencyOrder(id, OFFERED).flatMap((m) => anyPluginById(m.id) ?? []);

/** The plugins that use a plugin, and those that use them in turn, in the order they are taken away - each before the one it uses. */
export const pluginsUsing = (id: string): Plugin[] => dependentsOf(id, OFFERED).flatMap((m) => anyPluginById(m.id) ?? []);

/** The version of a plugin's interface, by the plugin's id and the interface's, as that plugin declares it; none, where it declares none. */
const interfaceVersion = (plugin: string, id: string) => anyPluginById(plugin)?.interfaces?.find((i) => i.id === id)?.version;

/**
 * Why a plugin added is stopped - a plugin it uses not added, or added of a
 * version it does not work with - in words; none, where it may run. `added`:
 * the plugins added, by id.
 */
export function stoppedOf(p: Plugin, added: ReadonlySet<string>): string | null {
  const m = manifestOf(p.id);
  if (!m) return null;
  return stoppedWhy(m, (id) => (added.has(id) ? anyPluginById(id)?.version : undefined), absentName, interfaceVersion);
}

/** What an added plugin brings another through its interface: by whom, and what. */
export type Offered = { from: Plugin; presets: PresetsDecl };

/**
 * What the plugins added bring plugin `p` through its interfaces (docs/PLUGINS.md, *Presets*): each one's presets - only of a
 * plugin added, not stopped, whose presets are for `p`, through an interface `p` declares - in Meno's order. `added`: the
 * plugins added, by id.
 */
export function presetsFor(p: Plugin, added: ReadonlySet<string>): Offered[] {
  if (!added.has(p.id) || stoppedOf(p, added)) return [];
  return ALL_PLUGINS.flatMap((q) => {
    const pre = q.presets;
    if (!pre || pre.for !== p.id || !added.has(q.id) || !p.interfaces?.some((i) => i.id === pre.interface) || stoppedOf(q, added)) return [];
    return [{ from: q, presets: pre }];
  });
}

/**
 * Why a plugin a job of `p` needs (by id) is not there - not added, or not of
 * a version `p` works with - in words; none, where it is. One `p` does not
 * say it uses, or uses for no program, said so.
 */
export function neededWhy(p: PythonPlugin, id: string, added: ReadonlySet<string>): string | null {
  const d = p.depends?.find((x) => x.plugin === id);
  if (!d || !d.programs.length) return `${p.name} asked for ${id}'s program, which it does not say it uses`;
  return missingWhy(d, (x) => (added.has(x) ? anyPluginById(x)?.version : undefined), pluginName);
}

/**
 * The kinds of file a step of `p` of kind `kind` takes besides what comes in (its `files`), as it may be given them now: of
 * another plugin's kinds it uses, only while that plugin is added, of a version it works with (`added`: the plugins added).
 */
export function stepFiles(p: PythonPlugin, kind: string, added: ReadonlySet<string>): string[] {
  const files = p.steps.find((s) => s.kind === kind)?.files ?? [];
  const m = manifestOf(p.id);
  return m ? filesTaken(m, files, (id) => (added.has(id) ? anyPluginById(id)?.version : undefined), pluginName) : files;
}

/**
 * Why a kind of file of another plugin's that a step of `p` uses (its `depends`' `kinds`) is not taken now, that plugin added
 * but of a version `p` does not work with - each a line, as Settings says it on `p` ("Gaussian formatted checkpoint is not
 * taken: Needs Gaussian interface from 0.4.0 to before 1.0.0; 1.2.0 is added"). One not added says nothing here: `p`'s line
 * of the plugins it uses says it is taken where that one is added.
 */
export function kindsNotTaken(p: Plugin, added: ReadonlySet<string>): string[] {
  const version = (id: string) => (added.has(id) ? anyPluginById(id)?.version : undefined);
  return (manifestOf(p.id)?.depends ?? []).flatMap((d) => {
    if (!d.kinds?.length || !added.has(d.plugin)) return [];
    const why = missingWhy(d, version, pluginName);
    return why ? d.kinds.map((k) => `${manifestOf(d.plugin)?.kinds.find((x) => x.id === k)?.name ?? k} is not taken: ${why}`) : [];
  });
}

/** The plugins that fill a role, in Meno's order. */
export const pluginsFilling = (role: RoleId): PythonPlugin[] => PLUGINS.filter((p) => p.roles.includes(role));

/** The manifest of a plugin Meno knows of. */
export const manifestOf = (id: string): Manifest | undefined => MANIFESTS.find((m) => m.id === id);

/**
 * The marks of the plugins Meno carries refused - each would have claimed
 * one of Meno's own files - added or not: said in Settings, Plugins.
 */
export let REFUSED: ReturnType<typeof registered>["refused"] = registered([]).refused;

/** The kind of that id: registered, or else one the catalogue of a plugin added names. */
export const anyKindById = (id: string): Kind | undefined => kindById(id) ?? kindById(id, cataloguedKinds());

/**
 * Meno's own reading, as a reader: what it reads under the contract, in its
 * worker (./menoReads) - RXN, MOL, SD and XYZ files, and the cube - and,
 * besides, its own workspace, which is no reader's to read but Meno's
 * core's (docs/FILE-IO.md, *The line*).
 */
export const MENO: MenoReader = {
  id: "meno",
  name: "Meno",
  version: "",
  uses: [],
  description: "",
  licence: "",
  homepage: "",
  reads: [MENO_KINDS.workspace.id, ...Object.keys(MENO_READS)],
  builtin: true,
};

/** Every reader: Meno's own, then the plugins, in Meno's order. */
export let READERS: readonly ReaderPlugin[] = [MENO];

/** All of the above worked out again from the plugins Meno knows of now (lib/plugins/known): as it starts, and each time they change. */
function workOut(): void {
  DEPENDS_REFUSED = new Map([...filesRefused(MANIFESTS, new Set(Object.values(MENO_KINDS).map((k) => k.id as string))), ...dependsRefused(MANIFESTS)]);
  ALL_PLUGINS = MANIFESTS.filter((m) => !DEPENDS_REFUSED.has(m.id)).map(pluginOf);
  PLUGINS = ALL_PLUGINS.filter(runs).filter((p) => p.reads.length || p.roles.length || p.writes.length || p.steps.length);
  READER_PLUGINS = PLUGINS.filter((p) => p.reads.length);
  WRITER_PLUGINS = PLUGINS.filter((p) => p.writes.length);
  OFFERED = MANIFESTS.filter((m) => !DEPENDS_REFUSED.has(m.id));
  REFUSED = registered(MANIFESTS).refused;
  READERS = [MENO, ...READER_PLUGINS];
}
workOut();
onPluginsChanged(workOut);

/** The reader of that id. */
export function readerById(id: string, readers: readonly ReaderPlugin[] = READERS): ReaderPlugin | undefined {
  return readers.find((r) => r.id === id);
}

/** A reader's id, from a reader as a molecule keeps it: its id and version, "cclib 1.9rc1"; Meno's own, "meno". */
export function readerIdOfLine(line: string): string {
  return line.split(" ")[0];
}

/** A reader's name, as the chemist knows it, by its id; one Meno does not know, by its id. */
export function readerNameOf(id: string | undefined, readers: readonly ReaderPlugin[] = READERS): string {
  if (!id) return "";
  return readerById(id, readers)?.name ?? id;
}

/** The readers that read a kind, in Meno's order: Meno first, where it reads it. */
export function readersOf(kind: string, readers: readonly ReaderPlugin[] = READERS): ReaderPlugin[] {
  return readers.filter((p) => p.reads.includes(kind));
}

/** Who reads a kind, as the chemist has it in Settings, Files: its reader, and the readers that add to it. */
export type FileChoices = {
  /** The reader chosen for a kind, by the kind's id. */
  read: Record<string, string>;
  /** The readers that read a kind as well, their results added, by the kind's id. */
  also: Record<string, string[]>;
};

/**
 * The reader of a kind: the one chosen for it, where it is added and reads
 * it; else Meno, where Meno reads it - Meno keeps its kinds; else the plugin
 * added whose own program writes it (`ownKinds`) - a program's output is read
 * by that program's plugin before a reader of many programs'; else the one
 * added that reads it. None, where nothing added reads it - or where several
 * do and nothing says which (`readersUndecided`): the chemist chooses, in
 * Settings, Files, never the first by its name (the maintainer, 2026-11-02).
 */
export function readerFor(
  kind: string,
  added: ReadonlySet<string>,
  choices: FileChoices,
  readers: readonly ReaderPlugin[] = READERS,
): ReaderPlugin | null {
  const can = readersOf(kind, readers).filter((p) => p.builtin || added.has(p.id));
  return can.find((p) => p.id === choices.read[kind]) ?? can.find((p) => p.builtin) ?? can.find((p) => p.ownKinds?.includes(kind)) ?? (can.length === 1 ? can[0] : null);
}

/** The plugins added that read a kind where several do and nothing says which reads it - none chosen, none Meno, none its program's own: for the chemist to choose among. None, where it is decided. */
export function readersUndecided(kind: string, added: ReadonlySet<string>, choices: FileChoices, readers: readonly ReaderPlugin[] = READERS): ReaderPlugin[] {
  const can = readersOf(kind, readers).filter((p) => p.builtin || added.has(p.id));
  return can.length > 1 && !readerFor(kind, added, choices, readers) ? can : [];
}

/** The readers that read a kind as well as its reader, as chosen: each added, each reading it, the reader itself not again. */
export function alsoReadersFor(
  kind: string,
  added: ReadonlySet<string>,
  choices: FileChoices,
  readers: readonly ReaderPlugin[] = READERS,
): ReaderPlugin[] {
  const reader = readerFor(kind, added, choices, readers);
  const wanted = new Set(choices.also[kind] ?? []);
  return readersOf(kind, readers).filter((p) => p !== reader && wanted.has(p.id) && (p.builtin || added.has(p.id)));
}
