/**
 * The clipboard for structures, by the platform's `clipboard` and `drops`
 * (lib/platform), in the app the system's own (src-tauri/src/clipboard.rs):
 * the webview's clipboard reaches plain text only, and a structure travels
 * as more than that - Meno's own record of it, a MOL file under the names
 * chemistry programs look for, and pictures of it that Office and other
 * programs take.
 */
import { platform } from "./platform";

/**
 * A kind of data on the clipboard:
 * - `meno`: Meno's own record of a structure, nothing lost;
 * - `mol`: a MOL file, for other chemistry programs;
 * - `rxn`: an RXN file, likewise, for a reaction;
 * - `smiles`: a SMILES, as text - on a Mac under the type name
 *   "org.opensmiles.smiles". Only ever read, but where the platform says it
 *   takes one: a browser's clipboard, which has it as its plain text;
 * - `text`: plain text;
 * - `html`: a piece of HTML, as text, beside the plain text that says the same: a table's cells (lib/htmlTable). Read from anywhere, it is
 *   data and never shown as it is; one longer than Meno reads is as none;
 * - `gvml`: Office's own clip format, a package holding a picture that Word
 *   and PowerPoint keep as it is and hand back (lib/office/gvml);
 * - `emf`: an enhanced metafile, for Windows' other programs;
 * - `png`: a PNG;
 * - `dib`: a bitmap, for Windows' programs that take nothing else;
 * - `embed`: on Windows, an object for Office to embed - one a double-click
 *   opens in Meno (src-tauri/src/ole.rs). It is written as the record; the
 *   object is made from that and the `emf` beside it, and read back as the
 *   record again. Elsewhere it is left out. With it, `gvml` and `png` are
 *   left out too: Word and PowerPoint would take either before the object;
 * - `object`: an object Office holds, as Word and PowerPoint for Mac hand it
 *   over when it is copied or dragged - its storage, a compound file (read
 *   with lib/binary/cfb). Only ever read.
 *
 * Plain text is not put beside a structure: without Office's own format
 * beside it, PowerPoint pastes text as a text box in preference to a
 * picture.
 */
export type Flavor = "meno" | "mol" | "rxn" | "smiles" | "text" | "html" | "gvml" | "emf" | "png" | "jpeg" | "dib" | "embed" | "object";

export type ClipItem = { flavor: Flavor; text?: string; bytes?: Uint8Array };

/** Whether this is Windows. */
const IS_WINDOWS = typeof navigator !== "undefined" && /Win/.test(navigator.platform || navigator.userAgent);

/** On Windows, a text's lines ended "\r\n", as Notepad and Office write it and as Meno's own copies give it (clipboard.rs `crlf`); elsewhere, as it is. */
export function forTheClipboard(text: string, windows = IS_WINDOWS): string {
  return windows ? text.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n") : text;
}

/** Bytes as base64, as the app's commands take them. */
export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

let making: Promise<unknown> = Promise.resolve();
let latest: Promise<unknown> | null = null;

/** The copy begun last, done or not, with what its making gives; null before the first. */
export const lastCopy = () => latest;

/**
 * A copy being made: its pictures are drawn, which takes a moment, before
 * anything goes on the clipboard. Every read of the clipboard waits till it
 * is done, so that a paste straight after a copy takes what was copied, not
 * what was there before.
 */
export function copying<T>(make: () => Promise<T>): Promise<T> {
  const made = make();
  latest = made;
  const before = making;
  making = Promise.all([before, made.catch(() => undefined)]);
  const started = { at: now() };
  copiesMaking.add(started);
  heard();
  void made.catch(() => undefined).then(() => {
    copiesMaking.delete(started);
    heard();
  });
  return made;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const copiesMaking = new Set<{ at: number }>();
const listeners = new Set<() => void>();
const heard = () => listeners.forEach((l) => l());

/** Whether a copy is being made (`copying`), its pictures not yet on the clipboard. */
export function copyBeingMade(): boolean {
  return copiesMaking.size > 0;
}

/** How long, in ms, the earliest copy still being made has been made; null where none is. */
export function copyMadeFor(): number | null {
  let first = Infinity;
  for (const c of copiesMaking) first = Math.min(first, c.at);
  return Number.isFinite(first) ? now() - first : null;
}

/** `listener` told each time a copy starts being made or is done; the function returned stops it. */
export function onCopyMade(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Puts `items` on the clipboard, in place of whatever was there. */
export async function writeClipboard(items: ClipItem[]): Promise<void> {
  await platform().clipboard.write(items);
}

/**
 * `items` as one body, as `clipboard_write` (clipboard.rs `framed`) reads
 * them: their bytes one after another - text as UTF-8 - and a list of each
 * kind in order, `flavor:t:length` for text and `flavor:b:length` for bytes.
 * A picture travels as its bytes, not spelled out as text.
 */
export function framed(items: ClipItem[]): { listed: string; body: Uint8Array } {
  const utf8 = new TextEncoder();
  const parts = items.map((i) => ({ flavor: i.flavor, kind: i.bytes ? "b" : "t", bytes: i.bytes ?? utf8.encode(i.text ?? "") }));
  const body = new Uint8Array(parts.reduce((n, p) => n + p.bytes.length, 0));
  let at = 0;
  for (const p of parts) {
    body.set(p.bytes, at);
    at += p.bytes.length;
  }
  return { listed: parts.map((p) => `${p.flavor}:${p.kind}:${p.bytes.length}`).join(","), body };
}

/** The first of `flavors` the clipboard holds, if any. */
export async function readClipboard(flavors: Flavor[]): Promise<ClipItem | null> {
  await making;
  return platform().clipboard.read(flavors);
}

/**
 * The files on the clipboard, copied in the Finder or Explorer, each read
 * as a file of its name - only those the clipboard holds. None, where it
 * holds none.
 */
export async function clipboardFiles(): Promise<File[]> {
  await making;
  return (await platform().clipboard.files?.()) ?? [];
}

/**
 * The workspace files on the clipboard, or in what was just dropped on the
 * page (`from`) - copied or dragged in the Finder or Explorer - opened by
 * their paths, as a workspace file opened from the system is, so that
 * saving one writes it back (src-tauri/src/clipboard.rs
 * `open_workspaces_from`): how many there were. None where Meno is not
 * told the paths - in a browser page, or a drop on Windows.
 */
export async function openWorkspacesFrom(from: "clipboard" | "drag"): Promise<number> {
  return (await platform().drops?.openWorkspaces(from)) ?? 0;
}

/**
 * The first of `flavors` in what was just dropped on the page - a picture or
 * an object dragged out of Word or PowerPoint - read as the clipboard is: on
 * a Mac, off the drag pasteboard; on Windows, what Meno read of a drag it
 * took from the webview (lib/drop, src-tauri/src/drop.rs).
 */
export async function readDrop(flavors: Flavor[]): Promise<ClipItem | null> {
  return (await platform().drops?.read(flavors)) ?? null;
}

let takes: Promise<Set<Flavor> | null> | null = null;

/**
 * The kinds a copy on this platform may put on the clipboard (the platform
 * says), so that none is made for nothing - a Windows bitmap on a Mac. Null:
 * every kind.
 */
export function clipboardTakes(): Promise<Set<Flavor> | null> {
  takes ??= platform().clipboard.takes().then((f) => f && new Set(f));
  return takes;
}
