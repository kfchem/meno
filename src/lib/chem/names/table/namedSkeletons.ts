/**
 * Skeletons with a name of their own among the natural products (P-101.2.7, Table 10.1, Appendix 3) whose names are not read as a parent's: only
 * whether a structure is built on one is asked (../onNamedSkeleton), since of two such names the rules say neither to be the preferred one (P-100).
 */
/** Each by its bonds; an atom that is no carbon has its element before its number. */
export const MORE_SKELETONS: Readonly<Record<string, string>> = {
  menthane: "1-2 2-3 3-4 4-5 5-6 1-6 1-7 4-8 8-9 8-10",
  flavan: "O1-2 2-3 3-4 4-4a 4a-5 5-6 6-7 7-8 8-8a 8a-O1 4a-8a 2-1' 1'-2' 2'-3' 3'-4' 4'-5' 5'-6' 1'-6'",
  isoflavan: "O1-2 2-3 3-4 4-4a 4a-5 5-6 6-7 7-8 8-8a 8a-O1 4a-8a 3-1' 1'-2' 2'-3' 3'-4' 4'-5' 5'-6' 1'-6'",
  neoflavan: "O1-2 2-3 3-4 4-4a 4a-5 5-6 6-7 7-8 8-8a 8a-O1 4a-8a 4-1' 1'-2' 2'-3' 3'-4' 4'-5' 5'-6' 1'-6'",
  // (two units of a ring and three carbons, by their middle carbons or by an oxygen from one of these: LG-1.1, LG-1.4)
  lignane: "1-2 2-3 3-4 4-5 5-6 1-6 1-7 7-8 8-9 8-8' 8'-9' 8'-7' 7'-1' 1'-2' 2'-3' 3'-4' 4'-5' 5'-6' 1'-6'",
  oxyneolignane: "1-2 2-3 3-4 4-5 5-6 1-6 1-7 7-8 8-9 8-O 4'-O 1'-7' 7'-8' 8'-9' 1'-2' 2'-3' 3'-4' 4'-5' 5'-6' 1'-6'",
};
/** Carbons at the end of a chain that "nor" takes out of a parent with two long ones (P-101.3.1), by their numbers: of the one chain or of the other. */
const ENDS = [["1", "2", "3", "4"], ["18", "19", "20"]];
export const ENDS_LEFT_OUT: Readonly<Record<string, readonly (readonly string[])[]>> = { prostane: ENDS, thromboxane: ENDS };
/** The chain of a carotene after its end group; "apo" cuts it beyond a place (P-101.3.4), here 9 and its methyl at the least. A chain with no ring at its end is known only past its middle. */
export const CHAIN_OF_CAROTENE = { withRing: "6-7 7-8 8-9 9-19", open: "6-7 7-8 8-9 9-19 9-10 10-11 11-12 12-13 13-20 13-14 14-15 15-15' 15'-14' 14'-13' 13'-20' 13'-12'" } as const;
/** A parent of this many atoms or fewer is one only where the rings are its own and no more. */
export const SMALL = 12;
