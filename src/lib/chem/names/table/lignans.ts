/**
 * The words of a lignan's parent (lignan nomenclature 2000, LG-1, LG-2 and LG-4): two units of a ring (1 to 6) with a chain of three carbons (7 to 9), the
 * second with primes. In a file of its own, since the places a name says are part of its parent here. Read, and never written.
 */
/** The parent's stem; joined otherwise than 8 to 8' (LG-1.2), and by an oxygen alone (LG-1.4). */
export const LIGNAN = "lign";
export const NEO = "neo";
export const OXYNEO = "oxyneo";
/** The places joined where the name says none (LG-1.1). */
export const JOINED_ALONE: readonly [string, string] = ["8", "8'"];
/** What joins two places more, right before the parent (LG-2.1, LG-2.6): a bond, or an oxygen. */
export const MORE_JOINED = { cyclo: "", epoxy: "O" } as const;
/** A carbon fewer (LG-2.3). */
export const ONE_LESS = "nor";
/** The ring of an acid and a hydroxy group (LG-4.2), the acid's place said first. */
export const LACTONE = "lactone";
export const LIGNAN_RULES = { parent: "LG-1.1", neo: "LG-1.2", oxyneo: "LG-1.4" } as const;
