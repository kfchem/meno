/**
 * A PDF being read, said in the window's corner as Meno's other notices are
 * (ui/notices; docs/PDF.md, *A PDF being read*): while its pages are gone
 * through for its compounds' numbers (./compoundIndex `indexPdf`) - from the
 * column or the page, for a number's card or a set - one card, "Reading
 * paper.pdf", "Page 12 of 40", said again in its place as each page is read
 * and never let go between pages; once they have been, how it ended - every
 * page read, or how many could not be - for the notices' while, and gone.
 * Never anything over the PDF itself.
 */
import { useNotices } from "../../../notices";
import { usePresentingWindow } from "../../../presenting";
import { onIndexRead, type IndexRead } from "./compoundIndex";

/** Each PDF's name, by its SHA-256, as those that read it give it. */
const names = new Map<string, string>();
/** The PDFs said to be read now. */
const said = new Set<string>();
/** Those of them whose card a hand let go: not said again till their reading ends. */
const quiet = new Set<string>();

/** A PDF's name, for its notice: given by what has its pages read. */
export function pdfNamed(sha256: string, name: string): void {
  names.set(sha256, name);
}

/** The notice's id for a PDF. */
export const readingNoticeId = (sha256: string): string => `pdf-reading:${sha256}`;

/** How far PDF `sha256`'s pages have been gone through (`now`), said in the corner. */
export function pdfReadingSaid(sha256: string, now: IndexRead): void {
  const id = readingNoticeId(sha256);
  const name = names.get(sha256) ?? "this PDF";
  const notices = useNotices.getState();
  if (now.going) {
    // (begun with every page read already: nothing to say)
    if (!said.has(sha256) && now.read >= now.of) return;
    // (let go by a hand while it reads - not while a talk holds it back: said no more till it ends)
    if (said.has(sha256) && !notices.notices.some((n) => n.id === id) && !usePresentingWindow.getState().on) quiet.add(sha256);
    said.add(sha256);
    if (quiet.has(sha256)) return;
    notices.show({ id, title: `Reading ${name}`, text: `Page ${Math.min(now.read + 1, now.of)} of ${now.of}`, stays: true });
    return;
  }
  if (!said.delete(sha256)) return;
  if (quiet.delete(sha256)) return;
  const left = now.of - now.read;
  // (a PDF of one page: how it ended is said of that page alone, not as a count)
  const one = now.of === 1;
  const text = left ? (one ? "Its page could not be read." : `${now.read} of ${now.of} pages read; ${left === 1 ? "1 page" : `${left} pages`} could not be read.`) : one ? "1 page read." : `All ${now.of} pages read.`;
  notices.show({ id, title: `Finished reading ${name}`, text });
}

onIndexRead(pdfReadingSaid);
