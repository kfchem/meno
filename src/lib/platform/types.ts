/**
 * What Meno asks of the shell it runs in, any shell (docs/ARCHITECTURE.md,
 * *The platform*). Types only, a section a part, so that parts are filled
 * side by side.
 *
 * A part is null where the shell has no such thing, and one ability of a
 * part a method that is not there; what is not there is not offered: no
 * entry drawn for it, never one that fails when pressed. One plain value is
 * known at once, `plugins.computer`, and never changes; every method
 * answers by a promise, or is told a listener and gives its end; what goes
 * in and comes out is plain data - text, numbers, lists, records, bytes -
 * and nothing is known by being the same object (src/test/plainOnly holds a
 * part to it). A part
 * whose calls are still made straight to the desktop shell, by the files
 * listed in shellTies.json, is `NotYet`: planned as its type has it, and
 * asking for it does not compile. The change that moves its calls takes the
 * `NotYet` off, and fits the type to them.
 */
import type { ClipItem, Flavor } from "../clipboard";
import type { FigureDrawn } from "../figure/drawn";
import type { Appended, FileNow } from "../io/writeDocument";
import type { AskedJobFile, AskedKeptFile, ClearedSaved, FoundJobFile, Job, JobAsk, JobFolderFiles, JobsFolder, KeptFilesWhere, WrittenBack } from "../jobs";
import type { OfficeStructure } from "../ole";
import type { Back } from "../pageBack";
import type { NetConnection, NetTask } from "../net/network";
import type { MakePlan } from "../pdf/make";
import type { InstalledPlugin } from "../plugins/known";
import type { FilesState, PyEnvInfo } from "../pyEnv";
import type { Printing } from "../pdf/print";
import type { HeldPdf, PdfLink } from "../pdf/reader";

declare const planned: unique symbol;
/** A part planned as `T`, its calls not behind the platform yet. */
export type NotYet<T> = { readonly [planned]: T };
/** What stands for such a part in each shell's platform. */
export const NOT_YET = Object.freeze({}) as NotYet<never>;

// ---- Storage: small texts kept for the person (Settings)

export type Storage = {
  /** The text kept under `key`; null where none is. */
  read(key: StorageKey): Promise<string | null>;
  /** `text` kept under `key`, whole or not at all. */
  write(key: StorageKey, text: string): Promise<void>;
};
export type StorageKey = "settings";
/** Null where nothing is kept. */
export type StoragePart = Storage | null;

// ---- Typefaces beyond those Meno ships (ui/fonts/typefaces)

export type Typefaces = {
  families(): Promise<string[]>;
  /** A typeface's file, or its bold, italic or both; null where the computer has none. */
  file(family: string, cut?: { weight: number; italic: boolean }): Promise<ArrayBuffer | null>;
  /** The weights its upright faces come in, each once, as CSS numbers them; none where that cannot be told. */
  weights?(family: string): Promise<number[]>;
};
/** Null where the computer's own are not to be had. */
export type TypefacesPart = Typefaces | null;

// ---- The clipboard, and what is dragged in (lib/clipboard, lib/drop)

export type Clipboard = {
  /** `items` put there, in place of whatever was. */
  write(items: ClipItem[]): Promise<void>;
  /** The first of `flavors` it holds. */
  read(flavors: Flavor[]): Promise<ClipItem | null>;
  /** The kinds a copy may put there; null: every kind. */
  takes(): Promise<Flavor[] | null>;
  /** The files on it, copied from a folder, each read; not there where it never holds any. */
  files?(): Promise<File[]>;
};
export type ClipboardPart = Clipboard;

export type Drops = {
  /** The first of `flavors` in what was just dropped. */
  read(flavors: Flavor[]): Promise<ClipItem | null>;
  /** The workspace files on the clipboard or in the drop, opened by their paths: how many. */
  openWorkspaces(from: "clipboard" | "drag"): Promise<number>;
  /** A drag the page cannot read, over this part of it (in the page's coordinates), caught by the shell, which tells from then on where it goes (`onCaught`): whether this shell does so. */
  catchOver(part: { x: number; y: number; width: number; height: number }): Promise<boolean>;
  /** Whether the page takes the caught drag where it is now. */
  taken(takes: boolean): Promise<void>;
  /** The caught drag let go: the page has it after all. */
  letGo(): Promise<void>;
  /** `heard` told where the caught drag goes; the function given back stops it. */
  onCaught(heard: (drag: CaughtDrag) => void): () => void;
};
/** A drag the shell caught: what it does, and where, in the page's coordinates. */
export type CaughtDrag = { phase: "enter" | "over" | "drop" | "leave" | "gone"; x: number; y: number };
/** Null where nothing comes but by the page's own drag events. */
export type DropsPart = Drops | null;

// ---- Structures in Office documents (lib/ole)

export type Office = {
  /** Whether Meno was started for a document. */
  startedFor(): Promise<boolean>;
  /** Whether a document still holds any of this Meno's structures. */
  inUse(): Promise<boolean>;
  /** The structures asked for since the last look. */
  take(): Promise<OfficeStructure[]>;
  /** Told as one is asked for, as a document is done with one, and as none is held any more; the function given back stops it. */
  watch(onOpen: () => void, onClose: (id: number) => void, onIdle: () => void): () => void;
  /** A structure drawn afresh, given to its document: its record and its picture. */
  send(id: number, record: string, emf: Uint8Array): Promise<void>;
  letGo(id: number): Promise<void>;
};
/** Null where no document hands Meno one. */
export type OfficePart = Office | null;

// ---- PDFs (lib/pdf)

export type Pdf = {
  /** A PDF the person chose, or its bytes, held: known from then on by its SHA-256. */
  hold(file: Target): Promise<HeldPdf>;
  holdBytes(bytes: Uint8Array): Promise<HeldPdf>;
  /** One locked with a password, opened with it; a wrong one refused in words. */
  unlock(sha256: string, password: string): Promise<HeldPdf>;
  bytes(sha256: string): Promise<ArrayBuffer>;
  /** A part of a page drawn: 16 bytes of what it is, then its picture (lib/pdf/reader reads them). */
  draw(part: DrawnPiece): Promise<ArrayBuffer>;
  /** A page's letters, 24 bytes each (lib/pdf/text). */
  text(sha256: string, page: number): Promise<ArrayBuffer>;
  /** What a page is made of, 20 bytes a thing (lib/pdf/figures). */
  objects(sha256: string, page: number): Promise<ArrayBuffer>;
  /** What is drawn in a box of a page; `figureBytes`: the same as the bytes of its JSON, for a worker to read. */
  figure(sha256: string, page: number, box: PageBox): Promise<FigureDrawn>;
  figureBytes(sha256: string, page: number, box: PageBox): Promise<ArrayBuffer>;
  links(sha256: string, page: number): Promise<PdfLink[]>;
  make(plan: MakePlan): Promise<HeldPdf>;
  /** What its author allows of printing it. */
  printing(sha256: string): Promise<Printing>;
  /** The window asked to print what it shows, its dialog opening on `paper`: wide and high, in points. */
  printWindow(paper?: readonly [number, number]): Promise<void>;
};
/** Left, top, right, bottom, in points from a page's top left. */
export type PageBox = readonly [number, number, number, number];
/** A part of a page to be drawn, in pixels at `scale` pixels a point; `w` and `h` null: all of it. */
export type DrawnPiece = { sha256: string; page: number; scale: number; x: number; y: number; w: number | null; h: number | null };
/** Null where there is no reader of PDFs. */
export type PdfPart = Pdf | null;

// ---- The window, or the part of a page, Meno is in (ui/presenting, pageGl/windowSeen)

/**
 * What a window given over to a talk was given: whether it was made full
 * screen - so that only one the talk made full screen is put back - and
 * how far down from the screen's top a slide keeps clear of what the
 * screen holds there, a Mac's notch, in pixels of the page. And whether the
 * presenter has a view of their own, on another screen (ui/presenter).
 */
export type Presented = { made: boolean; top: number; presenter: boolean };

export type Window = {
  /** The window over the whole of its screen for a talk, or back as it was. */
  fullScreen(on: boolean): Promise<Presented>;
  /** `heard` told each time the full screen made for a talk is left by the person's own way out of it, which is told as no key, until what it gives is called; there where the shell has such a way. */
  onFullScreenLeft?(heard: () => void): () => void;
  /** The talk and the presenter's view each on the other's screen; not there where the two are not the shell's to place. */
  swapScreens?(): Promise<Presented>;
  /** `heard` told whether the window can be seen, now - before this is answered - and at each change, until what it gives is called; not there where the shell has no word on it. */
  onSeen?(heard: (seen: boolean) => void): Promise<() => void>;
  /** `what`, plain data, said to one of a talk's two windows from the other; not there where one cannot reach the other. */
  say?(to: TalkSide, what: unknown): Promise<void>;
  /** `heard` told what is said to this window, the `as` of the two, from when this is answered until what it gives is called; there where `say` is. */
  onSaid?(as: TalkSide, heard: (what: unknown) => void): Promise<() => void>;
};
/** The window a talk is given in, and the presenter's view of it (ui/presenter). */
export type TalkSide = "talk" | "presenter";
export type WindowPart = Window;

// ---- Files the person chooses

declare const target: unique symbol;
/**
 * A file the platform gave out, to be handed back to it: what it holds is
 * the maker's alone. A caller shows its `name` (`Picked`), and never takes
 * it for a path, to join, cut, compare or test; what lies beside it, or in
 * the same folder, is asked of the platform.
 */
export type Target = { readonly [target]: true };
export type Picked = { target: Target; name: string };
/** A kind of file: what it is called, and the endings its files have, without their dot. */
export type Kind = { name: string; extensions: string[] };

export type Files = {
  /** Where to write a file, asked, `name` suggested - a name, or one beside a file given out before; it has one of the endings of `kinds`, whatever it was called. */
  askSave(what: { title: string; name: string; kinds?: Kind[] }): Promise<Picked | null>;
  /** Files to read, asked; of any kind where none is named. `name`: the one looked for, or one beside a file given out before. */
  askOpen(what: { title?: string; name?: string; many: boolean; kinds?: Kind[] }): Promise<Picked[] | null>;
  /** `bytes` written there, whole or not at all. `keepOld`: the file there first kept beside it. `save`: what `saving` gave for it. `appended`: files the shell adds to it itself. Where the old one is kept, and the file as it then is. */
  write(to: Target, bytes: Uint8Array, how?: { keepOld?: boolean; save?: number; appended?: Appended[] }): Promise<{ kept: string | null; now: FileNow | null }>;
  /** There where it adds nothing to a file it writes: what a document keeps is put into its bytes by the page. */
  takesWhole?: true;
  read(from: Target): Promise<Uint8Array>;
  /** The file `name` in `folder`, one the shell keeps (a job's); not there where it keeps none. */
  readIn?(folder: Target, name: string): Promise<Uint8Array>;
  /** Whether one is there; not there where that cannot be known. */
  exists?(at: Target): Promise<boolean>;
  /** Its size, and when it was written; null where none is there, or it may not be read. */
  now?(at: Target): Promise<FileNow | null>;
  /** The one target a file has, however it was reached: two are the same file where theirs are the same. */
  trueOne?(at: Target): Promise<Target>;
  /** The files the tabs hold now, and those `tried`; the list's number, `told`, among those of this `page`. This and what follows are there where the shell outlives a page that stops (lib/pageBack). */
  tabsHold?(now: { files: Target[]; tried: Target[]; told: number; page: string }): Promise<void>;
  /** A save of the file `name` begun: its token, sent with its write; and ended. */
  saving?(name: string): Promise<number | null>;
  saved?(token: number): Promise<void>;
  /** What the page is to say of the one before it that stopped; `later`: of a save that has ended since. */
  cameBack?(later: boolean): Promise<Back | null>;
  /** `heard` told as there is more of that to say, until what this gives is called. */
  onCameBack?(heard: () => void): Promise<() => void>;
  /** Of files to open, those to open now: one still being written is opened by the shell once it is. */
  holdOpens?(files: Target[]): Promise<Target[] | null>;
};
/** Null where no file is to be had. */
export type FilesPart = Files | null;

// ---- Something opened outside Meno

export type Open = {
  /** A web page or a mail. */
  link(href: string): Promise<void>;
  /** The folder a file is in, shown; not there where there are none to show. */
  folderOf?(file: Target): Promise<void>;
};
/** Null where nothing can be opened. */
export type OpenPart = Open | null;

// ---- Programs outside Meno, joined to conversations on the page (conversation/outside)

/** A conversation on a page of this window, by its workspace's tab and its number there. */
export type ConversationAt = { workspace: string; conversation: number };
/** What a conversation reaches: inside its frame, or the whole page. */
export type Reach = "frame" | "page";
/** A session that joined with a code: the pair's number, what its program said of itself, the code, and when (ms). */
export type SessionJoined = ConversationAt & { pair: number; scope: Reach; client: string; folder: string; code: string; at: number };
/** Call `n` of a pair. */
export type CallFromOutside = ConversationAt & { pair: number; n: number; tool: string; args?: Record<string, unknown> };
/** A pair ended by its session, or for want of it; a code not used, and why. */
export type PairEnded = ConversationAt & { pair: number; why: string };
export type CodeEnded = ConversationAt & { why: string };

export type Entrance = {
  /** The codes and pairs of an earlier page of this window ended. */
  reset(): Promise<void>;
  /** Told as a session joins, as one calls, as a pair has ended, and as a code has: of this window's conversations alone; from when this is answered, until what it gives is called. */
  watch(onJoined: (joined: SessionJoined) => void, onCall: (call: CallFromOutside) => void, onEnded: (ended: PairEnded) => void, onCodeEnded: (ended: CodeEnded) => void): Promise<() => void>;
  /** The bridge `plugin` brings, put where a program starts it, `tools` written beside it; and where Meno is reached from there. */
  command(plugin: string, tools: object): Promise<{ bridge: string; root: string }>;
  /** A code for one conversation, and till when it may be used (ms). */
  code(of: ConversationAt, scope: Reach): Promise<{ code: string; until: number }>;
  /** What the conversation reaches, changed: its code or its pair goes on. */
  scope(of: ConversationAt, scope: Reach): Promise<void>;
  /** Its code taken away. */
  cancel(of: ConversationAt): Promise<void>;
  /** Its pair ended; `closed`: as its page was closed. */
  end(of: ConversationAt, closed?: boolean): Promise<void>;
  /** A pair's call answered. */
  answer(given: { pair: number; n: number; ok: boolean; text: string; picture?: { mime: string; base64: string } }): Promise<void>;
};
/** Null where no program outside Meno can reach it. */
export type EntrancePart = Entrance | null;

// ---- The network: what goes out of Meno, and whether it may (lib/net)

/** What the shell knows as Meno starts: offline or not, the purposes allowed, the tasks under way, the recent connections. */
export type NetworkRecord = { offline: boolean; granted: string[]; tasks: NetTask[]; connections: NetConnection[] };
/** Components of the wwPDB's dictionary, each its file's text by its name; those it has none of; and those not kept here, not asked of it. */
export type ComponentsFound = { found: Record<string, string>; absent: string[]; missing: string[] };

/** The shell lets connections through or not and keeps the record; whether a purpose may is asked of the person before, on the page (lib/net/network). */
export type Network = {
  record(): Promise<NetworkRecord>;
  /** Told of each task and each connection as it begins, changes and ends, from when this is answered until what it gives is called. */
  watch(onTask: (task: NetTask) => void, onConnection: (connection: NetConnection) => void): Promise<() => void>;
  /** A connection the page was kept from, put on the record. */
  noteBlocked(host: string, reason: string): Promise<void>;
  setOffline(offline: boolean): Promise<void>;
  /** A purpose the person allowed; and one allowed no more. */
  grant(purpose: string): Promise<void>;
  revoke(purpose: string): Promise<void>;
  /** The components of these names kept on this computer: nothing fetched. */
  componentsKept(ids: string[]): Promise<ComponentsFound>;
  /** These fetched, from `hosts` alone, and kept: refused where the person has not allowed it. */
  fetchComponents(ids: string[], hosts: readonly string[]): Promise<ComponentsFound>;
};
/** Null where Meno has no network of its own to answer for. */
export type NetworkPart = Network | null;

// ---- Jobs: programs run for a workflow's steps, apart from Meno (lib/jobs, lib/runners)

/** Each job is known by its id, and a file of its by its name in the job's folder. What a job is, and when one is the same, is lib/jobs' and lib/jobKeys'. */
export type Jobs = {
  /** One made, to wait its turn: its id. */
  start(ask: JobAsk): Promise<string>;
  state(id: string): Promise<Job>;
  /** Every one, those asked for first first. */
  list(): Promise<Job[]>;
  /** What its log says from byte `from` on, and where to read from next. */
  log(id: string, from: number): Promise<{ text: string; next: number }>;
  files(id: string): Promise<string[]>;
  read(id: string, name: string): Promise<string>;
  /** All it gave, as one digest. */
  digest(id: string): Promise<string>;
  folder(id: string): Promise<Target>;
  /** Asked to stop, together; why, of each that could not be. */
  stop(ids: string[]): Promise<Record<string, string>>;
  /** One stopped alone: recorded failed, its step goes on. */
  stopAlone(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Every finished one's folder taken away: how many. */
  clearFinished(): Promise<number>;
  /** What a finished one's program made taken out of its folder: the bytes freed. */
  trim(id: string): Promise<number>;
  /** The bytes the finished ones' folders hold. */
  finishedBytes(): Promise<number>;
  /** A program installed separately, as it is now: where it is, its size, when it was written. */
  programStamp(path: string): Promise<string>;
  /** The computer's cores and its memory, in MiB. */
  resources(): Promise<{ cores: number; physical: number; memory: number }>;
  /** What all may use at once, and whether the computer is kept awake for them. */
  limit(limits: { cores: number; memory: number; awake: boolean }): Promise<void>;
  /** The folder they are made in. */
  madeIn(): Promise<JobsFolder>;
  /** A folder, asked of the person; null where they chose none. */
  askFolder(title: string): Promise<Target | null>;
  /** They are made in `folder` from now on; null: in Meno's own again. */
  makeIn(folder: Target | null): Promise<JobsFolder>;
  /** The files a workspace may keep of one, `also` looked for by name; null where its folder is not here. */
  kept(id: string, also: readonly string[]): Promise<JobFolderFiles | null>;
  /** Where each file `asked` for a save to `to` is; read whole and checked, where `whole`. */
  filesWhere(to: Target, asked: readonly AskedJobFile[], whole: boolean): Promise<(FoundJobFile | null)[]>;
  /** The same of a workspace's own files, looked for in `places` too; and whether `saved` may hold one found nowhere, or one of `lost`. */
  keptFilesWhere(what: { to: Target; saved: Target | null; places: readonly Target[]; asked: readonly AskedKeptFile[]; lost: readonly string[]; whole: boolean }): Promise<KeptFilesWhere>;
  /** One file's bytes set down for the save `save`; and all of that save's taken away. */
  setDown(save: string, sha256: string, bytes: Uint8Array): Promise<void>;
  takeAway(save: string): Promise<void>;
  /** A copy made for the session of a workspace's file, as it was opened, with `files` in it: where it is. */
  copyOpened(file: Target, now: { size: number; mtime: number | null }, files: readonly { sha256: string; size: number }[]): Promise<string>;
  /** A file kept of a job written back out: from a workspace's file, from its bytes, or - `there` - as it was written before. */
  writeBack(file: { job: string; name: string; sha256: string }, source: { from: string; via?: string } | { bytes: Uint8Array } | { there: true }): Promise<WrittenBack>;
  /** The log of a job whose file was written back out, read. */
  logWrittenBack(back: WrittenBack): Promise<string>;
  /** The folders of `jobs` put in the Trash, each once `file` is found to hold all of it. */
  clearSaved(file: Target, jobs: readonly { job: string; files: readonly { name: string; sha256: string; size: number }[] }[]): Promise<ClearedSaved>;
};
/** Null where no program can be run. */
export type JobsPart = Jobs | null;

// ---- Plugins: their files, their environments, their workers, and the programs they run (lib/plugins, lib/pyEnv)

/** What plugins' files are built for: the system, and the processor, as the shell names them. */
export type Computer = { system: string; processor: string };
/** A line a worker wrote, and whose. */
export type WorkerLine = { id: string; line: string };

/** What a plugin is, what may be fetched for it, and when its worker runs is lib/plugins' and lib/pyEnv's. `at`: a file's place in Meno's own folder of plugins and their environments. */
export type Plugins = {
  /** This computer; null where it is not known. No call: it is asked as a list is drawn, and never changes while Meno runs. */
  readonly computer: Computer | null;
  /** Those in place, each its manifest as written. */
  inPlace(): Promise<InstalledPlugin[]>;
  /** Those whose environments were set up here before, by id. */
  setUpBefore(): Promise<string[]>;
  /** The list of those online, fetched now, or the one kept; null where there is none. */
  listed(fetch: boolean): Promise<{ catalogue: unknown; fetchedAt?: string; kept?: string } | null>;
  /** One's files fetched and checked, apart from those in use; then taken into use, or thrown away. */
  stage(id: string, version: string): Promise<{ stage: string; manifest: string }>;
  commit(stage: string): Promise<void>;
  discard(stage: string): Promise<void>;
  removeFiles(id: string): Promise<void>;
  /** Where the files it downloads stand, each read `through`, or only looked for. */
  filesOf(plugin: string, through: boolean): Promise<FilesState>;
  /** The same, those missing fetched first, from `hosts` alone. */
  fetchFiles(plugin: string, hosts: readonly string[]): Promise<FilesState>;
  /** Told how far they have come, from when this is answered until what it gives is called; as is every listener here. */
  onFiles(heard: (come: { plugin: string; done: number; total: number }) => void): Promise<() => void>;
  isThere(at: string): Promise<boolean>;
  text(at: string): Promise<string>;
  makeFolder(at: string): Promise<void>;
  /** `text` kept at `at`, whole or not at all. */
  keep(at: string, text: string): Promise<void>;
  /** Where it is, as a program is told. */
  pathOf(at: string): Promise<string>;
  /** Where an environment's Python is, or will be. */
  pythonOf(env: PyEnvInfo): Promise<string>;
  /** An environment made, what it needs fetched from `hosts` alone. */
  setUp(env: PyEnvInfo, hosts: readonly string[]): Promise<void>;
  /** One made of what is on this computer alone: whether it was. */
  setUpFromHere(env: PyEnvInfo): Promise<boolean>;
  /** What is being set up for `purpose` ended. */
  stopSetUp(purpose: string): Promise<void>;
  removeEnv(env: PyEnvInfo): Promise<void>;
  /** A worker started: its id. */
  start(entry: string, args: readonly string[]): Promise<string>;
  /** Told each line any worker answers, each it complains with, and each that is gone, by its id. */
  onSaid(heard: (said: WorkerLine) => void): Promise<() => void>;
  onComplaint(heard: (said: WorkerLine) => void): Promise<() => void>;
  onGone(heard: (id: string) => void): Promise<() => void>;
  /** Text handed to one. */
  hand(id: string, data: string): Promise<void>;
  /** A request to converse, the person's key added to it on its way. */
  converse(id: string, request: string): Promise<void>;
  /** One stopped; `takenBack`: because the person took back what it was on. */
  kill(id: string, takenBack: boolean): Promise<void>;
  /** The computer kept awake for a worker at work, or let go. */
  keepAwake(held: boolean): Promise<void>;
  /** Where a program installed separately is: where `located`, and there alone where `exact`, else where the system finds it. */
  programWhere(program: { plugin: string; name: string; located: string | null; exact?: true }): Promise<unknown>;
  /** A program's file, asked of the person; null where they chose none. */
  askProgram(title: string): Promise<string | null>;
  /** Whether a model plugin's key is kept; one kept; forgotten. It is never given back. */
  keyHeld(plugin: string): Promise<boolean>;
  keepKey(plugin: string, key: string): Promise<void>;
  forgetKey(plugin: string): Promise<void>;
};
/** Null where no plugin can be added. */
export type PluginsPart = Plugins | null;

// ---- Meno's log

export type Log = { say(level: "error" | "warn", text: string): void };
export type LogPart = NotYet<Log>;

// ---- What not every shell has: each one's type is written by the change that moves it

/** Meno kept up to date. */
export type UpdatePart = NotYet<object | null>;

/**
 * The shell Meno runs in, part by part.
 * (A line said of each, so that two changes to neighbours do not touch.)
 */
export type Platform = {
  /** Small texts kept for the person. */
  storage: StoragePart;
  /** Typefaces of the computer's own. */
  typefaces: TypefacesPart;
  /** The clipboard. */
  clipboard: ClipboardPart;
  /** What is dragged in. */
  drops: DropsPart;
  /** Structures in Office documents. */
  office: OfficePart;
  /** The PDF reader. */
  pdf: PdfPart;
  /** The window. */
  window: WindowPart;
  /** Files chosen. */
  files: FilesPart;
  /** Links and folders opened outside. */
  open: OpenPart;
  /** Meno's log. */
  log: LogPart;
  /** Plugins. */
  plugins: PluginsPart;
  /** Jobs. */
  jobs: JobsPart;
  /** Conversations from outside. */
  entrance: EntrancePart;
  /** The network. */
  network: NetworkPart;
  /** Updates. */
  update: UpdatePart;
};
