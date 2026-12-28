import { cutParts, labelFont, type Cut } from "../../../../lib/chem/labelFonts";
import { runFont, type LabelSet, type PlacedRun, type TextItem } from "../../../../lib/chem/layout2d";
import { cutName } from "../../../fonts/typefaces";

/**
 * How bold and italic runs are drawn on the canvas: in the typeface's own
 * bold and italic, whose files are read as the first letter is set so
 * (ui/fonts/typefaces `useCutUrls`). A letter those have not - a Japanese
 * one in a Latin typeface - and every letter where the typeface has none of
 * its own, is the upright one, thickened or leaned.
 */

/** Letters of a run drawn alike: where they start, the file they are drawn from - unset, the labels' own - and whether they are leaned or thickened to stand in for a cut's. */
export type DrawnLetters = { text: string; x: number; font?: string; italic: boolean; bold: boolean };

/** The cuts that `items`, set in `family`, are set in, each once: some of their letters bold, or italic. */
export function cutsIn(items: readonly TextItem[], family: string): { family: string; as: Cut }[] {
  const out = new Map<string, { family: string; as: Cut }>();
  for (const t of items)
    for (const r of t.runs ?? []) {
      if (r.mark || !(r.bold || r.italic)) continue;
      const of = { family: r.family ?? family, as: { bold: !!r.bold, italic: !!r.italic } };
      out.set(cutName(of.family, of.as), of);
    }
  return [...out.values()];
}

/** Whether every cut `t`, set in `family`, needs is known among `urls` (`useCutUrls`): with one still being read, it is left as it was until it is. */
export const cutsKnown = (t: TextItem, family: string, urls: Readonly<Record<string, string | null>>) =>
  !t.runs?.some((r) => !r.mark && (r.bold || r.italic) && urls[cutName(r.family ?? family, r)] === undefined);

/** A placed run as it is drawn, part by part: `upright`, the file of its typeface's upright letters, where it is not the labels'. */
export function drawnLetters(run: PlacedRun, set: LabelSet, urls: Readonly<Record<string, string | null>>, upright?: string): DrawnLetters[] {
  const family = run.family ?? set.fontFamily ?? "Arial";
  const [bold, italic] = [!!run.bold, !!run.italic];
  const file = upright ? { font: upright } : {};
  const own = bold || italic ? urls[cutName(family, run)] : null;
  if (!own) return [{ text: labelFont(family).shown(run.text), x: run.x, ...file, italic, bold }];
  return cutParts(runFont(run, set), run.text).map((p) =>
    p.own ? { text: p.text, x: run.x + p.at * run.size, font: own, italic: false, bold: false } : { text: p.text, x: run.x + p.at * run.size, ...file, italic, bold },
  );
}
