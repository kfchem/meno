/** Words of an index, where a name is turned round so that its parent comes first: "benzoic acid, 4-methyl-, ethyl ester" (names/inverted.ts). */

/** What may be said to be made of the compound, after a comma: an acid's ester or salt, and words that follow any compound's name. */
export const ESTER = "ester";
export const SALT = "salt";
export const MADE_OF = /^(?:(?:mono|di|tri|hemi|sesqui|tetra|penta|hexa)?(?:hydrochloride|hydrobromide|hydr[io]{1,2}dide|hydrofluoride|hydrate)|(?:(?:mono|di|bis)?(?:oxime|semicarbazone|thiosemicarbazone)|.*hydrazone))$/i;

/** Said of an alcohol, an amine or a cation by the other part's own word: "1-acetate", "perchlorate (1:1)". */
export const BY_ANION = /(?:[ai]te|ide)$/i;

/** An acid's word and its ester's or ion's (P-65.6.1, P-67.1.3.2), the first that fits. */
export const ACID_TO_ION: readonly (readonly [RegExp, string])[] = [
  [/sulfuric acid$/i, "sulfate"],
  [/sulfurous acid$/i, "sulfite"],
  [/phosphoric acid$/i, "phosphate"],
  [/phosphorous acid$/i, "phosphite"],
  [/ic acid$/i, "ate"],
  [/i?ous acid$/i, "ite"],
];

/** What a salt of some of an acid's hydrogen says it has left (P-65.6.2.3). */
export const LEFT: readonly string[] = ["hydrogen ", "dihydrogen "];

/** A sign, a hand or letters of the configuration as the whole of a part: "(S)-", "(2E,6Z)-", "cis-", "L-", "rel-(+)-", "(3.beta.)-". */
export const HANDS_ALONE = /^(?:(?:\((?:[+-]|\u00b1|\+-|\+\/-|(?:\d*[a-z]?'*\.?(?:[RSEZ]\*?|alpha|beta|[\u03b1\u03b2])\.?,?)+)\)|cis|trans|rac|rel|DL|[DL])(?:-|,(?=cis|trans)))+$/i;

/** A Greek letter written out where there was none to print: ".alpha.-methyl-". */
export const GREEK_BETWEEN_DOTS = /\.(alpha|beta|gamma|delta|epsilon|omega)\./gi;

/** The marks of an index's editions: "9CI", "(6CI,8CI)". */
export const EDITIONS = /,? ?\(?(?:\d+CI)(?:, ?\d+CI)*\)?$/;

/** A number of times before a whole parent, which stands in brackets then: "3,3'-iminobis-" (P-15.3.1). */
export const TIMES_THE_PARENT = /(?:bis|tris|tetrakis)$/i;
