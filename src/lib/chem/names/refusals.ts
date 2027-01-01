/** Why a name was not read: each sentence once. */
const quoted = (s: string) => `"${s}"`;
const ELEMENT: Record<string, string> = { C: "Carbon", N: "Nitrogen", O: "Oxygen", S: "Sulfur" };

export const notAWord = (before: string, rest: string) => (before ? `Not read after ${quoted(before)}: ${quoted(rest)} is no part of a name Meno knows.` : `${quoted(rest)} is no part of a name Meno knows.`);
export const endsEarly = (before: string) => `The name is not whole: something has to follow ${quoted(before)}.`;
export const openBracket = (from: string) => `A bracket opened at ${quoted(from)} is not closed.`;
export const strayBracket = (c: string) => `The bracket ${quoted(c)} closes nothing.`;
export const noPlace = (locant: string, on: string) => `Locant ${locant} is not on ${quoted(on)}.`;
export const noRoom = (el: string, locant: string) => `${ELEMENT[el] ?? el}${locant && locant !== el ? ` ${locant}` : ""} would have too many bonds.`;
export const nowhere = (what: string, on: string) => `There is no place for ${quoted(what)} on ${quoted(on)}.`;
export const ringTooSmall = (n: number) => `A ring has three atoms or more, not ${n}.`;
export const groupsForPlaces = (groups: number, places: number, on: string) => `${groups} ${groups === 1 ? "group is" : "groups are"} named for ${places} ${places === 1 ? "place" : "places"} on ${quoted(on)}.`;
export const notACentre = (label: string, locant: string) => `${label} is given ${locant ? `at ${locant}` : "without a place"}, where the structure has nothing it can say.`;
export const manyCentres = (label: string) => `${label} is given without a place, and it could stand at several.`;
export const cisUnclear = (word: string) => `${quoted(word)} does not say which two groups it is about here.`;
export const hydrogenUnfit = (on: string) => `The hydrogen given does not fit the double bonds of ${quoted(on)}.`;
export const manyPlaces = (on: string) => `${quoted(on)} is attached at more than one place, which Meno does not read yet.`;
export const overBudget = "The name can be read in more ways than Meno tries.";
export const nothing = "There is no name to read.";
