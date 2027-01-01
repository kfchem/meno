import { cutCode, cutParts, isHeavy, labelFont } from "../../../../lib/chem/labelFonts";
import { runFont, type LabelSet, type PlacedRun, type TextItem } from "../../../../lib/chem/layout2d";
import { cutName } from "../../../fonts/typefaces";
import { cutsIn } from "../../../fonts/typefaceFiles";

export { cutsIn } from "../../../fonts/typefaceFiles";

/**
 * How bold and italic runs are drawn on the canvas: in the typeface's own
 * bold and italic, whose files are read as the first letter is set so
 * (ui/fonts/typefaces `useCutUrls`). A letter those have not - a Japanese
 * one in a Latin typeface - and every letter where the typeface has none of
 * its own, is the upright one, thickened or leaned.
 */

/** Letters of a run drawn alike: where they start, the file they are drawn from - unset, the labels' own - and whether they are leaned or thickened to stand in for a cut's. */
export type DrawnLetters = { text: string; x: number; font?: string; italic: boolean; bold: boolean };

/** Whether every cut `t`, set in `family`, needs is known among `urls` (`useCutUrls`): with one still being read, it is left as it was until it is. */
export const cutsKnown = (t: TextItem, family: string, urls: Readonly<Record<string, string | null>>, labelWeight?: number) =>
  cutsIn([t], family, labelWeight).every(({ family: of, as }) => urls[cutName(of, as)] !== undefined);

/** The letters drawn of `t`, as one string: not a charge's sign or a radical's dots, which are drawn with the bonds, and of one drawn in part that part alone. */
export const lettersOf = (t: TextItem): string => t.runs?.filter((r, i) => !r.mark && (!t.only || t.only.includes(i))).map((r) => r.text).join("") ?? t.text;

/** A placed run as it is drawn, part by part: `upright`, the file of its typeface's upright letters, where it is not the labels'. */
export function drawnLetters(run: PlacedRun, set: LabelSet, urls: Readonly<Record<string, string | null>>, upright?: string): DrawnLetters[] {
  const family = run.family ?? set.fontFamily ?? "Arial";
  const [bold, italic] = [isHeavy(run), !!run.italic];
  const file = upright ? { font: upright } : {};
  const own = cutCode(family, run) ? urls[cutName(family, run)] : null;
  if (!own) return [{ text: labelFont(family).shown(run.text), x: run.x, ...file, italic, bold }];
  return cutParts(runFont(run, set), run.text).map((p) =>
    p.own ? { text: p.text, x: run.x + p.at * run.size, font: own, italic: false, bold: false } : { text: p.text, x: run.x + p.at * run.size, ...file, italic, bold },
  );
}
