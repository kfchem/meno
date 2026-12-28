/**
 * What Meno asks of the shell it runs in: the desktop app's, or a browser
 * page's (docs/ARCHITECTURE.md, *The platform*). Types only, a section a
 * part, so that parts are filled side by side.
 *
 * A part is null where the shell has no such thing, and what is null is not
 * offered: no entry drawn for it, never one that fails when pressed. A part
 * whose calls are still made straight to the desktop shell, by the files
 * listed in shellTies.json, is `NotYet`: planned as its type has it, and
 * asking for it does not compile. The change that moves its calls takes the
 * `NotYet` off, and fits the type to them.
 */
import type { ClipItem, Flavor } from "../clipboard";
import type { OfficeStructure } from "../ole";
import type { MakePlan } from "../pdf/make";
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
/** The app: a file in its data folder. A page: the browser's storage, null where it has none for the page. */
export type StoragePart = Storage | null;

// ---- Typefaces beyond those Meno ships (ui/fonts/typefaces)

export type Typefaces = {
  families(): Promise<string[]>;
  /** A typeface's file, or its bold, italic or both; null where the computer has none. */
  file(family: string, cut?: { bold: boolean; italic: boolean }): Promise<ArrayBuffer | null>;
};
export type TypefacesPart = NotYet<Typefaces | null>;

// ---- The clipboard, and what is dragged in (lib/clipboard, lib/drop)

export type Clipboard = {
  write(items: ClipItem[]): Promise<void>;
  read(flavors: Flavor[]): Promise<ClipItem | null>;
  /** The kinds a copy may put there; null: every kind. */
  takes(): Promise<Set<Flavor> | null>;
  files(): Promise<File[]>;
};
export type ClipboardPart = NotYet<Clipboard>;

export type Drops = {
  read(flavors: Flavor[]): Promise<ClipItem | null>;
  /** The workspace files on the clipboard or in the drop, opened by their paths: how many. */
  openWorkspaces(from: "clipboard" | "drag"): Promise<number>;
};
export type DropsPart = NotYet<Drops | null>;

// ---- Structures in Office documents (lib/ole)

export type Office = {
  startedFor(): Promise<boolean>;
  inUse(): Promise<boolean>;
  take(): Promise<OfficeStructure[]>;
  watch(onOpen: () => void, onClose: (id: number) => void, onIdle: () => void): () => void;
  send(id: number, record: string, emf: Uint8Array): Promise<void>;
  letGo(id: number): Promise<void>;
};
export type OfficePart = NotYet<Office | null>;

// ---- PDFs (lib/pdf)

export type Pdf = {
  holdPath(path: string): Promise<HeldPdf>;
  holdBytes(bytes: Uint8Array): Promise<HeldPdf>;
  unlock(sha256: string, password: string): Promise<HeldPdf>;
  bytes(sha256: string): Promise<ArrayBuffer>;
  text(sha256: string, page: number): Promise<ArrayBuffer>;
  objects(sha256: string, page: number): Promise<ArrayBuffer>;
  links(sha256: string, page: number): Promise<PdfLink[]>;
  make(plan: MakePlan): Promise<HeldPdf>;
  printing(sha256: string): Promise<Printing>;
};
export type PdfPart = NotYet<Pdf | null>;

// ---- The window Meno is in; in a page, its element (ui/presenting, pageGl/windowSeen)

export type Window = {
  fullScreen(on: boolean): Promise<{ made: boolean; top: number; presenter: boolean }>;
  /** `heard` told whether the window can be seen, at each change; the function given back stops it. */
  onSeen(heard: (seen: boolean) => void): () => void;
};
export type WindowPart = NotYet<Window>;

// ---- Files the person chooses

export type Files = {
  askSave(what: { title: string; name: string; kinds: { name: string; extensions: string[] }[] }): Promise<string | null>;
  askOpen(what: { title: string; many: boolean; kinds: { name: string; extensions: string[] }[] }): Promise<string[] | null>;
  write(to: string, data: Uint8Array | string): Promise<void>;
  read(from: string): Promise<Uint8Array>;
  exists(at: string): Promise<boolean>;
};
export type FilesPart = NotYet<Files | null>;

// ---- Something opened outside Meno

export type Open = {
  link(href: string): Promise<void>;
  /** Null where there are no folders to open. */
  path: ((path: string) => Promise<void>) | null;
};
export type OpenPart = NotYet<Open>;

// ---- Meno's log

export type Log = { say(level: "error" | "warn", text: string): void };
export type LogPart = NotYet<Log>;

// ---- What only the app has: each one's type is written by the change that moves it

/** Plugins, their environments and their processes. */
export type PluginsPart = NotYet<object | null>;
/** Jobs of a workflow's steps. */
export type JobsPart = NotYet<object | null>;
/** Conversations held from outside Meno. */
export type EntrancePart = NotYet<object | null>;
/** The network's record, consent and offline mode. */
export type NetworkPart = NotYet<object | null>;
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
