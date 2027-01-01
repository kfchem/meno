/** Words that decide whether a name without a space is an ester's with its space left out (names/spaces.ts). */

/** Prefixes that take the group right before them: "methylaminoacetate" has a methylamino group, and no space is left out after "methyl". */
export const TAKES_THE_GROUP = /^(?:di|bis)?(?:amino|imino|azani|amido|carbamoyl|carbonyl|hydrazin|ureido|thio|sulf(?:an|in|on)yl|mercapto|oxy|phosph(?:ino|oryl|anyl)|arsin|silyl|azo|idene)/;

/** Anions known by a name that could be an ester's: the detergents. */
export const ANION_IN_USE = /^(?:(?:n-|p-)?(?:octyl|nonyl|decyl|undecyl|dodecyl|tridecyl|tetradecyl)benzenesulfonate|(?:di)?(?:isopropyl|butyl|nonyl)naphthalenesulfonate)$/;

/** Acids whose atom has the group itself where one is said, and so have no space left out: "phenylphosphinate", "methylphosphonate" (P-67.1.1.1); and those of carbamic acid with sulfur, whose salts are what such a name is used for: "diethyldithiocarbamate". */
export const HAS_THE_GROUP = /^(?:phosph(?:on|in)|ars(?:on|in)|stib(?:on|in)|bor(?:on|in)|(?:di)?thiocarbam|carbamo(?:di)?thio)/;
