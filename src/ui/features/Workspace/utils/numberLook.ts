/**
 * How a compound's number is set under its structure (docs/EDITOR-2D.md,
 * *Numbering a scheme's compounds*): bold, whether *Number compounds* writes
 * it or it is typed there with *Add text* - one look for both.
 */
import { marksOf, type WordsMark } from "../../../../lib/chem/captions";
import { numberParts } from "../../../../lib/chem/compoundMentions";

/**
 * A number with a letter or none, primed or not - 4, 12a, 7', S3 - a Roman
 * numeral, or a capital alone, as a scheme names what it does not isolate:
 * A, B'.
 */
const NUMBER = /^(?:S?\d{1,3}[a-z]?|(?=[IVX]{2})X{0,3}(?:IX|IV|V?I{0,3})[a-z]?|[A-Z])['\u2032]*$/;

/** Whether words typed under a structure say its number and nothing else: no name, no yield, no line more. */
export const saysNumber = (text: string): boolean => NUMBER.test(text.trim()) || typedAsNumber(text);

/**
 * Whether words written as a structure's own are its compound's number at
 * once (`Caption.number`): digits, with a letter or two or none, primed or
 * not. A name (A, S3, IV) looks as a number does, and is words.
 */
export const typedAsNumber = (text: string): boolean => /^\d{1,3}(?!\d)/.test(text.trim()) && numberParts(text) != null;

/** The marks of a compound's number: bold, all of it. */
export const numberMarks = (text: string): WordsMark[] => marksOf(Array.from(text, () => ({ bold: true as const })));
