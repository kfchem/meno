/**
 * Documents opened from outside Meno - double-clicked, or opened with it
 * from the system: a PDF, or a text (docs/PDF.md, *Step 1*; docs/
 * WORKSPACE.md, *Texts*). One rule for both: each lies on the page of a
 * canvas of its own, and the first of them is read in the column, which
 * fills the workspace; one a tab holds already brings that tab forward, as
 * it was left. Opened by Open, or dropped, they go to the workspace in
 * front, as they always did (./pdfs, ./texts).
 */
import type { OpenedPdf } from "./pdfs";
import type { OpenedText } from "./texts";

/** A document opened: a PDF, or a text. */
export type OpenedDocument = { pdf: OpenedPdf; text?: undefined } | { text: OpenedText; pdf?: undefined };

/** What a tab holds of them, as far as it is asked here: its PDFs; its texts, as they are now; and the texts it was opened with, as their files had them. */
export type DocumentsHeld = {
  id: string;
  pdfs?: readonly { sha256: string }[];
  texts?: readonly Pick<OpenedText, "name" | "text" | "path">[];
  opened?: readonly Pick<OpenedText, "name" | "text" | "path">[];
};

/** A text's words, its lines ended one way: a file's may end as Windows ends them, a text held has them ended "\n". */
const words = (text: string) => text.replace(/\r\n?/g, "\n");

/** Whether `a` is the text `b`: the same name and words - and, where both say where they are, the same file. */
const sameText = (a: Pick<OpenedText, "name" | "text" | "path">, b: Pick<OpenedText, "name" | "text" | "path">) =>
  a.name === b.name && (a.path == null || b.path == null || a.path === b.path) && words(a.text) === words(b.text);

/**
 * Whether a tab holds `d`: a PDF by its bytes; a text by its name and words, as they are in the tab now or as they were when the tab was
 * opened for it - one written on in Meno since, its file unchanged, is that text still; one whose file has changed since is not.
 */
const holds = (tab: DocumentsHeld, d: OpenedDocument): boolean => {
  if (d.pdf) return !!tab.pdfs?.some((p) => p.sha256 === d.pdf.sha256);
  const now = tab.texts ?? [];
  return now.some((t) => sameText(t, d.text)) || (!!tab.opened?.some((t) => sameText(t, d.text)) && now.some((t) => t.name === d.text.name));
};

const same = (a: OpenedDocument, b: OpenedDocument): boolean => (a.pdf ? a.pdf.sha256 === b.pdf?.sha256 : !!b.text && sameText(a.text, b.text));

/**
 * Where documents opened go, given the tabs. From outside Meno (`outside`): those a tab holds already bring it `forward` - each tab once,
 * in the order they came - and the rest, `fresh`, each once, are opened together in a canvas of their own (`openedDocuments`). By Open,
 * or dropped: all `intoFront`.
 */
export function documentsDestination(outside: boolean, documents: readonly OpenedDocument[], tabs: readonly DocumentsHeld[]): { forward: string[]; fresh: OpenedDocument[]; intoFront: OpenedDocument[] } {
  if (!outside) return { forward: [], fresh: [], intoFront: [...documents] };
  const forward: string[] = [];
  const fresh: OpenedDocument[] = [];
  for (const d of documents) {
    const tab = tabs.find((t) => holds(t, d));
    if (!tab) {
      if (!fresh.some((f) => same(f, d))) fresh.push(d);
    } else if (!forward.includes(tab.id)) forward.push(tab.id);
  }
  return { forward, fresh, intoFront: [] };
}

/** The PDFs among `documents`, and the texts, each as they came. */
export const pdfsAmong = (documents: readonly OpenedDocument[]): OpenedPdf[] => documents.flatMap((d) => (d.pdf ? [d.pdf] : []));
export const textsAmong = (documents: readonly OpenedDocument[]): OpenedText[] => documents.flatMap((d) => (d.text ? [d.text] : []));

/**
 * Documents opened from outside on a canvas of their own: a workspace tab made for them, named for the first, all on its page as it is
 * made, the first read in the column, which fills the workspace (Workspace/document `readFilled`). They are where its document starts:
 * nothing to undo, nothing unsaved, no ask as it is closed, until the chemist changes anything; Save suggests the first's name with `.meno`.
 */
export function openedDocuments(documents: readonly OpenedDocument[]): { kind: "workspace"; label: string; data: { pdfs: OpenedPdf[]; texts: OpenedText[]; filename: string; readFilled: "pdf" | "text" } } {
  const [first] = documents;
  const name = first.pdf ? first.pdf.name : first.text.name;
  return { kind: "workspace", label: name, data: { pdfs: pdfsAmong(documents), texts: textsAmong(documents), filename: name, readFilled: first.pdf ? "pdf" : "text" } };
}
