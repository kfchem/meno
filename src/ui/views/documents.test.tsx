import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { addAtom, addTexts, createWorkspaceDocument, opensReadingFilled } from "../features/Workspace/document";
import { connectStoreToDocument, createEditorStore, EditorProvider, storeOf } from "../features/Workspace/store";
import TextColumn from "../features/Workspace/TextColumn";
import { documentsDestination, openedDocuments, type OpenedDocument } from "./documents";

// (what comes and goes eased, as it is told to: whether what is there from the first comes in, and what it goes to)
vi.mock("motion/react", async (real) => ({
  ...(await real<object>()),
  AnimatePresence: ({ initial, children }: { initial?: boolean; children: ReactNode }) => <div data-comes-in={String(initial)}>{children}</div>,
  motion: { div: ({ animate }: { animate: { width: number; opacity: number } }) => <div data-width={animate.width} data-opacity={animate.opacity} /> },
}));

const pdf = (name: string, c: string): OpenedDocument => ({ pdf: { name, sha256: c.repeat(64), size: 9, pages: [[595, 842]] } });
const text = (name: string, words = "# Notes\n", path = `/w/${name}`): OpenedDocument => ({ text: { name, text: words, path, markdown: true } });
const made = (...documents: OpenedDocument[]) => createWorkspaceDocument(openedDocuments(documents).data);

describe.each([
  ["a PDF", pdf("paper.pdf", "a"), "paper.pdf"],
  ["a text", text("notes.md"), "notes.md"],
])("%s opened from outside Meno", (_, document, name) => {
  it("has a canvas of its own, named for it, where it lies on the page and is read in the column, which fills the workspace - nothing changed", () => {
    const opened = openedDocuments([document]);
    expect(opened).toMatchObject({ kind: "workspace", label: name, data: { filename: name } });
    const doc = made(document);
    expect(doc.history().dirty).toBe(false);
    expect(doc.history().undoDepth).toBe(0);
    const { pdfs = [], texts = [] } = doc.getState();
    // (on the page as an icon, in the middle: a PDF by the middle of its page, a text by its sheet's top left)
    expect([...pdfs.map((p) => [p.name, p.icon, p.x]), ...texts.map((t) => [t.name, t.icon, t.at && t.at.x < 0 && t.at.y > 0 ? 0 : t.at])]).toEqual([[name, true, 0]]);
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = store.getState();
    expect([st.columnFilled, st.textsOpen]).toEqual([true, true]);
    expect([st.pdfShown, st.textShown]).toEqual([pdfs[0]?.id ?? null, texts[0]?.id ?? null]);
  });

  it("is in the column in the first drawing of its page, the column filling it: none slides in over the canvas", () => {
    vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1180, innerHeight: 800 }));
    const doc = made(document);
    // (the server's renderer reads a store as it began - which is what is asked here: the store not joined to its document yet)
    const first = renderToStaticMarkup(
      <EditorProvider tabId="t" document={doc}>
        <TextColumn />
      </EditorProvider>,
    );
    vi.unstubAllGlobals();
    expect(first).toContain('<div data-comes-in="false"><div data-width="1180" data-opacity="1">');
  });

  it("only hides the workspace: it is there throughout, and the column's button and key switch between the two views", () => {
    const doc = made(document);
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    doc.edit("add atom", (d) => addAtom(d, 0, 0));
    for (const filled of [false, true, false]) {
      store.getState().setColumnFilled(filled);
      const st = store.getState();
      expect([st.columnFilled, st.textsOpen, st.model.atoms.length]).toEqual([filled, true, 1]);
      expect(st.pdfShown != null || st.textShown != null).toBe(true);
    }
  });

  it("shut, leaves its canvas with the file on the page, nothing to undo - and read again is beside the canvas, as any is", () => {
    const doc = made(document);
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const { pdfShown, textShown } = st();
    if (pdfShown != null) st().stopReadingPdf(pdfShown);
    else st().stopReadingText(textShown!);
    expect([st().textsOpen, st().pdfShown, st().textShown]).toEqual([false, null, null]);
    expect([st().pdfs.length + st().texts.length, doc.history().undoDepth, doc.history().dirty]).toEqual([1, 0, false]);
    expect(st().columnFilled).toBe(false);
    if (pdfShown != null) st().readPdf(pdfShown);
    else st().readText(textShown!);
    expect([st().textsOpen, st().columnFilled]).toEqual([true, false]);
  });

  it("keeps the view the chemist chose where the canvas is made again for the same document", () => {
    const doc = made(document);
    storeOf(doc).getState().setColumnFilled(false);
    expect(storeOf(doc).getState().columnFilled).toBe(false);
  });
});

describe("documents opened from outside Meno", () => {
  const [a, b, c, d] = ["a", "b", "c", "d"].map((x) => pdf(`${x}.pdf`, x));
  const sha = (x: string) => ({ sha256: x.repeat(64) });

  it("opened together share a canvas, the first read, PDF or text, the others on the page", () => {
    const read = (...documents: OpenedDocument[]) => {
      const doc = made(...documents);
      const store = createEditorStore(doc);
      const { pdfs = [], texts = [] } = doc.getState();
      const as = store.getState();
      return [pdfs.map((p) => !!p.reading), texts.map((t) => t.reading !== false && !!t.at), as.pdfShown, as.textShown];
    };
    expect(read(a, b)).toEqual([[true, false], [], 1, null]);
    expect(read(a, text("n.md"))).toEqual([[true], [false], 1, null]);
    expect(read(text("n.md"), a, text("m.md"))).toEqual([[false], [true, false], null, 1]);
    expect(openedDocuments([text("n.md"), a]).label).toBe("n.md");
  });

  it("a workspace's texts, as it is opened: the last one read in the column is there, not one that lies on the page alone", () => {
    const at = { x: 0, y: 0 };
    const shown = (...reading: (false | undefined)[]) => {
      const doc = createWorkspaceDocument({ texts: [] });
      doc.amend((d) => addTexts(d, reading.map((r, i) => ({ name: `${i}.md`, text: `${i}`, at, ...(r === false ? { reading: r } : {}) }))).doc);
      const st = createEditorStore(doc).getState();
      return [st.textShown, st.textsOpen, st.columnFilled];
    };
    expect(shown(undefined, false)).toEqual([1, true, false]);
    expect(shown(false)).toEqual([null, false, false]);
    expect(shown()).toEqual([null, false, false]);
  });

  it("with none to read fill nothing", () => {
    for (const readFilled of ["pdf", "text"]) expect(opensReadingFilled(createWorkspaceDocument({ pdfs: [], texts: [], readFilled }))).toBe(false);
  });

  it("bring a tab that holds them already forward, as it was left, and the rest open together", () => {
    const tabs = [{ id: "t1", pdfs: [sha("a")] }, { id: "t2" }, { id: "t3", pdfs: [sha("c"), sha("d")] }];
    expect(documentsDestination(true, [a], tabs)).toEqual({ forward: ["t1"], fresh: [], intoFront: [] });
    // (several in one go: each tab once, in the order they came; the new ones together; the same one twice, once)
    const n = text("n.md");
    expect(documentsDestination(true, [c, b, a, n, d, b, n], tabs)).toEqual({ forward: ["t3", "t1"], fresh: [b, n], intoFront: [] });
    expect(documentsDestination(true, [], tabs)).toEqual({ forward: [], fresh: [], intoFront: [] });
  });

  it("a text is held where its name, words and place are: as it was opened too, written on since - not one whose file has changed, nor another's of its name", () => {
    const as = { name: "n.md", text: "one\ntwo\n", path: "/w/n.md" };
    const forward = (now: typeof as, file: OpenedDocument, opened?: (typeof as)[]) => documentsDestination(true, [file], [{ id: "t", texts: [now], opened }]).forward;
    expect(forward(as, text("n.md", "one\ntwo\n"))).toEqual(["t"]);
    // (its lines ended as Windows ends them)
    expect(forward(as, text("n.md", "one\r\ntwo\r\n"))).toEqual(["t"]);
    expect(forward({ ...as, text: "one\nthree\n" }, text("n.md", "one\ntwo\n"), [as])).toEqual(["t"]);
    expect(forward(as, text("n.md", "another\n"), [as])).toEqual([]);
    expect(forward(as, text("n.md", "one\ntwo\n", "/elsewhere/n.md"), [as])).toEqual([]);
    // (taken out of the workspace since)
    expect(documentsDestination(true, [text("n.md", "one\ntwo\n")], [{ id: "t", texts: [], opened: [as] }]).forward).toEqual([]);
  });

  it("opened by Open, or dropped, go onto the workspace in front", () => {
    const all = [a, text("n.md")];
    expect(documentsDestination(false, all, [{ id: "t1", pdfs: [sha("a")] }])).toEqual({ forward: [], fresh: [], intoFront: all });
  });
});
