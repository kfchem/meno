/**
 * A link in a Markdown text read in the column (docs/PDF.md, *Markdown*):
 * followed from its right-click menu alone, as a PDF's is (Workspace
 * components/pdfColumnReader `linkRow`) - no click follows it, with a key or
 * without one (the maintainer, 2026-12-15, for a PDF's links: a viewer that
 * jumps to a link at a click made by mistake is a nuisance; 2026-12-16, the
 * same for the column's other texts). Its row is *Open link* for a web page
 * or a mail, the address its tip, or *Go to "Results"* for a heading of the
 * text's, named; a link of any other kind gets none, as it is never
 * followed.
 */
import { platform } from "../../../lib/platform";
import { isWebAddress } from "../../../lib/pdf/reader";
import { BACK, NOTE } from "../../../lib/text/markdown";

/** How many letters of a heading's name its row shows: past them it is cut, the whole name its tip. */
export const HEADING_NAMED_MOST = 40;

/** The heading a link inside the text goes to, by the name it gives it (`#results`), its escapes read; none for a link that goes elsewhere. */
export function headingOf(href: string): string | null {
  if (!href.startsWith("#")) return null;
  const slug = href.slice(1);
  try {
    return decodeURIComponent(slug);
  } catch {
    // (as written)
    return slug;
  }
}

/**
 * What a link in a Markdown text does, as its right-click menu offers it: a
 * web page or a mail opened (*Open link*, its address the row's tip), or a
 * heading of the text's gone to (*Go to "Results"*, named as it reads -
 * `headingNamed`, none where the text has no heading so named) - none for
 * any other, which is never followed.
 */
export function markdownLinkRow(href: string, headingNamed: (slug: string) => string | null): { name: string; tip?: string } | null {
  if (href.startsWith(NOTE)) return { name: "Go to note" };
  if (href.startsWith(BACK)) return { name: "Back to the text" };
  const slug = headingOf(href);
  if (slug == null) return isWebAddress(href) ? { name: "Open link", tip: href.trim() } : null;
  const name = headingNamed(slug);
  if (name == null) return null;
  if (!name) return { name: "Go to heading" };
  const letters = [...name];
  if (letters.length <= HEADING_NAMED_MOST) return { name: `Go to “${name}”` };
  return { name: `Go to “${letters.slice(0, HEADING_NAMED_MOST - 1).join("").trimEnd()}…”`, tip: name };
}

/** What is said over a link, as the pointer rests on it: what its menu does - none over one that is never followed. */
export function markdownLinkHint(href: string, headingNamed: (slug: string) => string | null): string {
  const row = markdownLinkRow(href, headingNamed);
  if (!row) return "";
  if (headingOf(href) == null && !inNotes(href)) return `Right-click to open ${row.tip}`;
  return `Right-click to ${row.name.charAt(0).toLowerCase()}${row.name.slice(1)}`;
}

/** Whether a link goes to a footnote, or back from one (lib/text/markdown). */
const inNotes = (href: string) => href.startsWith(NOTE) || href.startsWith(BACK);

/** A link followed - from its menu row alone: a heading of the text's, or a footnote, gone to, the text moving there; the web's and mail's opened by the system; any other not. */
export function followMarkdownLink(href: string, reader: { goToHeading(slug: string): boolean }): void {
  const slug = headingOf(href);
  // (a footnote and the way back are places of the layout's, as headings are)
  if (inNotes(href)) reader.goToHeading(href);
  else if (slug != null) reader.goToHeading(slug);
  else if (isWebAddress(href)) void platform().open?.link(href.trim()).catch(() => {});
}
