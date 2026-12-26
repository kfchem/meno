/**
 * The mark of a group filled in at an R of a family's generic drawing
 * (./statedGroups): what the ring on it says, and how a row's reason to be
 * checked says the same (./rowCheck). Pure.
 */
const FILLED = "Filled in: ";

/** What the mark of a group filled in says: "Filled in: R = Me (p. 3)". */
export const filledSaid = (name: string, value: string, page: number): string => `${FILLED}${name} = ${value} (p. ${page})`;

/** The words of a mark that say what was filled in, as a row says why it is to check: "R = Me filled in (p. 3)" - none for any other mark. */
export const filledIn = (said: string): string | null => (said.startsWith(FILLED) ? said.slice(FILLED.length).replace(/ \((?:.+, )?p\. \d+\)$/, " filled in$&") : null);

/** The mark of a group filled in with the PDF its page is of named too, among several PDFs' compounds: "Filled in: R = Me (paper.pdf, p. 3)" - any other mark, or one that names it, as it was. */
export const filledFrom = (said: string, pdf: string): string => (said.startsWith(FILLED) ? said.replace(/ \((p\. \d+)\)$/, (_m, page: string) => ` (${pdf}, ${page})`) : said);

/** Whether a mark says a group was filled in. */
export const isFilled = (said: string): boolean => said.startsWith(FILLED);

/** Whether two marks say the same group filled in from the same page, the PDF named in the one or not. */
export const sameFilled = (a: string, b: string): boolean => isFilled(a) && a.replace(/ \((?:.+, )?(p\. \d+)\)$/, " ($1)") === b.replace(/ \((?:.+, )?(p\. \d+)\)$/, " ($1)");
