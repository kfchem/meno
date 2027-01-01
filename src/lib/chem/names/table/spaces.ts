/** Words that decide whether a name without a space is an ester's with its space left out (names/spaces.ts). */

/** Prefixes that take the group right before them: "methylaminoacetate" has a methylamino group, and no space is left out after "methyl". */
export const TAKES_THE_GROUP = /^(?:di|bis)?(?:amino|imino|azani|amido|carbamoyl|carbonyl|hydrazin|ureido|thio|sulf(?:an|in|on)yl|mercapto|oxy|phosph(?:ino|oryl|anyl)|arsin|silyl|azo|idene)/;

/** Anions known by a name that could be an ester's: the detergents. */
export const ANION_IN_USE = /^(?:(?:n-|p-)?(?:octyl|nonyl|decyl|undecyl|dodecyl|tridecyl|tetradecyl)benzenesulfonate|(?:di)?(?:isopropyl|butyl|nonyl)naphthalenesulfonate)$/;
