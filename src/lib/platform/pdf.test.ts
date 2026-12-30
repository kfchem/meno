import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainOnly } from "../../test/plainOnly";
import { standInShell, takenAway } from "../../test/shellTrace/shell";
import { RUNS } from "../../test/shellTrace/runs";
import type { Platform } from "./types";
import { measured } from "../../testing/timeouts";

beforeEach(() => vi.resetModules());
afterEach(takenAway);

const SHA = "a".repeat(64);
const HELD = { sha256: SHA, size: 4, pages: [[595, 842]] };
const LINK = { rect: [0, 0, 10, 10], uri: "https://example.com/" };
/** The runs of the trace that a PDF is read, drawn, made, printed or saved in, or a link opened. */
const OURS = ["pdf", "the pages of a PDF drawn", "the figures of a PDF read", "links opened and a PDF saved"];

describe("PDFs, the platform held to plain data,", () => {
  // (as it is, they are the trace's own runs: src/test/shellTrace)
  it.each(OURS)("ask the same of the app's shell: %s", async (name) => {
    const { answers, go } = RUNS[name];
    const asked = async (through: (p: Platform) => Platform) => {
      vi.resetModules();
      const shell = standInShell(answers);
      const { setPlatform } = await import("./index");
      const { app } = await import("./app");
      setPlatform(through(app()));
      await go(shell);
      takenAway();
      // (its own steps aside: an answer a tick later, what is asked beside another may come after it)
      return shell.lines.filter((l) => !l.startsWith("#")).sort();
    };
    const plain = await asked(plainOnly);
    expect(plain.length).toBeGreaterThan(0);
    expect(plain).toEqual(await asked((p) => p));
  }, measured(1_250));

  it("come back as they were given: what is held, its bytes, its links, what may be printed", async () => {
    standInShell({ pdf_hold_bytes: HELD, pdf_bytes: new Uint8Array([1, 2, 3, 4]).buffer, pdf_links: [LINK], pdf_printing: "low" });
    const { setPlatform } = await import("./index");
    const { app } = await import("./app");
    setPlatform(plainOnly(app()));
    const reader = await import("../pdf/reader");
    expect(await reader.holdPdfBytes(new Uint8Array([1, 2, 3, 4]))).toEqual(HELD);
    expect(await reader.pdfBytes(SHA)).toEqual(new Uint8Array([1, 2, 3, 4]));
    await new Promise<void>((came) => void reader.linksOf(SHA, 0, came));
    expect(reader.linksOf(SHA, 0)).toEqual([LINK]);
    expect(await (await import("../pdf/print")).printingOf(SHA)).toBe("low");
  });
});

describe("where there is no reader of PDFs - a page, or no shell -", () => {
  it.each(["page", "none"])("nothing is asked, and what cannot be done is said in words: %s", async (which) => {
    // (the desktop shell there to be asked, were it asked)
    const shell = standInShell({ pdf_hold_bytes: HELD, pdf_links: [LINK] });
    const { setPlatform } = await import("./index");
    const p = which === "page" ? (await import("./page")).page() : (await import("./none")).none;
    expect(p.pdf).toBeNull();
    setPlatform(p);
    const reader = await import("../pdf/reader");
    await expect(reader.holdPdfBytes(new Uint8Array(4))).rejects.toThrow("PDFs are read in the app.");
    await expect((await import("../pdf/print")).askWindowToPrint()).rejects.toThrow("Printing is done in the app.");
    const refused = vi.fn();
    reader.holdPdfsOf({ files: [{ sha256: SHA, media: "application/pdf" }], data: () => null }, refused);
    expect(reader.linksOf(SHA, 0)).toBeNull();
    expect(await (await import("../pdf/figures")).figuresOn(SHA, 0)).toEqual([]);
    expect((await (await import("../pdf/text")).textOf(SHA, 0)).codes).toHaveLength(0);
    expect(await (await import("../../ui/features/Workspace/utils/readFigure")).readBox(SHA, 0, [0, 0, 1, 1])).toEqual({ none: "Figures are read in the app." });
    expect(refused).not.toHaveBeenCalled();
    expect(shell.lines).toEqual([]);
  });
});

describe("a link opened outside Meno", () => {
  it("is opened by a page in a tab of its own, which knows nothing of the page", async () => {
    const opened = vi.fn();
    vi.stubGlobal("open", opened);
    await (await import("./page")).page().open!.link("https://example.com/");
    expect(opened.mock.calls).toEqual([["https://example.com/", "_blank", "noopener,noreferrer"]]);
  });

  it("is opened by nothing where no shell is", async () => {
    expect((await import("./none")).none.open).toBeNull();
  });
});
