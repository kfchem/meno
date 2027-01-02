/**
 * The PDFs being analyzed now, as the window says them at its bottom right
 * (./AnalysisPills; docs/PDF.md, *A PDF being analyzed*): each by its
 * SHA-256, its name, how much of it has been analyzed, in percent, and what
 * stops it. Kept by what goes through their pages
 * (features/Workspace/utils/pdfAnalysis). The window's: a PDF is analyzed
 * once for whoever holds it, whichever tab is in front.
 */
import { create } from "zustand";

export type PdfAnalysis = { sha256: string; name: string; percent: number; stop: () => void };

/** In the order they were begun. */
export const usePdfAnalyses = create<{ all: readonly PdfAnalysis[] }>(() => ({ all: [] }));

/** A PDF's analysis said, in its place: what is said of it never goes back. */
export const analysisSaid = (a: PdfAnalysis): void =>
  usePdfAnalyses.setState(({ all }) => {
    const was = all.find((x) => x.sha256 === a.sha256);
    if (!was) return { all: [...all, a] };
    return { all: all.map((x) => (x === was ? { ...a, percent: Math.max(a.percent, was.percent) } : x)) };
  });

/** A PDF's analysis said no longer: done, or stopped. */
export const analysisOver = (sha256: string): void => usePdfAnalyses.setState((s) => (s.all.some((x) => x.sha256 === sha256) ? { all: s.all.filter((x) => x.sha256 !== sha256) } : s));
