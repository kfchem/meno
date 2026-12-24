/**
 * What an SD file says of a PDF's compound beside its drawing
 * (docs/FILE-IO.md, *Save and Export*; docs/PDF.md, *A PDF's compounds as a
 * set*): its numbers as the PDF prints them, the pages that draw it, the
 * PDF's name, and why it is still to check, where it is - each a data item
 * of its record - and its numbers again as the record's title. Pure.
 */
import type { CompoundSource } from "../store/types";
import { regionOf, rowNumbers, rowPages } from "./compoundSet";

/** The names of these items: a property of such a compound's own under one of them is written under another (../fileActions `propertyLabel`). */
export const COMPOUND_ITEMS: ReadonlySet<string> = new Set(["Number", "Pages", "PDF", "To check"]);

/** What a PDF is called in the file whose compounds came from it, where the PDF itself is no longer on the page: only among others that are. */
const GONE = "a PDF no longer on the page";

/**
 * A compound's data items, each its name and its text: `Number` ("1, 1'"),
 * none where it has none; `Pages` ("3, 7"), a line for each PDF that draws
 * it; `PDF`, those PDFs' names (`names`, by SHA-256) in the same order -
 * none where none of them is known; and `To check`, `why`.
 */
export function compoundItems(sources: readonly CompoundSource[], names: Readonly<Record<string, string>> = {}, why: string | null = null): [string, string][] {
  const numbers = rowNumbers(sources);
  const pdfs = [...new Set(sources.flatMap((s) => regionOf(s.at)?.pdf ?? []))];
  const known = pdfs.some((p) => names[p]);
  return [
    ...(numbers.length ? [["Number", numbers.join(", ")] as [string, string]] : []),
    ...(pdfs.length ? [["Pages", pdfs.map((p) => rowPages(sources.filter((s) => regionOf(s.at)?.pdf === p)).join(", ")).join("\n")] as [string, string]] : []),
    ...(known ? [["PDF", pdfs.map((p) => names[p] ?? GONE).join("\n")] as [string, string]] : []),
    ...(why ? [["To check", why] as [string, string]] : []),
  ];
}

/** A compound's record's title: its numbers - or, of one the PDF draws with none, that, and where: never a number it was not given. */
export function compoundTitle(sources: readonly CompoundSource[]): string {
  const numbers = rowNumbers(sources);
  if (numbers.length) return numbers.join(", ");
  const pages = rowPages(sources);
  return pages.length ? `no number, p. ${pages[0]}` : "no number";
}
