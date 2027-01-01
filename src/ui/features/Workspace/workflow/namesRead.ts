/**
 * The properties a step is told to read by name, as its entries hold them
 * (lib/nodes/names, the one rule a Filter reads by): "MW" is the `mw` that
 * Descriptors gave. A step reads, and names in what it gives, the property
 * the entries have; its line says which that is where it was typed
 * otherwise. Two that fit alike are asked for before anything is done.
 */
import type { Property } from "../../../../lib/entry";
import { nameRead } from "../../../../lib/nodes/names";
import { entryOfSet, type SetEntry } from "./entries";

type Sets = readonly (readonly SetEntry[])[];

/** The properties of each entry of `sets`, one entry after another, as a step reads them. */
function* heldBySets(sets: Sets): Generator<Record<string, Property>> {
  for (const entries of sets) for (const e of entries) yield entryOfSet(e, "0").properties;
}

/** The property typed `typed` as the entries of `sets` hold it - as typed where none does -, or why it cannot be told. */
export const nameAmong = (typed: string, ...sets: Sets): { name: string } | { why: string } => nameRead(typed.trim(), heldBySets(sets));

/** What a step's line adds of the names it read otherwise than they were typed: " \u00b7 MW read as mw"; nothing where none was. */
export function readAs(read: readonly Read[]): string {
  const other = [...new Set(read.flatMap(({ typed, name }) => (typed.trim() === name ? [] : [`${typed.trim()} read as ${name}`])))];
  return other.length ? ` \u00b7 ${other.join(", ")}` : "";
}

/** `out`, its line with `note` after it where it ran. */
export const withNote = <O extends { ok: boolean; said: string }>(out: O, note: string): O => (note && out.ok ? { ...out, said: `${out.said}${note}` } : out);

/** A name typed as it was read. */
type Read = { typed: string; name: string };

/** An option that names a property, and the entries it is read of. */
export type NameOf<K> = readonly [option: K, ...sets: Sets];

/** A step's options with the names typed at `at` as the entries each is read of hold them, and the names read; or why one cannot be told. One left empty is left so. */
export function namesHeld<K extends string, V extends Readonly<Partial<Record<K, unknown>>>>(values: V, at: readonly NameOf<K>[]): { values: V; read: Read[] } | { why: string } {
  const read: Read[] = [];
  const now: Record<string, string> = {};
  for (const [option, ...sets] of at) {
    const typed = String(values[option] ?? "").trim();
    if (!typed) continue;
    const of = nameAmong(typed, ...sets);
    if ("why" in of) return of;
    read.push({ typed, name: of.name });
    if (of.name !== typed) now[option] = of.name;
  }
  return { values: Object.keys(now).length ? { ...values, ...now } : values, read };
}

/** What a step gives (`run`) on its options with the names at `at` as its entries hold them (`namesHeld`), its line saying which were read; or why not. */
export function onNamesHeld<K extends string, V extends Readonly<Partial<Record<K, unknown>>>, O extends { ok: boolean; said: string }>(values: V, at: readonly NameOf<K>[], run: (values: V) => O): O | { ok: false; said: string } {
  const held = namesHeld(values, at);
  return "why" in held ? { ok: false, said: held.why } : withNote(run(held.values), readAs(held.read));
}
