/**
 * A PDF being read, said in the window's corner (docs/PDF.md, *A PDF being read*): one card while its pages are gone through, said in
 * its place page by page and never let go between them; once they have been, how it ended, for the notices' while, and gone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNotices } from "../../../notices";
import { forgetIndex, indexPdf, type PageLabels } from "./compoundIndex";
import { pdfNamed, readingNoticeId } from "./pdfReadingNotice";

const SHA = "a".repeat(64);
const ID = readingNoticeId(SHA);
const now = (go: () => void) => go();
const card = () => useNotices.getState().notices.find((n) => n.id === ID);

/** A PDF's pages read one at a time, each when the test lets it: `fail`, those that cannot be read. */
function pages(fail: number[] = []) {
  const waiting: (() => void)[] = [];
  const read: PageLabels = (p) => new Promise((done) => waiting.push(() => done(fail.includes(p) ? null : [])));
  const next = async () => {
    await vi.waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    waiting.shift()!();
    await Promise.resolve();
  };
  return { read, next };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  forgetIndex(SHA);
  pdfNamed(SHA, "paper.pdf");
});
afterEach(() => {
  for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
  vi.useRealTimers();
});

describe("a PDF being read, said in the corner", () => {
  it("says it while its pages are read, page by page in one card that stays - never gone between pages, however long a page takes", async () => {
    const { read, next } = pages();
    // (each time the notices change while it reads: whether its card is there)
    const there: boolean[] = [];
    const stop = useNotices.subscribe(() => there.push(!!card()));
    const done = indexPdf(SHA, 3, read, now, now);
    expect(card()).toMatchObject({ title: "Reading paper.pdf", text: "Page 1 of 3", stays: true });
    // (a page that takes longer than a notice's while: still said)
    vi.advanceTimersByTime(20_000);
    await next();
    expect(card()).toMatchObject({ title: "Reading paper.pdf", text: "Page 2 of 3" });
    await next();
    expect(card()?.text).toBe("Page 3 of 3");
    await next();
    await done;
    stop();
    expect(there.length).toBeGreaterThan(2);
    expect(there.every(Boolean)).toBe(true);
  });

  it("once read, says so for the notices' while and goes - never still saying it reads", async () => {
    const { read, next } = pages();
    const done = indexPdf(SHA, 2, read, now, now);
    await next();
    await next();
    await done;
    expect(card()).toMatchObject({ title: "Finished reading paper.pdf", text: "All 2 pages read." });
    expect(card()?.stays).toBeFalsy();
    vi.advanceTimersByTime(9000);
    expect(card()).toBeUndefined();
  });

  it("says a PDF of one page as one: its page read, or not", async () => {
    for (const [fail, said] of [
      [[], "1 page read."],
      [[0], "Its page could not be read."],
    ] as const) {
      forgetIndex(SHA);
      const { read, next } = pages([...fail]);
      const done = indexPdf(SHA, 1, read, now, now);
      expect(card()).toMatchObject({ title: "Reading paper.pdf", text: "Page 1 of 1", stays: true });
      await next();
      await done;
      expect(card()).toMatchObject({ title: "Finished reading paper.pdf", text: said });
    }
  });

  it("says once, quietly, how many pages could not be read, and goes - a page not read is not still reading", async () => {
    const { read, next } = pages([1]);
    const done = indexPdf(SHA, 3, read, now, now);
    await next();
    await next();
    await next();
    await done;
    expect(card()).toMatchObject({ title: "Finished reading paper.pdf", text: "2 of 3 pages read; 1 page could not be read." });
    vi.advanceTimersByTime(9000);
    expect(card()).toBeUndefined();
  });

  it("says nothing where every page has been read already, and nothing more once a hand lets the card go", async () => {
    const first = pages();
    const done = indexPdf(SHA, 1, first.read, now, now);
    await first.next();
    await done;
    useNotices.getState().dismiss(ID);
    // (gone through again, nothing left: no card)
    await indexPdf(SHA, 1, first.read, now, now);
    expect(card()).toBeUndefined();
    // (another PDF, its card let go while it reads: not said again, nor how it ended)
    forgetIndex(SHA);
    const { read, next } = pages();
    const again = indexPdf(SHA, 2, read, now, now);
    useNotices.getState().dismiss(ID);
    await next();
    expect(card()).toBeUndefined();
    await next();
    await again;
    expect(card()).toBeUndefined();
  });
});
