/**
 * Which PDFs are open, and what becomes of one's analysis as it is shut and opened again (docs/PDF.md, *A PDF being analyzed*): it ends
 * at once as no workspace has the PDF any more, what was found kept, and goes on from there as one has it again - never where the person
 * had stopped it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentStore } from "../../../../lib/doc";
import { useNotices } from "../../../notices";
import { usePdfAnalyses } from "../../../pdfAnalyses";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { forgetIndex, hurryIndex, indexGoing, indexLeft, indexPdf, indexProgress, indexStopped, labelPlaces, type PageLabels } from "./compoundIndex";
import { analysisNoticeId, pdfNamed } from "./pdfAnalysis";
import { whenShut, workspaceOpened, workspaceShut } from "./pdfsOpen";

const SHA = "c".repeat(64);
const SI = "d".repeat(64);
const now = (go: () => void) => go();
const pill = (sha = SHA) => usePdfAnalyses.getState().all.find((a) => a.sha256 === sha);

/** A PDF's pages read one at a time, each when the test lets it, a compound numbered by its page on each: `fail`, those that cannot be read. */
function pages(fail: number[] = []) {
  const begun: number[] = [];
  const waiting: (() => void)[] = [];
  const read: PageLabels = (p) => {
    begun.push(p);
    return new Promise((done) => waiting.push(() => done(fail.includes(p) ? null : [{ figure: [0, 0, 9, 9], labels: [{ label: String(p + 1), key: "0:0", box: [0, 0, 1, 1] }] as never }])));
  };
  const next = async () => {
    await vi.waitFor(() => expect(waiting.length).toBeGreaterThan(0));
    waiting.shift()!();
    for (let k = 0; k < 8; k++) await Promise.resolve();
  };
  return { read, next, begun };
}

const opened = new Set<DocumentStore<WorkspaceDocument>>();
/** What is open looked at: done once what goes on is (`look`). */
const looked = async () => {
  for (let k = 0; k < 3; k++) await Promise.resolve();
};
/** A tab opened with the PDFs `shas` on its page. */
async function tab(shas: string[] = [SHA], name = "paper.pdf") {
  const doc = createWorkspaceDocument();
  opened.add(doc);
  workspaceOpened(doc);
  put(doc, shas, name);
  await looked();
  return doc;
}
const put = (doc: DocumentStore<WorkspaceDocument>, shas: string[], name = "paper.pdf") =>
  doc.edit("PDF", (d) => ({ ...d, pdfs: [...(d.pdfs ?? []), ...shas.map((sha256, i) => ({ id: (d.pdfs?.length ?? 0) + i + 1, name, sha256, pages: [[595, 842]], page: 0, x: 0, y: 0 }) as never)] }));
const taken = (doc: DocumentStore<WorkspaceDocument>, sha: string) => doc.edit("delete PDF", (d) => ({ ...d, pdfs: (d.pdfs ?? []).filter((p) => p.sha256 !== sha) }));
async function shut(doc: DocumentStore<WorkspaceDocument>) {
  opened.delete(doc);
  workspaceShut(doc);
  await looked();
}

beforeEach(() => {
  for (const sha of [SHA, SI]) forgetIndex(sha);
  pdfNamed(SHA, "paper.pdf");
});
afterEach(async () => {
  for (const doc of [...opened]) await shut(doc);
  for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
});

describe("a PDF's analysis, as the PDF is shut", () => {
  it("ends at once with the only tab that has it: its pill gone, no page begun after the one under way, what was found kept, and nothing said", async () => {
    const { read, next, begun } = pages();
    const doc = await tab();
    const done = indexPdf(SHA, 4, read, now, now);
    await next();
    await vi.waitFor(() => expect(begun).toEqual([0, 1]));
    expect(pill()?.percent).toBe(25);
    await shut(doc);
    expect([pill(), indexLeft(SHA), indexStopped(SHA)]).toEqual([undefined, true, false]);
    await next();
    await done;
    expect([begun, indexGoing(SHA)]).toEqual([[0, 1], false]);
    expect([labelPlaces(SHA, "1").length, labelPlaces(SHA, "2").length, indexProgress(SHA)]).toEqual([1, 1, { read: 2, past: 2, of: 4 }]);
    expect([pill(), useNotices.getState().notices.find((n) => n.id === analysisNoticeId(SHA))]).toEqual([undefined, undefined]);
  });

  it("ends at once where it waits for the hands to rest: no page is begun for it", async () => {
    const { read, begun } = pages();
    const doc = await tab();
    const done = indexPdf(SHA, 2, read, () => {}, now);
    await shut(doc);
    await done;
    expect([begun, indexGoing(SHA), pill()]).toEqual([[], false, undefined]);
  });

  it("waits for no idle moment to end once the page under way is read, and a page not read as its PDF was shut is one not come to: read as it is open again", async () => {
    const begun: number[] = [];
    let fails = (): void => {};
    const read: PageLabels = (p) => {
      begun.push(p);
      return begun.length > 1 ? Promise.resolve([]) : new Promise((_, no) => (fails = () => no(new Error("shut"))));
    };
    let idles = 0;
    const once = (go: () => void) => void (++idles === 2 || go());
    const doc = await tab();
    const done = indexPdf(SHA, 2, read, once, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    await shut(doc);
    fails();
    await done;
    expect([begun, idles, indexProgress(SHA)]).toEqual([[0], 1, { read: 0, past: 0, of: 2 }]);
    idles = 5;
    await tab();
    await vi.waitFor(() => expect(indexProgress(SHA)).toEqual({ read: 2, past: 2, of: 2 }));
    expect(begun).toEqual([0, 0, 1]);
  });

  it("goes on by itself once the PDF is open again, from the percent it had come to, by the name it has there - past a page that could not be read, said at the end", async () => {
    const { read, next, begun } = pages([0]);
    const doc = await tab();
    const first = indexPdf(SHA, 4, read, now, now);
    await next();
    await vi.waitFor(() => expect(begun).toEqual([0, 1]));
    await shut(doc);
    await next();
    await first;
    await tab([SHA], "the paper again.pdf");
    expect(pill()).toMatchObject({ name: "the paper again.pdf", percent: 50 });
    await next();
    await next();
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(false));
    expect([begun, pill()]).toEqual([[0, 1, 2, 3], undefined]);
    expect(useNotices.getState().notices.find((n) => n.id === analysisNoticeId(SHA))?.text).toBe("1 of 4 pages could not be analyzed.");
  });

  it("opened again at once, while the page under way is read still, goes on in the same going: no page is read twice", async () => {
    const { read, next, begun } = pages();
    const doc = await tab();
    const done = indexPdf(SHA, 3, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    await shut(doc);
    await tab();
    expect(pill()?.percent).toBe(0);
    for (let k = 0; k < 3; k++) await next();
    await done;
    expect(begun).toEqual([0, 1, 2]);
  });

  it("stays as it was where the person had stopped it: not begun as the PDF is opened again, and gone on with when asked", async () => {
    const { read, next, begun } = pages();
    const doc = await tab();
    const done = indexPdf(SHA, 3, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    pill()!.stop();
    await shut(doc);
    await next();
    await done;
    await tab();
    expect([pill(), indexGoing(SHA), indexStopped(SHA), begun]).toEqual([undefined, false, true, [0]]);
    void indexPdf(SHA, 3, read, now, now);
    expect(pill()?.percent).toBe(33);
    await next();
    await next();
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(false));
  });

  it("is not begun by opening the PDF again where it was not under way: nothing had asked for it, or it was done", async () => {
    await shut(await tab());
    await tab();
    expect([indexGoing(SHA), pill()]).toEqual([false, undefined]);
    const { read, next, begun } = pages();
    const done = indexPdf(SHA, 1, read, now, now);
    await next();
    await done;
    for (const doc of [...opened]) await shut(doc);
    await tab();
    expect([begun, indexGoing(SHA)]).toEqual([[0], false]);
  });

  it("shut as its last page is read, is done: nothing is left to go on with", async () => {
    const { read, next, begun } = pages();
    const doc = await tab();
    const done = indexPdf(SHA, 1, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    await shut(doc);
    await next();
    await done;
    await tab();
    expect([indexGoing(SHA), pill(), indexProgress(SHA)]).toEqual([false, undefined, { read: 1, past: 1, of: 1 }]);
  });

  it("goes on at the pace it had: one someone waited on waits for no idle moment after it either", async () => {
    const { read, next, begun } = pages();
    const doc = await tab();
    const never = () => {};
    void indexPdf(SHA, 3, read, never, now);
    hurryIndex(SHA);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    await shut(doc);
    await next();
    await tab();
    await next();
    await next();
    expect(begun).toEqual([0, 1, 2]);
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(false));
  });
});

describe("a PDF as long as some workspace has it", () => {
  it("is open still as one of two tabs of it is shut: its analysis goes on, its pill never gone", async () => {
    const { read, next, begun } = pages();
    const [a, b] = [await tab(), await tab()];
    void indexPdf(SHA, 3, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    const seen: boolean[] = [];
    const stop = usePdfAnalyses.subscribe(() => seen.push(!!pill()));
    await shut(a);
    await next();
    expect([pill()?.percent, begun, seen.includes(false)]).toEqual([33, [0, 1], false]);
    await shut(b);
    stop();
    expect(pill()).toBeUndefined();
    await next();
  });

  it("ends, and goes on, with the PDF deleted from the page and that undone; another PDF's goes on meanwhile", async () => {
    const [a, b] = [pages(), pages()];
    const doc = await tab([SHA, SI]);
    void indexPdf(SHA, 3, a.read, now, now);
    void indexPdf(SI, 2, b.read, now, now);
    await vi.waitFor(() => expect([a.begun, b.begun]).toEqual([[0], [0]]));
    taken(doc, SHA);
    await looked();
    expect([!!pill(), !!pill(SI)]).toEqual([false, true]);
    await a.next();
    await vi.waitFor(() => expect(indexGoing(SHA)).toBe(false));
    doc.undo();
    await looked();
    expect(pill()?.percent).toBe(33);
    for (let k = 0; k < 2; k++) await a.next();
    for (let k = 0; k < 2; k++) await b.next();
    await vi.waitFor(() => expect([indexGoing(SHA), indexGoing(SI)]).toEqual([false, false]));
    expect([a.begun, b.begun]).toEqual([[0, 1, 2], [0, 1]]);
  });

  it("was never shut where it goes from one workspace to another in one go", async () => {
    const { read, next, begun } = pages();
    const [from, to] = [await tab(), await tab([])];
    void indexPdf(SHA, 2, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    const seen: boolean[] = [];
    const stop = usePdfAnalyses.subscribe(() => seen.push(!!pill()));
    taken(from, SHA);
    put(to, [SHA]);
    await looked();
    stop();
    expect([!!pill(), seen]).toEqual([true, []]);
    await next();
    await next();
  });

  it("is not held by a picture cut from it, or by a set of its compounds", async () => {
    const { read, next, begun } = pages();
    const doc = await tab();
    doc.edit("picture", (d) => ({ ...d, pictures: [{ id: 1, sha256: "f".repeat(64), name: "cut.png", x: 0, y: 0, w: 1, h: 1, from: { sha256: SHA, page: 0, box: [0, 0, 9, 9] } } as never], sets: [{ id: 1, x0: 0, x1: 1, y0: 0, y1: 1, compounds: { pdfs: [SHA], put: [] } } as never] }));
    void indexPdf(SHA, 2, read, now, now);
    await vi.waitFor(() => expect(begun).toEqual([0]));
    taken(doc, SHA);
    await looked();
    expect(pill()).toBeUndefined();
    await next();
  });

  it("asked for while it is open nowhere, is begun once it is open again, and not before", async () => {
    const { read, next, begun } = pages();
    const doc = await tab([SI]);
    put(doc, [SHA]);
    await looked();
    taken(doc, SHA);
    await looked();
    await indexPdf(SHA, 1, read, () => {}, now);
    hurryIndex(SHA);
    expect([begun, indexGoing(SHA), pill()]).toEqual([[], false, undefined]);
    doc.undo();
    await looked();
    expect(pill()?.percent).toBe(0);
    await next();
    expect(begun).toEqual([0]);
  });
});

describe("what goes on for one workspace alone", () => {
  it("is ended as that workspace is shut, once, and no other's", async () => {
    const [a, b] = [await tab(), await tab()];
    const done: string[] = [];
    whenShut(a, () => done.push("a"));
    whenShut(b, () => done.push("b"));
    await shut(a);
    workspaceShut(a);
    expect(done).toEqual(["a"]);
  });
});
