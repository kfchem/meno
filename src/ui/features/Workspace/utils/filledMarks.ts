/**
 * The mark of a group filled in at an R of a family's generic drawing
 * (./statedGroups): what the ring on it says, and how a row's reason to be
 * checked says the same (./rowCheck). Pure.
 */
const FILLED = "Filled in: ";

/** What the mark of a group filled in says: "Filled in: R = Me (p. 3)". */
export const filledSaid = (name: string, value: string, page: number): string => `${FILLED}${name} = ${value} (p. ${page})`;

/** The words of a mark that say what was filled in, as a row says why it is to check: "R = Me filled in (p. 3)" - none for any other mark. */
export const filledIn = (said: string): string | null => (said.startsWith(FILLED) ? said.slice(FILLED.length).replace(/ \(p\. \d+\)$/, " filled in$&") : null);
