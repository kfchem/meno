/**
 * A PDF being analyzed, said at the window's bottom right with the rest of
 * what is under way (ui/AnalysisPills; docs/PDF.md, *A PDF being
 * analyzed*): while its pages are gone through for its compounds' numbers
 * (./compoundIndex `indexPdf`) - from the column or the page, for a
 * number's card or a set - its name, how much of it has been analyzed, and
 * *Stop*. Once it is done, or stopped, or the PDF is open nowhere any more
 * (./pdfsOpen), that goes, and nothing more is said;
 * only pages that could not be analyzed are, in one of Meno's notices
 * (ui/notices). Never anything over the PDF itself.
 */
import { useNotices } from "../../../notices";
import { analysisOver, analysisSaid } from "../../../pdfAnalyses";
import { analyzedPercent, onIndexRead, stopIndex, type IndexRead } from "./compoundIndex";

/** Each PDF's name, by its SHA-256, as those that have it analyzed give it. */
const names = new Map<string, string>();
/** The PDFs said to be analyzed since their pages were begun: what came of them is told. */
const said = new Set<string>();

/** A PDF's name, for what is said of it: given by what has it analyzed. */
export function pdfNamed(sha256: string, name: string): void {
  names.set(sha256, name);
}

/** The id of a PDF's notice, of pages that could not be analyzed. */
export const analysisNoticeId = (sha256: string): string => `pdf-analysis:${sha256}`;

/** How far PDF `sha256`'s pages have been gone through (`now`), said. */
export function pdfAnalysisSaid(sha256: string, now: IndexRead): void {
  const name = names.get(sha256) ?? "this PDF";
  if (now.going) {
    // (begun with every page gone through already: nothing to say)
    if (!said.has(sha256) && now.past >= now.of) return;
    if (!said.has(sha256)) useNotices.getState().dismiss(analysisNoticeId(sha256));
    said.add(sha256);
    analysisSaid({ sha256, name, percent: analyzedPercent(now), stop: () => stopIndex(sha256) });
    return;
  }
  analysisOver(sha256);
  if (!said.delete(sha256) || now.stopped) return;
  const left = now.of - now.read;
  if (!left) return;
  // (a PDF of one page: said of that page alone, not as a count)
  const text = now.of === 1 ? "Its page could not be analyzed." : `${left} of ${now.of} pages could not be analyzed.`;
  useNotices.getState().show({ id: analysisNoticeId(sha256), title: `Analysis of ${name}`, text });
}

onIndexRead(pdfAnalysisSaid);
