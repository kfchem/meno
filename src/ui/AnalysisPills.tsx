import { AnimatePresence } from "motion/react";
import { CornerPill, InCorner, PillStop } from "./CornerStack";
import { usePdfAnalyses, type PdfAnalysis } from "./pdfAnalyses";

/** How many letters of a PDF's name are always shown, from its end: its ending, and what most tells two names apart. */
const END = 10;

/** A name cut in its middle where it has not room: its beginning as far as it goes, and its last letters. */
function CutName({ name }: { name: string }) {
  const letters = Array.from(name);
  const at = Math.max(0, letters.length - END);
  return (
    <span className="flex min-w-0" title={name}>
      <span className="min-w-0 truncate whitespace-pre">{letters.slice(0, at).join("")}</span>
      <span className="shrink-0 whitespace-pre">{letters.slice(at).join("")}</span>
    </span>
  );
}

/** A PDF being analyzed: its name, how much of it has been, in percent, and *Stop*. The percent keeps the room of two figures, so that the pill stays as wide as it came. */
export function AnalysisPill({ pdf }: { pdf: PdfAnalysis }) {
  return (
    <CornerPill said={pdf.name} className="max-w-full pl-3 pr-1.5 py-1">
      <span className="shrink-0">Analyzing</span>
      <CutName name={pdf.name} />
      <span className="grid shrink-0 text-right tabular-nums">
        <span aria-hidden className="invisible col-start-1 row-start-1">{"00\u00A0%"}</span>
        <span className="col-start-1 row-start-1">{`${pdf.percent}\u00A0%`}</span>
      </span>
      <PillStop onClick={pdf.stop} />
    </CornerPill>
  );
}

/** The PDFs being analyzed, a pill each, in the window's one stack whichever tab is in front (./CornerStack) - held back over a talk as all that is under way there. */
export default function AnalysisPills() {
  const all = usePdfAnalyses((s) => s.all);
  return (
    <InCorner>
      <AnimatePresence>
        {all.map((pdf) => (
          <AnalysisPill key={pdf.sha256} pdf={pdf} />
        ))}
      </AnimatePresence>
    </InCorner>
  );
}
