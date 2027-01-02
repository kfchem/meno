/**
 * A PDF being analyzed, said at the window's bottom right (docs/PDF.md, *A PDF being analyzed*): how much of it, in percent, while its
 * pages are gone through; stopped by the person, what was found kept and nothing begun again till it is asked for; and once done, nothing
 * but the pages that could not be analyzed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNotices } from "../../../notices";
import { usePdfAnalyses } from "../../../pdfAnalyses";
import { usePresentingWindow } from "../../../presenting";
import { analyzedPercent, forgetIndex, hurryIndex, indexGoing, indexPdf, indexProgress, indexStopped, labelPlaces, onIndexGrown, stopIndex, type PageLabels } from "./compoundIndex";
import { indexOnce } from "./compoundLens";
import { analysisNoticeId, pdfNamed } from "./pdfAnalysis";

const SHA = "a".repeat(64);
const SI = "b".repeat(64);
const now = (go: () => void) => go();
const pill = (sha = SHA) => usePdfAnalyses.getState().all.find((a) => a.sha256 === sha);
const notice = () => useNotices.getState().notices.find((n) => n.id === analysisNoticeId(SHA));

/** A PDF's pages read one at a time, each when the test lets it, a compound numbered by its page on each: `fail`, those that cannot be read, the first time. */
function pages(fail: number[] = []) {
  const failing = new Set(fail);
  const begun: number[] = [];
  const waiting: (() => void)[] = [];
  const read: PageLabels = (p) => {
    begun.push(p);
    return new Promise((done) => waiting.push(() => done(failing.delete(p) ? null : [{ figure: [0, 0, 9, 9], labels: [{ label: String(p + 1), key: "0:0", box: [0, 0, 1, 1] }] as never }])));
  };
  const next = async () => {
    await vi.waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    waiting.shift()!();
    for (let k = 0; k < 5; k++) await Promise.resolve();
  };
  return { read, next, begun };
}

beforeEach(() => {
  for (const sha of [SHA, SI]) forgetIndex(sha);
  pdfNamed(SHA, "paper.pdf");
  pdfNamed(SI, "SI.pdf");
});
afterEach(() => {
  usePresentingWindow.setState({ on: false });
  for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
});

describe("how much of a PDF has been analyzed", () => {
  it("is a whole number rounded down, and 100 never said", () => {
    expect([[0, 40], [1, 3], [2, 3], [14, 40], [199, 200], [999, 1000], [40, 40], [0, 0]].map(([past, of]) => analyzedPercent({ past, of }))).toEqual([0, 33, 66, 35, 99, 99, 99, 0]);
  });
});

describe("a PDF being analyzed, said in the corner", () => {
  it("says its name and how much, never less than it did - a page that could not be read gone past too -, and nothing once every page was read", async () => {
    const { read, next } = pages();
    const seen: number[] = [];
    const stop = usePdfAnalyses.subscribe((s) => s.all[0] && seen.push(s.all[0].percent));
    const done = indexPdf(SHA, 3, read, now, now);
    expect(pill()).toMatchObject({ name: "paper.pdf", percent: 0 });
    await next();
    await next();
    await next();
    await done;
    stop();
    expect([...new Set(seen)]).toEqual([0, 33, 66, 99]);
    expect([pill(), notice()]).toEqual([undefined, undefined]);
  });

  it("says once how many pages could not be analyzed - gone past in the percent -, a PDF of one page as one", async () => {
    const { read, next } = pages([0]);
    const done = indexPdf(SHA, 3, read, now, now);
    await next();
    expect(pill()?.percent).toBe(33);
    await next();
    await next();
    await done;
    expect(pill()).toBeUndefined();
    expect(notice()).toMatchObject({ title: "Analysis of paper.pdf", text: "1 of 3 pages could not be analyzed." });
    expect(notice()?.stays).toBeFalsy();
    forgetIndex(SHA);
    const one = pages([0]);
    const again = indexPdf(SHA, 1, one.read, now, now);
    expect(notice()).toBeUndefined();
    await one.next();
    await again;
    expect(notice()?.text).toBe("Its page could not be analyzed.");
  });

  it("says nothing of one whose every page has been read already", async () => {
    const { read, next } = pages();
    const done = indexPdf(SHA, 1, read, now, now);
    await next();
    await done;
    const said = vi.fn();
    const stop = usePdfAnalyses.subscribe(said);
    await indexPdf(SHA, 1, read, now, now);
    stop();
    expect(said).not.toHaveBeenCalled();
  });

  it("says several at once, each its own: one stopped, the other goes on", async () => {
    const [a, b] = [pages(), pages()];
    const first = indexPdf(SHA, 2, a.read, now, now);
    const second = indexPdf(SI, 4, b.read, now, now);
    await b.next();
    expect(usePdfAnalyses.getState().all.map((x) => [x.name, x.percent])).toEqual([["paper.pdf", 0], ["SI.pdf", 25]]);
    pill()!.stop();
    expect(usePdfAnalyses.getState().all.map((x) => x.name)).toEqual(["SI.pdf"]);
    await a.next();
    await first;
    for (let k = 0; k < 3; k++) await b.next();
    await second;
    expect([a.begun, b.begun]).toEqual([[0], [0, 1, 2, 3]]);
  });

  it("holds the notice of pages not analyzed back over a talk, as what is said in the corner is", async () => {
    usePresentingWindow.setState({ on: true });
    const { read, next } = pages([0]);
    const done = indexPdf(SHA, 1, read, now, now);
    await next();
    await done;
    expect(notice()).toBeUndefined();
    usePresentingWindow.setState({ on: false });
    expect(notice()?.text).toBe("Its page could not be analyzed.");
  });
});

describe("a PDF's analysis stopped", () => {
  it("ends after the page under way, keeps what was found, says no pages unread, and begins again by itself never", async () => {
    const { read, next, begun } = pages();
    const done = indexPdf(SHA, 4, read, now, now);
    await next();
    await vi.waitFor(() => expect(begun).toEqual([0, 1]));
    pill()!.stop();
    // (gone at the press; the page under way read still)
    expect([pill(), indexStopped(SHA)]).toEqual([undefined, true]);
    await next();
    await done;
    expect([indexGoing(SHA), indexStopped(SHA)]).toEqual([false, true]);
    expect([labelPlaces(SHA, "1").length, labelPlaces(SHA, "2").length, indexProgress(SHA)]).toEqual([1, 1, { read: 2, past: 2, of: 4 }]);
    expect(notice()).toBeUndefined();
    // (a card that waits on it asks it to hurry: nothing is begun)
    hurryIndex(SHA);
    await Promise.resolve();
    expect(begun).toEqual([0, 1]);
  });

  it("goes on with the pages left when asked for anew, from where it was", async () => {
    const { read, next, begun } = pages();
    const first = indexPdf(SHA, 3, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    stopIndex(SHA);
    await next();
    await first;
    const again = indexPdf(SHA, 3, read, now, now);
    expect([pill()?.percent, indexStopped(SHA)]).toEqual([33, false]);
    await next();
    await next();
    await again;
    expect(begun).toEqual([0, 1, 2]);
    expect(pill()).toBeUndefined();
  });

  it("goes on from the percent it was stopped at, past a page that could not be read, which is tried again the next time it is asked for", async () => {
    const { read, next, begun } = pages([0]);
    const first = indexPdf(SHA, 4, read, now, now);
    await next();
    await vi.waitFor(() => expect(begun).toEqual([0, 1]));
    stopIndex(SHA);
    await next();
    await first;
    const at = analyzedPercent(indexProgress(SHA)!);
    expect(at).toBe(50);
    const again = indexPdf(SHA, 4, read, now, now);
    expect(pill()?.percent).toBe(at);
    await next();
    expect(pill()?.percent).toBe(75);
    await next();
    await again;
    expect(begun).toEqual([0, 1, 2, 3]);
    expect(notice()?.text).toBe("1 of 4 pages could not be analyzed.");
    const last = indexPdf(SHA, 4, read, now, now);
    await next();
    await last;
    expect([begun[4], indexProgress(SHA)]).toEqual([0, { read: 4, past: 4, of: 4 }]);
  });

  it("is not begun again by the pointer coming over the PDF, for the first time too", async () => {
    const { read, next, begun } = pages();
    const first = indexPdf(SHA, 3, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    stopIndex(SHA);
    await next();
    await first;
    indexOnce(SHA, 3, "paper.pdf");
    expect([indexGoing(SHA), indexStopped(SHA), pill()]).toEqual([false, true, undefined]);
  });

  it("goes on in the same going where it is asked for while the page under way is read still", async () => {
    const { read, next, begun } = pages();
    const first = indexPdf(SHA, 2, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    stopIndex(SHA);
    expect(indexPdf(SHA, 2, read, now, now)).toBe(first);
    expect(pill()).toBeDefined();
    await next();
    await next();
    await first;
    expect(begun).toEqual([0, 1]);
  });

  it("tells those filling from it once it has ended with pages left: none goes on saying that it is analyzed", async () => {
    const { read, next } = pages([1]);
    const going: boolean[] = [];
    const stop = onIndexGrown(SHA, () => going.push(indexGoing(SHA)));
    const done = indexPdf(SHA, 2, read, now, now);
    await next();
    await next();
    await done;
    stop();
    expect(going[going.length - 1]).toBe(false);
  });

  it("waiting for the hands to rest, ends at once: no page is begun for it", async () => {
    const { read, begun } = pages();
    const done = indexPdf(SHA, 2, read, () => {}, now);
    stopIndex(SHA);
    await done;
    expect([begun, indexGoing(SHA)]).toEqual([[], false]);
  });

  it("stopped as its last page is read, is done: nothing is left to go on with", async () => {
    const { read, next, begun } = pages();
    const done = indexPdf(SHA, 1, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    stopIndex(SHA);
    await next();
    await done;
    expect(indexStopped(SHA)).toBe(false);
  });
});
