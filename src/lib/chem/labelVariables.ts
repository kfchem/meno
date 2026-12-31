/**
 * A label that holds a symbol for a kind of group - R, R', Ar, X, PG, Nu - and that Meno reads as nothing for it: R2N and NR2, RO and OR, RO2C
 * and CO2R. Such a label states no structure, and its letters are kept as they were typed; but which of its atoms has the bond it does say, as
 * Me2N and NMe2 do, and that atom stands at the bond whichever side the bond is on (IUPAC GR-2.1.6: a label is read outward from its bond). So
 * each symbol is taken for a group of one bond, a methyl or the like, and the label is drawn as that one is: as written where it reads from
 * its bond, turned round (./labelTurned) where it reads only so. RCO and RCO2 are drawn as they were typed, as MeCO and MeCO2 are: which end
 * of an acyl or a carboxylate they are written from is not known. Nothing is read from such a label by this (./abbreviations `readsAsNothing`).
 */
import { abbreviationOf, GENERIC_SYMBOLS, readsAsNothing } from "./abbreviations";
import { readsFromFirst } from "./labelOnBonds";
import { turnedOnBond } from "./labelTurned";

/**
 * A label's symbols taken for groups: `typed`, the label so as it was typed; `outward`, the same from its bond on; `back`, the symbols put
 * again where their groups stand in a text.
 */
export type SymbolsAsGroups = { typed: string; outward: string; back: (text: string) => string };

/** A symbol for a kind of group where its word ends, its primes with it: R but no Ru, R' and R'' as names of their own. */
const SYMBOLS = ["Alkyl", "Aryl", "HetAr", "Alk", "Ar", "R", "X", ...GENERIC_SYMBOLS.keys()].sort((a, b) => b.length - a.length);
const SYMBOL = new RegExp(`(?:${SYMBOLS.join("|")})(?![a-z])['\u2019\u2032\u2033]*`, "g");

/** Groups of one bond a symbol is taken for, each symbol of a label for another. */
const GROUPS_FOR = ["Me", "Et", "Ph", "Bn", "Ac"];

/** Whether `text` is read as a group from its first atom on bonds of `orders` in all: no reagent, no complex, nothing read as words. */
function readsFrom(text: string, orders: number, charge: number): boolean {
  const known = abbreviationOf(text);
  return (!!known && (!known.kind || known.kind === "ligand") && !readsAsNothing(text)) || readsFromFirst(text, orders, charge);
}

const SEEN = new Map<string, SymbolsAsGroups | null>();
const MOST_SEEN = 500;

/**
 * `label` on bonds of `orders` in all, its atom's `charge` beside it, with each symbol for a kind of group taken for a group; null where it
 * holds none, where Meno reads it as it is, or where the label so taken reads from neither of its ends.
 */
export function symbolsAsGroups(label: string, orders: number, charge = 0): SymbolsAsGroups | null {
  if (!orders) return null;
  const key = `${orders} ${charge} ${label}`;
  const had = SEEN.get(key);
  if (had !== undefined) return had;
  const found = takenFor(label, orders, charge);
  // (a label each time another, in a page read of thousands: what is kept has an end)
  if (SEEN.size >= MOST_SEEN) SEEN.clear();
  SEEN.set(key, found);
  return found;
}

function takenFor(label: string, orders: number, charge: number): SymbolsAsGroups | null {
  const symbols = [...new Set(label.match(SYMBOL) ?? [])];
  const groups = GROUPS_FOR.filter((g) => !label.includes(g));
  if (!symbols.length || symbols.length > groups.length || symbols.includes(label) || !readsAsNothing(label)) return null;
  const typed = label.replace(SYMBOL, (s) => groups[symbols.indexOf(s)]);
  const outward = readsFrom(typed, orders, charge) ? typed : turnedOnBond(typed).find((text) => readsFrom(text, orders, charge));
  if (!outward) return null;
  const given = new RegExp(groups.slice(0, symbols.length).join("|"), "g");
  return { typed, outward, back: (text) => text.replace(given, (g) => symbols[groups.indexOf(g)]) };
}
