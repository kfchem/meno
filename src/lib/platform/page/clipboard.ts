import type { ClipItem, Flavor } from "../../clipboard";
import { pictureHtml } from "../../pictureHtml";
import type { Clipboard } from "../types";

/** Where the page keeps its last copy. */
const COPIED: unique symbol = Symbol.for("meno.copied");

/** The browser's clipboard, and what a paste event of the page's brought. */
export type PageClipboard = Clipboard & {
  /** `data` of a paste event is what is read, till the next press or key: a browser gives it unasked, where reading its clipboard may need the person's leave. */
  given(data: DataTransfer): void;
  /** Whether the last copy written by it is on the browser's clipboard, its words at least, or is had on this page alone. */
  outside(): boolean;
};

/** The page's last copy, whole: one for all of Meno's parts there, each built apart with a module of this of its own. */
const page = globalThis as { [COPIED]?: ClipItem[] };

/** Meno's own record, as a kind of the page's: what a copy event may put there and a paste event brings back. */
const OWN_KIND = "application/x-meno-structure";

/** The kinds a copy is made in for a page: Meno's record, and what other programs take of a browser. */
const TAKES: Flavor[] = ["meno", "smiles", "text", "html", "png"];

/** What is there: texts by their kind, and a PNG. */
type Held = { meno?: string; text?: string; html?: string; png?: Uint8Array };

const NOT_LET = "the browser let nothing be put on its clipboard.";

/**
 * The browser's clipboard. A copy goes there as a SMILES in plain text, as a PNG, and as HTML that holds that PNG with Meno's record in it
 * (lib/pictureHtml), for a paste into Meno or into another page. A kind of Meno's own beside them ("web ...") a browser would ask the
 * person's leave for. It is kept on this page too, whole, so that a paste here gives the drawing back in any browser.
 * Where the browser gives none, or refuses, it is this page's alone. There are no files on it.
 */
export function clipboard(): PageClipboard {
  const own = () => page[COPIED] ?? [];
  let out = false;
  /** What a paste is reading, till the next press or key. */
  let held: Promise<Held | "own"> | null = null;
  /** The page's last copy as that paste came. */
  let had: ClipItem[] | undefined;
  const drop = () => void (held = null);
  const hold = (what: Promise<Held | "own">) => {
    [held, had] = [what, page[COPIED]];
    for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, drop, { capture: true, once: true });
  };
  return {
    async write(items) {
      const mine = (page[COPIED] = items.slice());
      out = await written(items);
      // (kept anew: a paste that came before it was there, in this part of Meno or another, takes it - `read`)
      if (page[COPIED] === mine) page[COPIED] = items.slice();
      if (out) return;
      // (without its picture, a browser's older way may do)
      if (items.some((i) => i.flavor === "png")) throw new Error(NOT_LET);
      out = writtenByEvent(items);
      if (out || items.some((i) => i.flavor === "meno")) return;
      throw new Error(NOT_LET);
    },
    async read(flavors) {
      if (!held) hold(readBrowsers().then((there) => (!there || isCopyOf(there, own()) ? "own" : there)));
      const brought = await held!;
      // (copied on this page while the paste waited to read: it takes this)
      const there = page[COPIED] === had ? brought : "own";
      for (const f of flavors) {
        if (there === "own") {
          const item = own().find((i) => i.flavor === f);
          if (item) return item;
        } else if (f === "png") {
          if (there.png) return { flavor: f, bytes: there.png };
        } else if (f === "meno" || f === "text" || f === "html") {
          const text = there[f];
          if (text) return { flavor: f, text };
        }
      }
      return null;
    },
    takes: async () => TAKES,
    outside: () => out,
    given(data) {
      // (read now: once its event is over it holds nothing)
      const [meno, text, html] = [OWN_KIND, "text/plain", "text/html"].map((kind) => data.getData(kind) || undefined);
      const file = [...data.files].find((f) => f.type === "image/png");
      hold(
        (async () => {
          const there: Held = { meno, text, html, png: file && (await bytesOf(file)) };
          if (meno) return there;
          return isCopyOf(there, own()) ? "own" : there;
        })(),
      );
    },
  };
}

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

/** The words a copy gives other programs: its own, or its SMILES. */
const wordsOf = (items: readonly ClipItem[]) => (items.find((i) => i.flavor === "text") ?? items.find((i) => i.flavor === "smiles"))?.text;

/** `items` put on the browser's clipboard: whether it took them. */
async function written(items: readonly ClipItem[]): Promise<boolean> {
  try {
    const kinds: Record<string, Blob> = {};
    const put = (kind: string, data: BlobPart | undefined) => void (data != null && (kinds[kind] = new Blob([data], { type: kind })));
    put("text/plain", wordsOf(items));
    const png = items.find((i) => i.flavor === "png")?.bytes;
    put("text/html", items.find((i) => i.flavor === "html")?.text ?? (png && pictureHtml(png, wordsOf(items))));
    put("image/png", png as BlobPart | undefined);
    await navigator.clipboard.write([new ClipboardItem(kinds)]);
    return true;
  } catch {
    return false;
  }
}

/** The texts among `items` put there by a copy event Meno asks for itself, as browsers without the other way have it: whether it was let. */
function writtenByEvent(items: readonly ClipItem[]): boolean {
  if (typeof document.execCommand !== "function") return false;
  let put = false;
  const copied = (e: ClipboardEvent) => {
    e.preventDefault();
    // (no copy of the site's)
    e.stopImmediatePropagation();
    if (!e.clipboardData) return;
    const texts: [string, string | undefined][] = [
      ["text/plain", wordsOf(items)],
      ["text/html", items.find((i) => i.flavor === "html")?.text],
      [OWN_KIND, items.find((i) => i.flavor === "meno")?.text],
    ];
    for (const [kind, text] of texts) if (text != null) e.clipboardData.setData(kind, text);
    put = true;
  };
  // (with nothing selected on the page a copy is let only where this is taken)
  const may = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener("beforecopy", may, true);
  window.addEventListener("copy", copied, true);
  try {
    return document.execCommand("copy") && put;
  } catch {
    return false;
  } finally {
    window.removeEventListener("beforecopy", may, true);
    window.removeEventListener("copy", copied, true);
  }
}

/** What is on the browser's clipboard; null where it is not to be had, or the person gives no leave. */
async function readBrowsers(): Promise<Held | null> {
  try {
    const there: Held = {};
    for (const item of await navigator.clipboard.read()) {
      for (const [f, kind] of [["text", "text/plain"], ["html", "text/html"]] as const) if (item.types.includes(kind)) there[f] ??= await (await item.getType(kind)).text();
      if (item.types.includes("image/png")) there.png ??= await bytesOf(await item.getType("image/png"));
    }
    return there;
  } catch {
    return null;
  }
}

/** A PNG's width and height, as its header says them. */
const sizeOf = (png: Uint8Array | undefined) => (png && png.length > 24 ? String(png.subarray(16, 24)) : "");

/** Whether `there` is the copy `own` as the browser hands it back: the same words, and a picture as large - it is written anew by the browser, and Meno's record in it is gone. */
function isCopyOf(there: Held, own: readonly ClipItem[]): boolean {
  const lines = (text: string | undefined) => (text ?? "").replace(/\r\n/g, "\n");
  const png = own.find((i) => i.flavor === "png")?.bytes;
  if (!own.length || (!there.text && !there.png)) return false;
  return lines(there.text) === lines(wordsOf(own)) && sizeOf(there.png) === sizeOf(png);
}
