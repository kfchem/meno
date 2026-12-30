import { circledRuns, labelRuns } from "../../lib/chem/abbreviations";
import { MARK_MIDDLE, MARK_RADIUS, MARK_WIDTH, SUB_DROP, SUB_SCALE, SUP_RISE, type TextRun } from "../../lib/chem/layout2d";

/**
 * A label or a formula set in a line of text as the drawing sets it: its
 * counts below the line (the 6 and 15 of C6H15OSi) and a charge above it,
 * at the drawing's size, drop and rise for them - not a font's own
 * subscript digits, which some fonts lack - a descriptor's R and S and a t-
 * in italics. A molecular formula (`counts`) is read as one, each of its
 * numbers a count: C6H5, not the label Ph's other name - but its charge at
 * its end, "+2" as it is written there, which stands above the line as 2+. A label as it is
 * put on the page in a style that circles charges (`circled`) has its charge
 * of one in a circle there too: BF4-, NMe3+.
 */
export function FormulaText({ text, counts = false, circled = false }: { text: string; counts?: boolean; circled?: boolean }) {
  const runs: TextRun[] = counts ? countedRuns(text) : circled ? circledRuns(text) : labelRuns(text);
  return (
    <>
      {runs.map((r, i) =>
        r.mark ? (
          <ChargeMark key={i} sign={r.text} />
        ) : r.sub || r.sup ? (
          <span key={i} style={{ fontSize: `${SUB_SCALE}em`, position: "relative", top: `${r.sub ? SUB_DROP / SUB_SCALE : -SUP_RISE / SUB_SCALE}em`, lineHeight: 0 }}>
            {r.text}
          </span>
        ) : r.italic ? (
          <i key={i}>{r.text}</i>
        ) : (
          <span key={i}>{r.text}</span>
        ),
      )}
    </>
  );
}

/** Structures named in a sentence by their formulas, with how many of each (Workspace/chem/formulasWritten `structuresNamed`: "2 HCl, C4H8O2 and O4S 2-"): each formula set as one, a number before it left as it is. */
export function NamedText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(, | and )/).map((piece, i) => {
        const [, many = "", formula, charge = "", sign = ""] = (i % 2 ? null : /^(\d+ )?(\S+?)(?: (\d+))?([+-])?$/.exec(piece)) ?? [];
        return formula ? (
          <span key={i}>
            {many}
            <FormulaText text={`${formula}${sign}${charge}`} counts />
          </span>
        ) : (
          <span key={i}>{piece}</span>
        );
      })}
    </>
  );
}

/** A molecular formula's runs: its counts low, its charge high. */
function countedRuns(text: string): TextRun[] {
  const [, formula, sign, many] = /^(.*?)(?:([+-])(\d*))?$/s.exec(text)!;
  return [...formula.split(/(\d+)/).filter(Boolean).map((t): TextRun => (/^\d/.test(t) ? { text: t, sub: true } : { text: t })), ...(sign ? [{ text: `${many}${sign === "-" ? "\u2212" : sign}`, sup: true } as TextRun] : [])];
}

/** How thick a sign's lines and its circle's are, in the raised letters' ems: the drawing's, a little lighter than a bond's line (lib/chem/layout2d `labelMarks`). */
const THICK = 0.064;

/** A charge of one in a line of text as the drawing draws it: its sign in a circle, of the size and at the height it has there - the sign itself for who hears it or copies it. */
export function ChargeMark({ sign }: { sign: string }) {
  const arm = MARK_RADIUS * 0.58;
  return (
    <span style={{ fontSize: `${SUB_SCALE}em`, position: "relative", top: `${-SUP_RISE / SUB_SCALE}em`, lineHeight: 0 }}>
      <svg
        aria-hidden
        viewBox={`${-MARK_WIDTH / 2} ${-MARK_WIDTH / 2} ${MARK_WIDTH} ${MARK_WIDTH}`}
        width={`${MARK_WIDTH}em`}
        height={`${MARK_WIDTH}em`}
        fill="none"
        stroke="currentColor"
        strokeWidth={THICK}
        style={{ display: "inline-block", verticalAlign: `${MARK_MIDDLE - MARK_WIDTH / 2}em` }}
      >
        <circle r={MARK_RADIUS} />
        <path d={`M${-arm} 0H${arm}${sign === "+" ? `M0 ${-arm}V${arm}` : ""}`} />
      </svg>
      <span className="sr-only">{sign}</span>
    </span>
  );
}
