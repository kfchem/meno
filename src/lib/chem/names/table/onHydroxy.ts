/** What is said after a compound's own name of the groups on its hydroxy groups, by their places or by their number (P-65.6.3.3.1, P-63.2.2). */
export const ETHER = "ether";
/** One place of a list: "3", "3'", "17beta", "6a". */
export const PLACE = "\\d+[a-c]?'*(?:alpha|beta)?";
export const ONE = "mono";
/** The parents whose own numbers a kept name has too, where the name it is read as is on one of them: 3 and 6 of morphine are those of morphinan. */
export const NUMBERED_ALIKE = /morphinan|tropan|cinchonan|yohimban|ergolin|(?<!cyclo)lign/;
/** The numbers in use of a name that is read on a parent with others: the hydroxy group of podophyllotoxin is on its C-4, 7 of a lignan (LG-5). */
export const OWN_NUMBERS: Readonly<Record<string, Readonly<Record<string, string>>>> = { podophyllotoxin: { "4": "7" } };
/** More ways than these to choose the hydroxy groups are not gone through. */
export const MOST_CHOICES = 100;
/** Diols in use by words that have no numbers, by the name that has. */
export const BY_RULE: Readonly<Record<string, string>> = { "propylene glycol": "propane-1,2-diol" };
