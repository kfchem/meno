/**
 * How a property typed is found among those entries carry (docs/WORKFLOWS.md,
 * *Filter*): the name as it stands first; else whatever its capitals, or as a
 * chemist writes it ("MW" for `mw`, lib/propertyHeads), where one of theirs
 * alone is so; two that fit alike are asked for, never chosen between. One
 * rule for every step that reads a property by a name in its options.
 */
import type { Entry } from "../entry";
import { givenByDescriptors, propertyHead } from "../propertyHeads";
import type { Unit } from "../units";

/** The properties entries carry, by name in the order first met, each with the units its numbers are in ("none" for one without). */
export type Named = ReadonlyMap<string, ReadonlySet<Unit | "none">>;

export function namesIn(entries: readonly Pick<Entry, "properties">[], into = new Map<string, Set<Unit | "none">>()): Map<string, Set<Unit | "none">> {
  for (const e of entries) {
    for (const [name, p] of Object.entries(e.properties)) {
      let units = into.get(name);
      if (!units) into.set(name, (units = new Set()));
      if (typeof p.value === "number" && p.status === "computed") units.add(p.unit);
    }
  }
  return into;
}

/** How many of the names there are a refusal says; the rest are counted. */
const NAMES_SAID = 12;

/** That no entry has a property typed so; and of a number the Descriptors step works out, that it gives it. */
export const noneHasNamed = (typed: string): string => `No entry has "${typed}"${givenByDescriptors(typed) ? ": the Descriptors step gives it" : ""}`;

/** `noneHasNamed`, with the names there are. */
export function noneHasAmong(typed: string, there: Named): string {
  const names = [...there.keys()].map(propertyHead);
  const more = names.length - NAMES_SAID;
  return `${noneHasNamed(typed)}. They have ${names.slice(0, NAMES_SAID).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

/** The names a name typed may be of `there`, none of which is it as it stands: alike but for capitals, or the one it is the head of. */
export function fitting(typed: string, there: Iterable<string>): string[] {
  const low = typed.toLowerCase();
  return [...new Set(there)].filter((n) => n.toLowerCase() === low || propertyHead(n).toLowerCase() === low);
}

/** What is said where a name typed fits several alike. */
const whichOf = (typed: string, fits: readonly string[]): string => `"${typed}" may be ${fits.join(" or ")}: write it as one of them is`;

/** The property a name typed is, of those there are - `sometimes`: names that may be asked though none has one -; else why none is. */
export function nameOf(typed: string, there: Named, sometimes: readonly string[] = []): { name: string } | { why: string } {
  if (there.has(typed) || sometimes.includes(typed)) return { name: typed };
  const fits = fitting(typed, [...there.keys(), ...sometimes]);
  if (fits.length === 1) return { name: fits[0] };
  return { why: fits.length ? whichOf(typed, fits) : noneHasAmong(typed, there) };
}

/**
 * The property a name typed is, of those `each` entry's hold: for a step that
 * says itself of an entry that it has none. A name none of them holds stays as
 * it was typed; why not, only where it fits several. An entry that has it as
 * it stands settles it: the others are not read.
 */
export function nameRead(typed: string, each: Iterable<Readonly<Record<string, unknown>>>): { name: string } | { why: string } {
  const names = new Set<string>();
  for (const properties of each) {
    if (Object.prototype.hasOwnProperty.call(properties, typed)) return { name: typed };
    for (const n of Object.keys(properties)) names.add(n);
  }
  const fits = fitting(typed, names);
  return fits.length > 1 ? { why: whichOf(typed, fits) } : { name: fits[0] ?? typed };
}
