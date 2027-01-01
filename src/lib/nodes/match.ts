/**
 * Two inputs matched on a property (docs/WORKFLOWS-FOUNDATION.md, *Steps,
 * ports and exits*): each entry paired with the one entry of the other
 * input that has the same value under the name the chemist types - an ID a
 * *Tag* gave, which rides along with every entry made from it - never by an
 * implicit rule. An entry with none to pair with, or more than one, is
 * paired with none, saying why. One rule for every kind that matches
 * (*Re-bond*, *Compare bonding*).
 */
import type { Entry, Property } from "../entry";
import { propertyWords, unitLabel, unreadable } from "./base";

/** A property's value as one to match on: a number with its unit, anything else as it is written. */
const valueKey = (p: Property) => (typeof p.value === "number" ? `${p.value} ${unitLabel(p.unit)}` : JSON.stringify(p.value));

/** What a property's value is, in a line: "start-2". */
const valueSaid = (p: Property) => (typeof p.value === "string" ? p.value : typeof p.value === "number" ? `${p.value}${p.unit === "none" ? "" : ` ${unitLabel(p.unit)}`}` : JSON.stringify(p.value));

/** Each of `entries`' value of the property `name` as one to group on - its key, and as a chemist reads it - or why it has none to read. */
export function valuesOn(entries: readonly Entry[], name: string): ({ key: string; said: string } | { why: string })[] {
  return entries.map((e) => {
    const p = e.properties[name];
    const why = unreadable(p, name);
    return why ? { why } : { key: valueKey(p!), said: valueSaid(p!) };
  });
}

/** Each of `entries` paired with the one of `others` whose `name` is the same, by its place among them, or why none is: with those of them that have it, where several do (`found`). */
export function matchedOn(entries: readonly Entry[], others: readonly Entry[], name: string, otherName = "the other input"): ({ index: number } | { why: string; found?: number[] })[] {
  const byValue = new Map<string, number[]>();
  others.forEach((o, i) => {
    const p = o.properties[name];
    if (unreadable(p, name)) return;
    const k = valueKey(p!);
    byValue.set(k, [...(byValue.get(k) ?? []), i]);
  });
  return entries.map((e) => {
    const p = e.properties[name];
    const why = unreadable(p, name);
    if (why) return { why };
    const found = byValue.get(valueKey(p!)) ?? [];
    if (found.length === 1) return { index: found[0] };
    if (found.length) return { why: `${found.length} entries of ${otherName} have its ${name}, ${valueSaid(p!)}`, found };
    // (none of them has the property at all: said so, not that this value is missing among theirs)
    return { why: others.some((o) => o.properties[name]) ? `no entry of ${otherName} has its ${name}, ${valueSaid(p!)}` : `no entry of ${otherName} has ${propertyWords(name)}` };
  });
}

/**
 * Where no entry of an input has the property `name` at all - mistyped, or a data item of an SD file, of which only the energy, the charge
 * and the multiplicity of a record in 3D are read (docs/CTFILE.md) - which input it is, and what gives an entry one to match on, for the
 * line of the step: nothing can be matched, and each entry's own why, on the card of what was set aside, does not say that it is so of
 * all. Null where each input has one, or holds none.
 */
export function noneHasSaid(inputs: readonly { called: string; entries: readonly Entry[] }[], name: string): string | null {
  return noneHasWords(
    inputs.filter(({ entries }) => entries.length > 0 && !entries.some((e) => e.properties[name])).map((i) => i.called),
    name,
  );
}

/** `noneHasSaid` of the inputs `without` the property `name`, by what each is called: what a step's card says before it runs too. Null where there is none. */
export function noneHasWords(without: readonly string[], name: string): string | null {
  if (!without.length) return null;
  return `no entry of ${without.join(" or ")} has ${propertyWords(name)}. Put a Tag before ${without.length > 1 ? "each" : "it"} and match on its ID; of an SD file's data items only energy, charge and multiplicity are read`;
}
