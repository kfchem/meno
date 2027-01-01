import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClipItem } from "../../clipboard";
import { withText } from "../../binary/png";
import { pictureInHtml } from "../../pictureHtml";
import { clipboard } from "./clipboard";

/** (a window and a document as far as the clipboard asks of them) */
let page = new EventTarget();

/** One white dot. */
const DOT = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const PNG = withText(DOT, "meno-structure", "{}");
const RECORD: ClipItem = { flavor: "meno", text: "the record" };
const COPY: ClipItem[] = [RECORD, { flavor: "smiles", text: "CCO" }, { flavor: "png", bytes: PNG }];

/** What a paste event brings. */
const brings = (texts: Record<string, string>, files: File[] = []) => ({ getData: (kind: string) => texts[kind] ?? "", files }) as unknown as DataTransfer;

let put: Record<string, Blob>[] = [];
const browsers = { write: vi.fn(), read: vi.fn() };

beforeEach(() => {
  put = [];
  page = new EventTarget();
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", {});
  browsers.write.mockReset().mockImplementation(async ([item]: { kinds: Record<string, Blob> }[]) => void put.push(item.kinds));
  browsers.read.mockReset().mockRejectedValue(new Error("no leave"));
  vi.stubGlobal("ClipboardItem", class { constructor(readonly kinds: Record<string, Blob>) {} });
  vi.stubGlobal("navigator", { clipboard: browsers });
});
afterEach(() => vi.unstubAllGlobals());

describe("the clipboard of a browser's page", () => {
  it("has a copy as its SMILES, its picture, and the picture whole in HTML, and asks for no kind that needs leave", async () => {
    await clipboard().write(COPY);
    expect(Object.keys(put[0]).sort()).toEqual(["image/png", "text/html", "text/plain"]);
    expect(put[0]["text/plain"].size).toBe(3);
    expect(pictureInHtml(await put[0]["text/html"].text())).toEqual(PNG);
  });

  it("gives the drawing back on the page it was copied on, told by its words, with no leave asked", async () => {
    const clip = clipboard();
    await clip.write([RECORD, { flavor: "smiles", text: "CCO" }]);
    clip.given(brings({ "text/plain": "CCO" }));
    expect(await clip.read(["meno"])).toBe(RECORD);
    expect(browsers.read).not.toHaveBeenCalled();
  });

  it("gives what another part of Meno on the page copied, built apart from this one, and says whether the browser has a copy", async () => {
    const [looking, editing] = [clipboard(), clipboard()];
    await editing.write([{ flavor: "meno", text: "an earlier one" }, { flavor: "smiles", text: "CCO" }]);
    await looking.write([RECORD, { flavor: "smiles", text: "CCO" }]);
    expect(looking.outside()).toBe(true);
    editing.given(brings({ "text/plain": "CCO" }));
    expect(await editing.read(["meno"])).toEqual(RECORD);
    vi.stubGlobal("navigator", {});
    await looking.write([RECORD]);
    expect(looking.outside()).toBe(false);
  });

  it("gives what was copied elsewhere since, and not what was copied here before", async () => {
    const clip = clipboard();
    await clip.write([RECORD, { flavor: "smiles", text: "CCO" }]);
    clip.given(brings({ "text/plain": "CCN" }));
    expect(await clip.read(["meno"])).toBeNull();
    expect(await clip.read(["text"])).toEqual({ flavor: "text", text: "CCN" });
  });

  it("reads the browser's once for a paste, and again after the next press", async () => {
    browsers.read.mockResolvedValue([{ types: ["text/plain"], getType: async () => ({ text: async () => "CCN" }) }]);
    const clip = clipboard();
    expect((await clip.read(["text"]))?.text).toBe("CCN");
    expect(await clip.read(["png", "html"])).toBeNull();
    expect(browsers.read).toHaveBeenCalledTimes(1);
    page.dispatchEvent(new Event("pointerdown"));
    await clip.read(["text"]);
    expect(browsers.read).toHaveBeenCalledTimes(2);
  });

  it("gives a paste asked for during a copy what is copied", async () => {
    const clip = clipboard();
    clip.given(brings({ "text/plain": "CCN" }));
    await clip.write(COPY);
    expect((await clip.read(["meno"]))?.text).toBe("the record");
  });

  it("gives a paste into another part of Meno on the page what was still being copied as it came, also where the browser takes long to have it", async () => {
    const [from, to] = [clipboard(), clipboard()];
    to.given(brings({ "text/plain": "of before" }));
    await from.write(COPY);
    expect(await to.read(["meno"])).toBe(RECORD);
    let has = () => {};
    browsers.write.mockImplementation(() => new Promise<void>((go) => (has = go)));
    const copied = from.write([{ flavor: "meno", text: "a later one" }]);
    to.given(brings({}));
    has();
    await copied;
    expect(await to.read(["meno"])).toEqual({ flavor: "meno", text: "a later one" });
    // (one that comes after takes what is there)
    to.given(brings({ "text/plain": "from elsewhere" }));
    expect(await to.read(["meno", "text"])).toEqual({ flavor: "text", text: "from elsewhere" });
  });

  it("without the browser's: refuses the picture, keeps the drawing for this page, and says so of words alone", async () => {
    vi.stubGlobal("navigator", {});
    const clip = clipboard();
    await expect(clip.write(COPY)).rejects.toThrow("the browser let nothing be put");
    await clip.write(COPY.slice(0, 2));
    expect(await clip.read(["meno"])).toBe(RECORD);
    await expect(clip.write([{ flavor: "text", text: "CCO" }])).rejects.toThrow("the browser let nothing be put");
  });

  it("puts words and Meno's record there by a copy event where that is all there is, and the site hears none of it", async () => {
    vi.stubGlobal("navigator", {});
    const set: Record<string, string> = {};
    const site = vi.fn();
    vi.stubGlobal("document", {
      execCommand: () => (page.addEventListener("copy", site), page).dispatchEvent(Object.assign(new Event("copy"), { clipboardData: { setData: (kind: string, text: string) => void (set[kind] = text) } })),
    });
    const clip = clipboard();
    await clip.write([{ flavor: "text", text: "CCO" }, RECORD]);
    expect(set).toEqual({ "text/plain": "CCO", "application/x-meno-structure": "the record" });
    expect(site).not.toHaveBeenCalled();
  });
});
