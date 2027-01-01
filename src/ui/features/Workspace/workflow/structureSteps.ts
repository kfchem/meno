/**
 * Meno's steps on structures, as a workflow's steps run them
 * (docs/STRUCTURE-STEPS.md): *Tag*, *Species*, *Combine*, *Measure* and
 * *Restraints*, and those of two inputs, *Merge*, *Re-bond*, *Compare
 * bonding*, *Torsion restraints* and *Atom map* - each
 * a set's entries read as Meno's entry record (`entryOfSet`), the step's own
 * function done on them (lib/nodes, lib/steps), and each entry given back as
 * a step's entry (`setEntryOfEntry`) - all it held kept where it is that
 * entry still, what was worked out at another structure or state never
 * carried. Each says what it did; nothing it does not pass on goes unsaid.
 */
import type { Entry } from "../../../../lib/entry";
import { tag } from "../../../../lib/nodes/tag";
import { merge } from "../../../../lib/nodes/merge";
import { matchedOn, noneHasSaid, valuesOn } from "../../../../lib/nodes/match";
import { rebonded } from "../../../../lib/steps/rebond";
import { constitutionOf } from "../../../../lib/nodes/constitution";
import { BONDS_CHANGED } from "../../../../lib/chem/bondsChanged";
import { metal } from "../../../../lib/chem/perception/elements";
import { identityAsked, identityKnown } from "../chem/identityOff";
import { atomsFromOne, comparedBonding, matchingReference, type CompareOptions } from "../../../../lib/steps/compareBonding";
import { combined } from "../../../../lib/steps/combine";
import { measured, measurementName, measurementsTyped } from "../../../../lib/steps/measure";
import { speciesNeeds, speciesTyped, withSpecies } from "../../../../lib/steps/species";
import { NONE_FOUND, restraintRows, restraintsTable, torsionRowsFromReference, torsionRowsTyped, torsionsUnlike, torsionUnlikeText, type NothingRow, type RestraintRow } from "../../../../lib/steps/restraints";
import type { OptionValues } from "../../../../lib/options";
import { kindInfo, ONE_EXIT } from "./kinds";
import { atomMapNeeds, compareTorsionsNeeds, FLOOR_REFUSED, REACH_REFUSED, restraintsTyped, torsionsRead } from "./kindSaid";
import { boundValue, type Bound } from "../../../../lib/boundOptions";
import { bondChangesTable, CHANGE, CHANGE_WORDS, MAPPED_ENTRY, renumberedEntry } from "../../../../lib/steps/reaction";
import { MODE_NAMES, modeOnAtomsEntry } from "../../../../lib/steps/modeOnAtoms";
import { inOneOrder, type Placed } from "../../../../lib/chem/atomOrder";
import { mapOnto, type BondChangeRow } from "../../../../lib/chem/reactionMap";
import type { Molecule } from "../../../../lib/chem/molecule";
import { atomsOfRows, type Table } from "../../../../lib/table";
import { displacedEntry } from "../../../../lib/steps/vibrations";
import { NEW_GEOMETRY } from "./copies";
import { CALC_CARRIED, compoundLetter, entryOfSet, entryState, FINISHED, numberingOf, setEntryOfEntry, toldTogether, type SetEntry } from "./entries";
import { countMatched, entryPlaced, entryRenumbered, matchedSaid, noneMatched, numberedAnew, orderedLike } from "./renumbered";
import { asks, MAPS, nothingAsked, SEVERAL } from "./asked";
import { mapsAsked, matchesAsked, oneMatchAsked, waitSaid, type Asking, type LeftAsked, type MapsNow, type MatchedNow } from "./matchAsked";
import { ATOM_MAP_PAIR, MAP_CHOSEN, MATCH_CHOSEN, matchChosen, matchesOf } from "./pairs";
import type { Holds3D } from "./kinds";
import type { Outcome3D } from "./meno";
import { nameAmong, namesHeld, onNamesHeld, readAs, withNote } from "./namesRead";
import { SET_ASIDE } from "./setAside";

export { MAP_CHOSEN, MATCH_CHOSEN };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listed = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
/** What a step's entry held that it no longer does, in words, in this order: what was worked out at its old structure or state (`setEntryOfEntry`). */
const DROPPABLE: readonly [keyof SetEntry, string][] = [
  ["energy", "energy"],
  ["calc", "calculation"],
  ["imaginary", "imaginary frequencies"],
  ["degeneracy", "degeneracy"],
  ["mirror", "mirror image"],
  ["stereo", "stereo"],
];
/** Whether an entry carries anything of a calculation as its own properties (entries `CALC_CARRIED`): a conformer's free energy, its vibrations. */
const carries = (e: SetEntry) => CALC_CARRIED.some((k) => e.properties?.[k]);
const droppedFrom = (was: SetEntry, now: SetEntry) => [
  ...DROPPABLE.filter(([k]) => was[k] != null && now[k] == null).map(([, word]) => word),
  ...(carries(was) && !carries(now) ? ["thermochemistry"] : []),
];
/** Each entry given back as a step's entry, as it was placed (its compound and number) and from what it was. */
function backEach(entries: readonly SetEntry[], made: readonly Entry[]): SetEntry[] {
  return made.map((e) => {
    const was = entries[Number(e.id)];
    return setEntryOfEntry(e, { compound: was.compound, number: was.number }, was)!;
  });
}
/** *Tag* (lib/nodes `tag`): each entry given an ID under the name given. */
export function taggedSet(entries: readonly SetEntry[], holds: Holds3D, name: string): Outcome3D {
  const out = tag(
    entries.map((e, i) => entryOfSet(e, String(i))),
    { name },
  );
  if (!out.ok) return out;
  return { ok: true, holds, kept: backEach(entries, out.exits.done), aside: [], said: out.said };
}
/** *Species* (lib/steps `withSpecies`): each entry with its charge and multiplicity set; one whose electrons cannot have them, or a skeleton, out of *Failed* with the reason. */
export function speciesSet(entries: readonly SetEntry[], holds: Holds3D, charge: string, multiplicity: string): Outcome3D {
  // (what it still needs, as its card says it: one that does not read, or neither given)
  const needs = speciesNeeds(charge, multiplicity);
  const typed = speciesTyped(charge, multiplicity);
  if (needs != null || "why" in typed) return { ok: false, said: needs ?? "" };
  const kept: SetEntry[] = [];
  const aside: SetEntry[] = [];
  // (what each entry set no longer holds, worked out for the species it had: said, never dropped unsaid)
  const dropped: string[][] = [];
  entries.forEach((was, i) => {
    // (judged on its charge and spin alone: one that came in failed - wired from a step's Failed exit to be tried again - is given its species, not its old failure as this step's)
    const e = withSpecies({ ...entryOfSet(was, String(i)), status: "done" }, typed.given);
    if (typeof e.status === "object" && "failed" in e.status) {
      // (its energy not carried out of Failed with it: it stands for no result)
      const { energy: _, ...rest } = was;
      aside.push({ ...rest, failed: { kind: "refused", why: e.status.failed } });
      return;
    }
    const made = setEntryOfEntry(e, { compound: was.compound, number: was.number }, was)!;
    kept.push(made);
    dropped.push(droppedFrom(was, made));
  });
  return { ok: true, holds, kept, aside, said: speciesSaid(kept.length, dropped, aside.length) };
}
/** A Species step's line: how many entries it set, what those it set no longer hold - and why - and how many failed. */
function speciesSaid(set: number, dropped: readonly string[][], failed: number): string {
  const said = [`${plural(set, "entry", "entries")} set`];
  const some = dropped.filter((d) => d.length);
  if (some.length) {
    const words = [...DROPPABLE.map(([, w]) => w), "thermochemistry"].filter((w) => some.some((d) => d.includes(w)));
    const why = words.length === 1 && words[0] !== "imaginary frequencies" ? "it was for the other species" : "they were for the other species";
    const was = words.length === 1 && words[0] !== "imaginary frequencies" ? "was" : "were";
    said.push(
      some.length === set
        ? `${set === 1 ? "its" : "their"} ${listed(words)} ${was} dropped (${why})`
        : `${some.length} of them had ${some.length === 1 ? "its" : "their"} ${listed(words)} dropped (${why})`,
    );
  }
  if (failed) said.push(`${failed} failed`);
  return said.join("; ");
}
/** *Combine* (lib/steps `combined`): the entries, in the set's order, as one entry - a complex - or why they cannot be. */
export function combinedSet(entries: readonly SetEntry[]): Outcome3D {
  // (each part without the group and number Meno reads from where it stands in its set, and the state it reads from its marks - its place and standing, not values it held - so that what is said not carried is what it held)
  const parts = entries.map((e, i) => {
    const { group: _g, number: _n, state: _s, ...properties } = entryOfSet(e, String(i)).properties;
    return { ...entryOfSet(e, String(i)), properties };
  });
  const out = combined(parts, "complex");
  if ("failed" in out) return { ok: false, said: out.failed };
  const made = setEntryOfEntry(out.entry, { compound: 0, number: 1 });
  if (!made) return { ok: false, said: "The complex has no places in 3D" };
  return { ok: true, holds: "molecules", kept: [made], aside: [], said: [`${plural(entries.length, "part")} as one complex.`, ...out.said].join(" ") };
}
/** *Measure* (lib/steps `measured`): each entry with its measurements as properties; one that does not apply to it says why on itself. */
export function measuredSet(entries: readonly SetEntry[], holds: Holds3D, text: string, fromTable?: { table: Table | null; rows: string }): Outcome3D {
  // (the atoms of each entry: typed, the same for all; or each row's of the table - every row on every entry, or those whose
  //  value in the column named is the entry's value of the property of that name - read as the table's columns say they count them)
  let each: (e: SetEntry) => number[][];
  if (fromTable) {
    if (!fromTable.table) return { ok: false, said: "Nothing comes into Atoms" };
    const read = atomsOfRows(fromTable.table);
    if ("why" in read) return { ok: false, said: read.why };
    const name = fromTable.rows.trim();
    const column = name ? fromTable.table.columns.findIndex((c) => c.name === name) : -1;
    if (name && column < 0) return { ok: false, said: `The table has no column ${name}` };
    const cells = fromTable.table.rows.map((r) => (column >= 0 ? r[column] : null));
    // (the entries' own property of that name, whatever way the table heads it)
    const on = nameAmong(name, entries);
    if ("why" in on) return { ok: false, said: on.why };
    each = (e) => {
      const value = e.properties?.[on.name]?.value;
      return read.rows.filter((_, k) => !name || (value != null && String(cells[k]) === String(value)));
    };
  } else {
    const typed = measurementsTyped(text);
    if ("why" in typed) return { ok: false, said: typed.why };
    each = () => typed.atoms;
  }
  const atoms = entries.map(each);
  const made = entries.map((e, i) => measured(entryOfSet(e, String(i)), atoms[i]));
  // (each measurement this step made that does not apply, or failed: said on the entry, counted here)
  const asked = atoms.reduce((n, a) => n + a.length, 0);
  const notDone = made.reduce((n, e, i) => n + atoms[i].map(measurementName).filter((k) => e.properties[k] && e.properties[k].status !== "computed").length, 0);
  const none = atoms.filter((a) => !a.length).length;
  return {
    ok: true,
    holds,
    kept: backEach(entries, made),
    aside: [],
    said: `${plural(asked, "measurement")} on ${plural(entries.length, "entry", "entries")}${notDone ? `, ${notDone} not measured` : ""}${none ? `, ${none} with no row of the table` : ""}`,
  };
}
/** A property written on an entry by a step: a text, of no unit - why it was set aside, how it is bonded, what it matches. */
const said = (value: string) => ({ value, unit: "none" as const, status: "computed" as const });
/** An entry with a text property of a step's written on it. */
export const withSaid = (e: SetEntry, name: string, value: string): SetEntry => ({ ...e, properties: { ...e.properties, [name]: said(value) } });
/** An entry as a step's line names it: its compound's letter and its number, "b #2". */
const named = (e: SetEntry) => `${compoundLetter(e.compound)} #${e.number}`;
/** `e` with which entry it was matched with written on it, where that was chosen (workflow/pairs `matchChosen`). */
const withChosen = (e: SetEntry, m: MatchedNow | undefined, others: readonly SetEntry[]): SetEntry => (m && "index" in m ? matchChosen(e, others[m.index], m.chosen) : e);
/** How an entry is bonded against its reference, as *Compare bonding* writes it on one that is not the same: its differences, or why it was not compared. */
export const BONDING = "bonding";
/**
 * *Merge* (lib/nodes `merge`): two sets of one kind made one, *First*'s
 * entries then *Second*'s - all of them, or one for each value of a
 * property - those set aside each saying which it gave way to. A conformer
 * set's compounds stay apart: *Second*'s are numbered on after *First*'s.
 */
export function mergedSet(first: readonly SetEntry[], second: readonly SetEntry[], holds: Holds3D, keep: "all" | "one", property: string): Outcome3D {
  const name = property.trim();
  if (keep === "one" && !name) return { ok: false, said: "Name the property to keep one of each" };
  const past = first.reduce((n, e) => Math.max(n, e.compound + 1), 0);
  // (one compound's conformers in both: each told from the lowest of the two - entries `toldTogether`)
  const all = toldTogether([...first, ...second.map((e) => ({ ...e, compound: e.compound + past }))]);
  const asEntry = (i: number) => entryOfSet(all[i], String(i));
  const out = merge(
    [first.map((_, i) => asEntry(i)), second.map((_, k) => asEntry(first.length + k))],
    { keep: keep === "one" ? { onePer: name } : "all" },
  );
  if (!out.ok) return out;
  const asideWhy = (e: { status: unknown }) => (typeof e.status === "object" && e.status && "aside" in e.status ? String(e.status.aside) : "");
  // (each as it came - a step's entry, never made again - its why written on it, naming the one it gave way to)
  const back = (id: string) => all[Number(id)];
  const keptBy = new Map(out.exits.done.map((e) => [e.id, back(e.id)]));
  const aside = out.exits.rest.map((e) => withSaid(back(e.id), SET_ASIDE, asideWhy(e).replace(/as (\d+), which was kept/, (_, id) => `as ${named(keptBy.get(id) ?? back(id))}, which was kept`)));
  return { ok: true, holds, kept: out.exits.done.map((e) => back(e.id)), aside, said: out.said };
}
/**
 * A bonding entry's structure as its key (lib/steps/restructure `structureKey`), each re-bonded entry's that takes its bonds, as
 * the drawing thread may read it: known - asked first (`rebondKeysAsked`) - or small enough to work out here (chem/identityOff
 * `identityKnown`); else none, never worked out here all the same.
 */
const rebondKey = (e: Entry): string | undefined => {
  const found = identityKnown(constitutionOf(e), "constitution", rebondInPlaceMost(e));
  return found?.late ? undefined : found?.text;
};
/** Why a geometry is not re-bonded onto an entry whose structure's key did not come. */
const NO_KEY = "its structure was not worked out in time";
/**
 * The most atoms a bonding entry not yet known may have for its key to be worked out on the drawing thread: a constitution's key
 * costs less than identity, and every structure up to this size that was tried took less than a frame - the slowest of them
 * a palladium with one triphenylphosphine, 35 atoms - where the next tried, a palladium with two, 69 atoms, took several frames.
 */
export const REBOND_IN_PLACE_MOST = 35;
/**
 * The most atoms `e` may have for its key to be worked out on the drawing thread (`REBOND_IN_PLACE_MOST`) - none where it holds a
 * metal (lib/chem/perception/elements `metal`). What a key costs is not its count of atoms: it is the like atoms it must tell
 * apart, and a metal with four or six like ligands round it, well under that size, took two or three frames where organic
 * structures as symmetric and as large took far under one. So an entry with a metal is always asked of the worker, and its short
 * wait shows nothing (`ASK_WORKING_AFTER_MS`). The size of the largest set of like atoms was weighed too: it is itself the
 * work the key does, so it cannot be had cheaply before it.
 */
export const rebondInPlaceMost = (e: Pick<Entry, "structure">): number => (e.structure.atoms.some((a) => metal.has(a.el)) ? 0 : REBOND_IN_PLACE_MOST);
/**
 * How long a step waits on what it asks before it runs - Re-bond on its keys,
 * As conformers on which stereoisomer each entry is - before it is shown working: as long as a copy is made before "Copying…" is shown
 * (clipboardActions `COPYING_SHOWN_AFTER_MS`), Meno's wait before it says a short piece of work is under way - so that one
 * done sooner flashes nothing.
 */
export const ASK_WORKING_AFTER_MS = 250;
/**
 * Each of `bonding`'s structures as its key (`rebondKey`) asked off the drawing thread (chem/identityOff `identityAsked`) - a large
 * structure's, a metal's with its phosphines, taking long - `answered` told as each lands: for a caller that may wait before it
 * re-bonds onto them (`rebondedSet`). Left where `signal` aborts: a key nobody waits for is not worked out to its end.
 */
export function rebondKeysAsked(bonding: readonly SetEntry[], answered?: (done: number) => void, signal?: AbortSignal): Promise<void> {
  let done = 0;
  return Promise.all(
    bonding.map((e, i) =>
      identityAsked(constitutionOf(entryOfSet(e, String(i))), "constitution", signal)
        .catch(() => undefined)
        .then(() => answered?.(++done)),
    ),
  ).then(() => undefined);
}
/** Whether each of `bonding`'s structures is known as its key, or small enough to work out here (`rebondKey`): nothing to ask first. */
export const rebondKeysKnown = (bonding: readonly SetEntry[]): boolean =>
  bonding.every((e, i) => {
    const entry = entryOfSet(e, String(i));
    return identityKnown(constitutionOf(entry), "constitution", rebondInPlaceMost(entry)) != null;
  });
/**
 * *Re-bond* (lib/steps `rebonded`): each entry of *Geometry* given the
 * bonds and charges of an entry of *Bonding* - each with each, or the one
 * that has the same value of a property - as one entry of its own; where
 * the two do not hold the same atoms in one numbering, or *Geometry*'s holds
 * frames, the geometry entry set aside with why, naming the bonding entry.
 * Re-bonded entries are grouped by the geometry's compound and the bonding
 * entry, each group a compound of its own.
 */
export function rebondedSet(geometry: readonly SetEntry[], bonding: readonly SetEntry[], holds: Holds3D, pairs: "each" | "property", property: string, asking?: Asking): Outcome3D {
  const name = property.trim();
  if (pairs === "property" && !name) return { ok: false, said: "Name the property to pair them on" };
  const gs = geometry.map((e, i) => entryOfSet(e, String(i)));
  const bs = bonding.map((e, i) => entryOfSet(e, String(i)));
  // (each re-bonded without where it stood and how it ended - its number, state, failure - which are of the set it came from,
  //  and which Meno gives the re-bonded entry anew: none of them a value of a structure to mark. Its group names the new one)
  const bare = (e: Entry): Entry => {
    // (nor what a calculation changed of the bonds it had: it is given others)
    const { number: _n, state: _s, failure: _f, [BONDS_CHANGED]: _b, ...properties } = e.properties;
    return { ...e, properties };
  };
  // (the pairs: each with each, or each geometry with the one bonding entry of its value)
  const { matched, left } = pairs === "property" ? matchesAsked(matchedOn(gs, bs, name, "Bonding"), geometry, bonding, asking) : { matched: null };
  // (each bonding entry's key read once, however many geometries take its bonds)
  const keys = new Map<number, string | undefined>();
  const keyOf = (k: number): string | undefined => {
    if (!keys.has(k)) keys.set(k, rebondKey(bs[k]));
    return keys.get(k);
  };
  const kept: SetEntry[] = [];
  const aside: SetEntry[] = [];
  const notes = new Set<string>();
  const groups = new Map<string, { compound: number; count: number }>();
  geometry.forEach((g, i) => {
    const m = matched?.[i];
    const onto = m ? ("index" in m ? [m.index] : []) : bonding.map((_, k) => k);
    if (m && "why" in m) {
      aside.push(withSaid(g, SET_ASIDE, `not paired: ${m.why}`));
      return;
    }
    for (const k of onto) {
      let keyed = true;
      const r = rebonded(bare(gs[i]), bare(bs[k]), `${i}:${k}`, () => {
        const key = keyOf(k);
        keyed = key != null;
        return key ?? "";
      });
      if ("failed" in r || !keyed) {
        aside.push(withSaid(g, SET_ASIDE, `onto ${named(bonding[k])}: ${"failed" in r ? r.failed : NO_KEY}`));
        continue;
      }
      r.said.forEach((n) => notes.add(n));
      const key = `${g.compound}|${k}`;
      const group = groups.get(key) ?? { compound: groups.size, count: 0 };
      group.count += 1;
      groups.set(key, group);
      const made = setEntryOfEntry(r.entry, { compound: group.compound, number: group.count });
      if (made) kept.push(withChosen(made, m, bonding));
    }
  });
  const line = [`${plural(kept.length, "entry", "entries")} re-bonded${pairs === "property" ? `, paired on ${name}` : ", each with each"}`];
  const none = pairs === "property" ? noneHasSaid([{ called: "Geometry", entries: gs }, { called: "Bonding", entries: bs }], name) : null;
  if (aside.length) line.push(`${aside.length} not re-bonded${none ? `: ${none}` : ""}`);
  line.push(...waitSaid(matched));
  return { ok: true, holds, kept, aside, said: [line.join(" \u00b7 "), ...notes].join(". "), ...(left ? { left } : {}) };
}
/** *Compare bonding*'s options as its card gives them: against which reference, what it writes of the match, what it compares, and what it passes over. */
export type CompareStep = {
  reference: "each" | "property";
  property: string;
  writes: string;
  from: string;
  rs: boolean;
  ez: boolean;
  /** Every centre by its atoms' numbers, as ConfoTS's check reads them (lib/steps/compareBonding `numberedCentres`). */
  numbered: boolean;
  atoms: string;
  elements: string;
  /** How far, times their covalent radii together, two atoms may stand and be bonded - and at least how far over them, in Å. */
  reach: number;
  floor: number;
};
/**
 * *Compare bonding* (lib/steps `comparedBonding`): whether each entry's
 * geometry is bonded as its reference is - the one of *Reference* with the
 * same value of a property, or each reference in turn, the first it is
 * bonded as named on it (`writes`: its number, from 1, or its value of
 * `from`; "none" where it is none). The same, out of *Same*; otherwise out
 * of *Different*, its differences written on it - or why it could not be
 * compared (another numbering, frames, no reference to pair with), counted
 * apart.
 */
export function comparedSet(entries: readonly SetEntry[], references: readonly SetEntry[], holds: Holds3D, o: CompareStep, asking?: Asking): Outcome3D {
  const atoms = atomsFromOne(o.atoms);
  if ("why" in atoms) return { ok: false, said: atoms.why };
  const elements = o.elements.split(/[\s,]+/).filter(Boolean);
  if (o.reference === "property" && !o.property.trim()) return { ok: false, said: "Name the property to pair them on" };
  if (o.reference === "each" && !o.writes.trim()) return { ok: false, said: "Name the property the match is written as" };
  if (!(o.reach >= 1 && o.reach <= 2)) return { ok: false, said: REACH_REFUSED };
  if (!(o.floor >= 0 && o.floor <= 1)) return { ok: false, said: FLOOR_REFUSED };
  const options: CompareOptions = { rs: o.rs, ez: o.ez, numbered: o.numbered, passOver: { atoms, elements }, reach: o.reach, floor: o.floor };
  const es = entries.map((e, i) => entryOfSet(e, String(i)));
  const rs = references.map((e, i) => entryOfSet(e, String(i)));
  const kept: SetEntry[] = [];
  const aside: SetEntry[] = [];
  let notCompared = 0;
  const different = (e: SetEntry, why: string) => aside.push(withSaid(e, BONDING, why));
  const unpaired = (e: SetEntry, why: string) => {
    notCompared++;
    different(e, `not compared: ${why}`);
  };
  // (paired on a property, with more than one reference: how many came out the same for each - a reference none did said as none)
  let each: string | null = null;
  let left: LeftAsked | undefined;
  let waits: string[] = [];
  if (o.reference === "property") {
    const name = o.property.trim();
    const { matched, left: asked } = matchesAsked(matchedOn(es, rs, name, "Reference"), entries, references, asking);
    [left, waits] = [asked, waitSaid(matched)];
    const sameFor = rs.map(() => 0);
    entries.forEach((was, i) => {
      const m = matched[i];
      if ("waits" in m) return;
      if ("why" in m) return unpaired(was, m.why);
      const e = withChosen(was, m, references);
      const r = comparedBonding(es[i], rs[m.index], options);
      if ("failed" in r) return unpaired(e, r.failed);
      if (r.same) {
        kept.push(e);
        sameFor[m.index]++;
      } else different(e, `different: ${r.differences.join(" ")}`);
    });
    if (rs.length > 1) {
      const valueOf = (k: number) => {
        const p = rs[k].properties[name];
        return p && p.status === "computed" && (typeof p.value === "string" || typeof p.value === "number") ? `${name} ${p.value}` : `reference ${k + 1}`;
      };
      each = rs.map((_, k) => `${sameFor[k] || "none"} for ${valueOf(k)}`).join(", ");
    }
  } else {
    const writes = o.writes.trim();
    const from = o.from.trim();
    // (what is written of the reference it is bonded as: its value of `from` where one is chosen - else its number among them, from 1)
    const of = (k: number) => {
      const p = rs[k].properties[from];
      return from ? (p && p.status === "computed" && (typeof p.value === "string" || typeof p.value === "number") ? String(p.value) : `none of its own (${from})`) : `reference ${k + 1}`;
    };
    entries.forEach((e, i) => {
      const k = matchingReference(es[i], rs, options);
      if (k != null) return kept.push(withSaid(e, writes, of(k)));
      // (with one reference, what differs from it; with several, that it is none of them - each one's differences are its own)
      const one = rs.length === 1 ? comparedBonding(es[i], rs[0], options) : null;
      if (one && "failed" in one) return unpaired(withSaid(e, writes, "none"), one.failed);
      different(withSaid(e, writes, "none"), one && !one.same ? `different: ${one.differences.join(" ")}` : `bonded as none of the ${rs.length} references`);
    });
  }
  const none = o.reference === "property" ? noneHasSaid([{ called: "Molecules", entries: es }, { called: "Reference", entries: rs }], o.property.trim()) : null;
  const line = [`${kept.length} same`, `${aside.length - notCompared} different`, ...(notCompared ? [`${notCompared} not compared${none ? `: ${none}` : ""}`] : []), ...waits, ...(each && !none ? [each] : [])];
  return { ok: true, holds, kept, aside, said: line.join(" \u00b7 "), ...(left ? { left } : {}) };
}
/** The ID of an entry its rows are made for (`on`), and the numbering it is in (lib/steps `NUMBERING`): none where it has no such ID. */
function rowIdOf(e: SetEntry, on: string): string | null {
  const p = e.properties?.[on];
  return p?.status === "computed" && (typeof p.value === "string" || typeof p.value === "number") ? String(p.value) : null;
}
/**
 * *Restraints* (lib/steps `restraintRows`): a table of restraints, a row for
 * each, made of each entry from itself - its coordination bonds at the
 * factor given, the pairs typed at their distance, the atoms typed fixed -
 * each row for that entry by the value of the property named (an ID a step
 * wrote: question A), and in the numbering it has now (`NUMBERING`). The
 * entries are not passed on: a step that holds restraints takes them in its
 * *Restraints* input. One it cannot make rows for - no such ID, an ID
 * another entry has too, an atom it has not - out of *Failed*, saying why.
 */
export function restrainedSet(entries: readonly SetEntry[], holds: Holds3D, v: OptionValues): Outcome3D {
  const typed = restraintsTyped(v);
  if ("why" in typed) return { ok: false, said: typed.why };
  const { on } = typed;
  const aside: SetEntry[] = [];
  const rows: RestraintRow[] = [];
  const total = { coordination: 0, distances: 0, fixed: 0, none: 0 };
  const nothing: NothingRow[] = [];
  // (each entry's ID - a text, a number, as it says it - and those two or more entries share: a row for one would be the other's too)
  const ids = entries.map((e) => rowIdOf(e, on));
  const shared = new Set(ids.filter((id, i) => id != null && ids.indexOf(id) !== i));
  entries.forEach((was, i) => {
    const refuse = (why: string) => aside.push({ ...was, failed: { kind: "refused", why } });
    const id = ids[i];
    if (id == null) return refuse(`It has no ${on} to make its rows for: give it one (Tag)`);
    if (shared.has(id)) return refuse(`Its ${on}, ${id}, is another entry's here too: rows made for it would be both's`);
    const r = restraintRows(entryOfSet(was, String(i)), typed.asked);
    if ("failed" in r) return refuse(r.failed);
    for (const row of r.rows) {
      rows.push({ ...row, for: id, on, numbering: numberingOf(was) });
      if (row.restraint.kind === "fixed") total.fixed += row.restraint.atoms.length;
      else if (row.why.startsWith("coordination")) total.coordination++;
      else total.distances++;
    }
    if (!r.rows.length) {
      total.none++;
      nothing.push({ for: id, on, numbering: numberingOf(was), why: NONE_FOUND });
    }
  });
  const made = entries.length - aside.length;
  const said = [`${plural(rows.length, "row")} for ${plural(made, "entry", "entries")}`];
  if (typed.asked.coordination != null) said.push(total.coordination ? `${plural(total.coordination, "coordination bond")} held` : "no coordination bonds");
  if (total.distances) said.push(`${plural(total.distances, "pair")} at their distance`);
  if (total.fixed) said.push(`${plural(total.fixed, "atom")} fixed`);
  // (an entry it made no row for: said - a step holding these takes none for it, and refuses it)
  if (total.none) said.push(`${plural(total.none, "entry", "entries")} with none to hold`);
  if (aside.length) said.push(`${aside.length} failed`);
  return { ok: true, holds, kept: [], aside, said: said.join(" \u00b7 "), tables: { [ONE_EXIT]: restraintsTable(rows, nothing) } };
}
/** Each entry's reference among `references`, as the step's *Against* says: the one there is, or the one with the same value of a property - or why not. */
function referencesOf(es: readonly Entry[], rs: readonly Entry[], property?: string): ReturnType<typeof matchedOn> | { why: string } {
  // (a match's why as a why of its own, as Failed says it: begun with a capital)
  if (property) return matchedOn(es, rs, property, "Reference").map((m) => ("why" in m ? { ...m, why: m.why.charAt(0).toUpperCase() + m.why.slice(1) } : m));
  if (rs.length !== 1) return { why: `Against the one reference, but ${rs.length} came into Reference: match them on a property` };
  return es.map(() => ({ index: 0 }));
}
/** The strength an entry's property `name` gives a Torsion restraints step, in kcal/mol/rad² (lib/boundOptions) - above 0, or why it cannot be held so. */
function strengthOf(e: Entry, name: string): { strength: number } | { why: string } {
  const option = kindInfo("torsion-restraints").options?.find((o) => o.id === "strength");
  if (!option) return { why: "Torsion restraints has no strength to take" };
  const got = boundValue(option, name, e.properties[name]);
  if ("why" in got) return got;
  const n = Number(got.value);
  return n > 0 ? { strength: n } : { why: `Its ${name}, ${got.value} kcal/mol/rad\u00b2, is no strength: it must be above 0` };
}
/**
 * *Torsion restraints*: a table of torsion restraints (lib/steps
 * `torsionRowsTyped`, `torsionRowsFromReference`), a row for each, each for
 * its entry by the ID named, in the numbering it has: the torsions typed,
 * each at the angle typed; or, `references` wired, each torsion across its
 * reference's double bonds unlike here - at 180° where trans there, or at
 * the reference's own angle. Each held by its strength, or exactly. One it
 * cannot make rows for - no ID, an ID another has too, no reference, three
 * atoms on a line - out of *Failed*, saying why. `asking`, of a step that
 * asks which of several references is meant (workflow/matchAsked): one that
 * waits has no rows and is in no exit, and one refused for another reason
 * is not asked about.
 */
export function torsionsSet(entries: readonly SetEntry[], references: readonly SetEntry[] | null, holds: Holds3D, v: OptionValues, bound?: Bound, asking?: Asking): Outcome3D {
  const r = torsionsRead(v, bound);
  if ("why" in r) return { ok: false, said: r.why };
  // (whose its rows are, what its reference is matched on, and what its strength is taken from: each as the entries hold it)
  const own = namesHeld(v, [["on", entries], ...("from" in r && r.property ? [["property", entries, references ?? []] as const] : [])]);
  if ("why" in own) return { ok: false, said: own.why };
  const given: Bound = bound ?? {};
  const from = namesHeld(given, "strengthFrom" in r.hold ? [["strength", entries]] : []);
  if ("why" in from) return { ok: false, said: from.why };
  return withNote(torsionsOn(entries, references, holds, own.values, bound && from.values, asking), readAs([...own.read, ...from.read]));
}
/** `torsionsSet` on options whose names are the entries' own. */
function torsionsOn(entries: readonly SetEntry[], references: readonly SetEntry[] | null, holds: Holds3D, v: OptionValues, bound?: Bound, asking?: Asking): Outcome3D {
  const r = torsionsRead(v, bound);
  if ("why" in r) return { ok: false, said: r.why };
  if ("from" in r && !references) return { ok: false, said: "Nothing comes into Reference: wire the reference, or type the torsions" };
  if ("typed" in r && references) return { ok: false, said: "A reference is wired, and the torsions are typed: choose From the reference, or take its wire away" };
  const es = entries.map((e, i) => entryOfSet(e, String(i)));
  const rs = (references ?? []).map((e, i) => entryOfSet(e, String(i)));
  const matched = "from" in r ? referencesOf(es, rs, r.property) : es.map(() => ({ index: -1 }));
  if (!Array.isArray(matched)) return { ok: false, said: matched.why };
  const ids = entries.map((e) => rowIdOf(e, r.on));
  const shared = new Set(ids.filter((id, i) => id != null && ids.indexOf(id) !== i));
  const aside: SetEntry[] = [];
  const rows: RestraintRow[] = [];
  let none = 0;
  let notHeld = 0;
  const nothing: NothingRow[] = [];
  const left = asking && nothingAsked();
  let waits = 0;
  let chosen = 0;
  entries.forEach((e, i) => {
    const refuse = (why: string) => aside.push({ ...e, failed: { kind: "refused", why } });
    const id = ids[i];
    if (id == null) return refuse(`It has no ${r.on} to make its rows for: give it one (Tag)`);
    if (shared.has(id)) return refuse(`Its ${r.on}, ${id}, is another entry's here too: rows made for it would be both's`);
    const found = matched[i];
    const held = !("strengthFrom" in r.hold) || "strength" in strengthOf(es[i], r.hold.strengthFrom);
    const m: MatchedNow = asking && left && references && held && "why" in found && found.found ? oneMatchAsked({ why: found.why, found: found.found }, [e], references, asking, left) : found;
    if ("waits" in m) return void waits++;
    if ("why" in m) return refuse(m.why);
    if (m.chosen) chosen++;
    // (its strength taken from its own property, where the step's is: lib/boundOptions - one it cannot take refused, saying why)
    const hold = "strengthFrom" in r.hold ? strengthOf(es[i], r.hold.strengthFrom) : r.hold;
    if ("why" in hold) return refuse(hold.why);
    const made = "typed" in r ? torsionRowsTyped(es[i], r.typed, r.target, hold) : torsionRowsFromReference(es[i], rs[m.index], r.from, hold);
    if ("failed" in made) return refuse(made.failed);
    if ("notHeld" in made && made.notHeld) notHeld++;
    // (none to hold - not one with something found that cannot be held here: that one is no "nothing to hold", and is refused)
    else if (!made.rows.length) {
      none++;
      nothing.push({ for: id, on: r.on, numbering: numberingOf(e), why: NONE_FOUND });
    }
    for (const x of made.rows) rows.push({ ...x, for: id, on: r.on, numbering: numberingOf(e) });
  });
  const made = entries.length - aside.length - waits;
  const said = [`${plural(rows.length, "row")} for ${plural(made, "entry", "entries")}`];
  // (one given no row - its torsions all as the reference's, or, at 180°, unlike only across a double bond cis there, not held:
  //  none to hold - said; a step holding these refuses it, as one no row is for)
  if (none) said.push(`${plural(none, "entry", "entries")} with none to hold`);
  // (a double bond with no trans torsion in its reference, unlike here: 180° where trans cannot hold it - said, with what can)
  if (notHeld) said.push(`${plural(notHeld, "entry", "entries")} with a double bond cis in the reference not held: choose Held at: the reference's own angle`);
  // (no entry comes out to say it on: how many are held as a reference that was chosen for them)
  if (chosen) said.push(`${plural(chosen, "entry", "entries")} against the reference chosen for ${chosen === 1 ? "it" : "them"}`);
  if (aside.length) said.push(`${aside.length} failed`);
  if (waits) said.push(`${waits} to answer`);
  return { ok: true, holds, kept: [], aside, said: said.join(" \u00b7 "), tables: { [ONE_EXIT]: restraintsTable(rows, nothing) }, ...(left ? { left } : {}) };
}
/** The properties *Compare torsions* writes on each entry: how many torsions are unlike its reference's, and which. */
export const TORSIONS_UNLIKE_COUNT = "torsions unlike reference";
export const TORSIONS_UNLIKE = "torsions unlike";
/**
 * *Compare torsions* (lib/steps `torsionsUnlike`): each entry against its
 * reference - the one of *Reference*, or the one with the same value of a
 * property - its torsions across the reference's double bonds unlike here,
 * counted and named on it, for a *Filter* to split on (the maintainer,
 * 2026-10-27: Meno writes the count, the chemist filters). Every entry
 * passes on; one it cannot set against a reference out of *Failed*.
 */
export function comparedTorsionsSet(entries: readonly SetEntry[], references: readonly SetEntry[], holds: Holds3D, v: OptionValues, asking?: Asking): Outcome3D {
  const needs = compareTorsionsNeeds(v);
  if (needs) return { ok: false, said: needs };
  const es = entries.map((e, i) => entryOfSet(e, String(i)));
  const rs = references.map((e, i) => entryOfSet(e, String(i)));
  const found = referencesOf(es, rs, v.reference === "property" ? String(v.property).trim() : undefined);
  if (!Array.isArray(found)) return { ok: false, said: found.why };
  const { matched, left } = matchesAsked(found, entries, references, asking);
  const kept: SetEntry[] = [];
  const aside: SetEntry[] = [];
  let unlike = 0;
  let cisOnly = 0;
  entries.forEach((was, i) => {
    const m = matched[i];
    if ("waits" in m) return;
    const e = withChosen(was, m, references);
    const u = "why" in m ? { failed: m.why } : torsionsUnlike(es[i], rs[m.index]);
    if ("failed" in u) return aside.push({ ...e, failed: { kind: "refused", why: u.failed } });
    if (u.unlike.length) unlike++;
    if (u.cisOnly) cisOnly++;
    const text = u.unlike.map((x) => torsionUnlikeText(es[i], x)).join("; ");
    kept.push({ ...e, properties: { ...e.properties, [TORSIONS_UNLIKE_COUNT]: { value: u.unlike.length, unit: "none", status: "computed" }, [TORSIONS_UNLIKE]: said(text || "none") } });
  });
  const line = [`${plural(kept.length, "entry", "entries")} compared`, `${unlike} with torsions unlike the reference's`];
  // (a reference's double bond with no trans torsion, checked by its cis ones: said, never passed over)
  if (cisOnly) line.push(`${plural(cisOnly, "entry", "entries")} checked by a cis torsion where the reference has no trans one`);
  if (aside.length) line.push(`${aside.length} failed`);
  line.push(...waitSaid(matched));
  return { ok: true, holds, kept, aside, said: line.join(" \u00b7 "), ...(left ? { left } : {}) };
}
/** A step's entry as the atom mapper reads a structure: its atoms where its places are, its bonds. */
export const moleculeOfEntry = (e: SetEntry): Molecule => ({
  atoms: e.atoms.map((a, i) => ({ ...a, x: e.xyz[3 * i], y: e.xyz[3 * i + 1], z: e.xyz[3 * i + 2] })),
  bonds: e.bonds.map((b) => ({ ...b })),
});
/** What the atom mapper made of an Atom map's entries (lib/chem/reactionMap `mapOnto`), worked out here or in a worker: of each reference, the sides matched with it. */
export type EntriesMapped = ReturnType<typeof mapOnto>;
/** An Atom map's mapping, one reference at a time: the reference's side (its entries, by place in *Reference*), and each side mapped onto it (each its entries, by place in *Molecules*). */
export type AtomMapGroup = { reference: number[]; sides: number[][] };
/** An entry's formal charge as it is in use - given, or as its atoms say it - a bare skeleton's none, counted 0 (an Atom map refuses it first). */
const chargeIn = (e: SetEntry): number => entryOfSet(e, "").species?.charge ?? 0;
/**
 * What an Atom map maps onto what (`AtomMapGroup`): each input's entries
 * each a side of its own, or all one side together - or, matched on a
 * property, one side together for each value of it - finished, and with
 * their hydrogens - or why it cannot map at all: options it still needs,
 * not one reference where it is against the one, or the sides in order not
 * as many on the two inputs. A side it does not map, with why, is in
 * `aside`: each of its entries. `sides` is how many sides *Molecules* made,
 * mapped or not. A side whose total charge is not its reference side's is
 * not mapped: its reference is what it is mapped onto, one system to one.
 * `asking`, of a step that asks which of several references a side matches
 * is meant (workflow/matchAsked): one that waits is in none of them, nor in
 * `sides`; one answered is said in `chosen`, by its entries.
 */
export function atomMapPlan(entries: readonly SetEntry[], references: readonly SetEntry[], v: OptionValues, asking?: Asking): { groups: AtomMapGroup[]; aside: { entry: number; why: string }[]; sides: number; waits: number; chosen: Map<number[], { onto: number; by: string }>; left?: LeftAsked } | { refused: string } {
  const needs = atomMapNeeds(v);
  if (needs) return { refused: needs };
  const together = { entries: v.moleculesAre === "together", reference: v.referenceIs === "together" };
  const by = v.reference === "order" ? "order" : v.reference === "property" ? "property" : "one";
  if (by === "one" && !together.reference && references.length !== 1)
    return { refused: `Against the one reference, but ${references.length} came into Reference: match them on a property, or take the reference as one side` };
  // (a reference taken as one side, none come into it: a side with nothing to map onto)
  if (by === "one" && together.reference && !references.length) return { refused: "Nothing comes into Reference" };
  const eachOf = (n: number) => Array.from({ length: n }, (_, i) => [i]);
  const allOf = (n: number) => (n ? [Array.from({ length: n }, (_, i) => i)] : []);
  // (a side: its entries, by place in *Molecules*, and the reference side it goes onto - by place in the reference's sides - or why it goes onto none)
  type Side = { entries: number[]; to: { ref: number } | { why: string; found?: number[] } };
  let refSides: number[][];
  let sides: Side[];
  if (by === "property") {
    const on = nameAmong(String(v.property), entries, references);
    if ("why" in on) return { refused: on.why };
    const { name } = on;
    const valuesE = valuesOn(entries.map((e, i) => entryOfSet(e, String(i))), name);
    const valuesR = valuesOn(references.map((e, i) => entryOfSet(e, String(i))), name);
    // (the entries that have a value, each value's together - or each its own, the value still the one it is matched on)
    const sidesOn = (values: typeof valuesE, apart: boolean) => {
      const out: { entries: number[]; key?: string; said?: string; why?: string }[] = [];
      const at = new Map<string, number>();
      values.forEach((x, i) => {
        if ("why" in x) return void out.push({ entries: [i], why: x.why });
        const k = at.get(x.key);
        if (apart || k == null) {
          if (!apart) at.set(x.key, out.length);
          out.push({ entries: [i], key: x.key, said: x.said });
        } else out[k].entries.push(i);
      });
      return out;
    };
    const refs = sidesOn(valuesR, !together.reference).filter((x) => x.key != null);
    refSides = refs.map((x) => x.entries);
    sides = sidesOn(valuesE, !together.entries).map((x) => {
      if (x.key == null) return { entries: x.entries, to: { why: `not paired: ${x.why}` } };
      const found = refs.flatMap((r, k) => (r.key === x.key ? [k] : []));
      if (found.length === 1) return { entries: x.entries, to: { ref: found[0] } };
      const plain = !together.entries && !together.reference;
      const why = found.length ? `${found.length} entries of Reference have its ${name}, ${x.said}` : plain ? `no entry of Reference has its ${name}, ${x.said}` : `no reference with ${name} = ${x.said}`;
      // (several sides of the reference have one value only where each is an entry of its own)
      return { entries: x.entries, to: { why, found } };
    });
  } else {
    refSides = together.reference ? allOf(references.length) : eachOf(references.length);
    const own = (together.entries ? allOf(entries.length) : eachOf(entries.length)).map((side) => ({ entries: side }));
    if (by === "order") {
      // (the k-th side onto the k-th: Path search's pairing, and its words)
      const m = matchesOf(own.map((x) => entries[x.entries[0]]), refSides.map((r) => references[r[0]]), "order", "", ATOM_MAP_PAIR);
      if ("ends" in m === false) return { refused: (m as { why: string }).why };
      sides = own.map((x, k) => ({ entries: x.entries, to: { ref: k } }));
    } else {
      if (refSides[0]?.some((i) => references[i].skeleton)) return { refused: "The reference has no hydrogens: every atom must map, hydrogens included" };
      sides = own.map((x) => ({ entries: x.entries, to: { ref: 0 } }));
    }
  }
  const groups = new Map<number, number[][]>();
  const aside: { entry: number; why: string }[] = [];
  const left = asking && nothingAsked();
  const chosen = new Map<number[], { onto: number; by: string }>();
  let waits = 0;
  for (const { entries: side, to: before } of sides) {
    let to = before;
    const said = (why: string) => side.forEach((entry) => aside.push({ entry, why }));
    const unfinished = side.find((i) => entryState(entries[i]) !== FINISHED);
    if (unfinished != null) {
      said(`not finished: ${side.length > 1 ? `${named(entries[unfinished])} is ` : ""}${entryState(entries[unfinished])}`);
      continue;
    }
    const bare = side.find((i) => entries[i].skeleton);
    if (bare != null) {
      said(`${side.length > 1 ? `${named(entries[bare])} has` : "it has"} no hydrogens: every atom must map, hydrogens included`);
      continue;
    }
    if ("why" in to && to.found) {
      const { why, found } = to;
      const m: MatchedNow = asking && left && found.length > 1 && asks("atom-map", v, SEVERAL) ? oneMatchAsked({ why, found: found.map((k) => refSides[k][0]) }, side.map((i) => entries[i]), references, asking, left) : { why };
      if ("waits" in m) {
        waits++;
        continue;
      }
      if ("index" in m && m.chosen) chosen.set(side, { onto: m.index, by: m.chosen });
      to = "why" in m ? { why: `not paired: ${m.why}` } : { ref: refSides.findIndex((r) => r[0] === m.index) };
    }
    if ("why" in to) {
      said(to.why);
      continue;
    }
    if (refSides[to.ref].some((i) => references[i].skeleton)) {
      said("its reference has no hydrogens: every atom must map, hydrogens included");
      continue;
    }
    // (one system onto one system: the charge it has is the charge its reference has - the calculations after take one charge each)
    const here = side.reduce((n, i) => n + chargeIn(entries[i]), 0);
    const there = refSides[to.ref].reduce((n, i) => n + chargeIn(references[i]), 0);
    if (here !== there) {
      said(`charge ${here} here, ${there} in the reference`);
      continue;
    }
    groups.set(to.ref, [...(groups.get(to.ref) ?? []), side]);
  }
  return { groups: [...groups].map(([k, ss]) => ({ reference: refSides[k], sides: ss })), aside, sides: sides.length - waits, waits, chosen, ...(left ? { left } : {}) };
}
/**
 * *Atom map* (lib/chem/reactionMap `mapOnto`, lib/steps/reaction): each
 * side - an entry of *Molecules*, or all of them together - mapped onto its
 * reference - the one of *Reference*, all of them together, or the one with
 * the same value of a property - atom for atom and hydrogens too, and
 * written in its numbering, by its first map or by every map: a reaction's
 * products onto its reactants, a species' conformers onto it. The bonds
 * each map forms, breaks or changes go into *Bond changes*, a table; where
 * bonds are to stay the same, a side whose map changes any is not mapped. A
 * side not finished, with no hydrogens, with no reference to pair with, or
 * that does not map one to one, is set aside with why - never passed on as
 * mapped. A mapped entry keeps its energy and its imaginary frequencies, of
 * its geometry however it is numbered, and one numbered as it was keeps all
 * it held. A renumbered one keeps what its energy is of - its calculation's
 * program and level, how it was made - so that a compound's conformers,
 * some renumbered and some not, stay one calculation's, their energies in
 * one list; its calculation's results follow it, renumbered, but those
 * that cannot be and the files they were read from, numbered as it was,
 * and the line says so. Several entries mapped as one side come out as
 * one, in the places the map set them in, carrying none of their own
 * values.
 * `mapped`, where the mapping was worked out already (in a worker): for each
 * of `atomMapPlan`'s groups, its sides mapped, in order - by every map,
 * unless the first alone is wanted. Set to ask which of several maps is
 * taken (workflow/matchAsked `mapsAsked`), a side that waits is in no exit
 * and is not counted among those mapped or not.
 */
export function atomMapSet(entries: readonly SetEntry[], references: readonly SetEntry[], holds: Holds3D, v: OptionValues, mapped?: readonly EntriesMapped[], asking?: Asking): Outcome3D {
  return onNamesHeld(v, v.reference === "property" ? [["property", entries, references]] : [], (o) => atomMapOn(entries, references, holds, o, mapped, asking));
}
/** `atomMapSet` on options whose names are the entries' own. */
function atomMapOn(entries: readonly SetEntry[], references: readonly SetEntry[], holds: Holds3D, v: OptionValues, mapped?: readonly EntriesMapped[], asking?: Asking): Outcome3D {
  const plan = atomMapPlan(entries, references, v, asking);
  if ("refused" in plan) return { ok: false, said: plan.refused };
  const every = v.maps === "every" || v.maps === "ask";
  const picks = asking && plan.left && asks("atom-map", v, MAPS) ? { asking, left: plan.left } : undefined;
  const bonds = v.bonds === "same" ? "same" : "change";
  // (a mapped side as its rows and it name it: its entries' names or places - and its map, where every map is given; two of one name told apart by their places)
  const base = entries.map((e) => e.name ?? named(e));
  const nameOf = (i: number) => (base.filter((b) => b === base[i]).length > 1 ? `${base[i]} (${named(entries[i])})` : base[i]);
  const sideKey = (side: readonly number[], map: number | undefined) => `${side.map(nameOf).join(" + ")}${map != null ? `, map ${map + 1}` : ""}`;
  const kept: SetEntry[] = [];
  const asideWhy = new Map<number, string[]>();
  const why = (side: readonly number[], said: string) => side.forEach((i) => asideWhy.set(i, [...(asideWhy.get(i) ?? []), said]));
  plan.aside.forEach((a) => why([a.entry], a.why));
  const done: { map: number; changes: BondChangeRow[]; name: string }[] = [];
  const waiting = new Set<number[]>();
  // (every map of a side among others with one: a compound of its own, past them all)
  const past = entries.reduce((n, e) => Math.max(n, e.compound + 1), 0);
  const mappedSides = new Set<number[]>();
  let replaced = 0;
  let calc = 0;
  let partsOwn = 0;
  const matched = noneMatched();
  // (the first mapped of each compound's conformers, one for each reference numbered otherwise: what the others are numbered as)
  const firsts = new Map<number, NumberedAs[]>();
  plan.groups.forEach((g, k) => {
    const reference = g.reference.length === 1 ? references[g.reference[0]] : undefined;
    const asReference = reference && (!every || picks) ? { reference: k, entry: reference, order: orderedLike(reference), changes: [] } : undefined;
    const out = mapped?.[k] ?? mapOnto(g.reference.map((i) => moleculeOfEntry(references[i])), g.sides.map((side) => side.map((i) => moleculeOfEntry(entries[i]))), { bonds, every });
    for (const n of out.notMapped) why(g.sides[n.product], n.map != null && every ? `map ${n.map + 1}: ${n.reason}` : n.reason);
    const maps = new Map<number[], number>();
    // (each map a side goes on by, which of several it is, and how many the side has: every one that was made, or as was answered)
    const taken = !picks
      ? out.mapped.map((m) => ({ m, side: g.sides[m.product], is: every ? m.map : undefined, many: every, text: undefined, chosen: undefined }))
      : g.sides.flatMap((side, product) => {
          const mine = out.mapped.filter((m) => m.product === product);
          const now: MapsNow = mapsAsked(mine, side.map((i) => entries[i]), g.reference.map((i) => references[i]), picks.asking, picks.left);
          if ("waits" in now) waiting.add(side);
          if ("why" in now) why(side, now.why);
          return "maps" in now ? now.maps.map(({ m, is, text }) => ({ m, side, is, many: now.maps.length > 1, text, chosen: now.chosen })) : [];
        });
    for (const { m, side, is, many, text, chosen } of taken) {
      const first = entries[side[0]];
      // (one entry, as it was; several, as one entry - its parts' own values none of its)
      const whole = side.length === 1 ? entryOfSet(first, String(side[0])) : combinedOf(side.map((i) => entries[i]));
      if ("failed" in whole) {
        why(side, whole.failed);
        continue;
      }
      const r = renumberedEntry(whole, m.order, `${side.join("+")}:${m.map}`);
      if ("failed" in r) {
        why(side, `${is != null ? `map ${is + 1}: ` : ""}${r.failed}`);
        continue;
      }
      // (several entries as one: in the places the map set them in, side by side)
      const placed = side.length === 1 ? r : { ...r, geometry: { kind: "3d" as const, xyz: m.molecule.atoms.flatMap((a) => [a.x, a.y, a.z]) } };
      // (its own place - every map of it, where every one is given, numbered on in its compound)
      const number = many ? (maps.get(side) ?? 0) + 1 : first.number;
      let e = setEntryOfEntry(placed, { compound: !many ? first.compound : picks ? past + side[0] : side[0], number }, side.length === 1 ? first : undefined);
      if (!e) continue;
      // (a map is of one geometry, its equivalent atoms where it put them there. Those of a species' conformers are frames of one
      //  molecule: the first of them as the reference has them, where no bond changes, and each other as the first - a CH2's
      //  hydrogens, a ring's faces, the hydrogen a reaction moves - lib/chem/atomOrder)
      // (asked which map: as one of them whose map makes the same reaction alone - and one chosen that is the first, as the card
      //  numbered it)
      const frames = holds === "conformers" && !many ? (firsts.get(first.compound) ?? []) : null;
      const mine = entryPlaced(e);
      const before = frames?.find((f) => f.text === text && (f.reference === k || inOneOrder(entryPlaced(f.entry), mine)));
      const as = before ?? (m.changes.length || many ? undefined : asReference);
      const again = as?.order(mine);
      if (before && again && "why" in again) {
        why(side, `Its atoms and those of its compound's first conformer mapped: which is which is not certain, ${again.why}`);
        continue;
      }
      const other = again && "order" in again && again.order.some((j, at) => j !== at) ? again.order : null;
      const order = other ? other.map((j) => m.order[j]) : m.order;
      if (again) countMatched(matched, again);
      if (other && side.length > 1) {
        const parts = entryRenumbered(e, other, as!.entry);
        if ("entry" in parts) e = parts.entry;
      }
      const changes = other ? as!.changes : m.changes;
      maps.set(side, number);
      mappedSides.add(side);
      done.push({ map: is ?? 0, changes, name: sideKey(side, is) });
      const moved = order.some((j, at) => j !== at);
      let held = e;
      if (side.length === 1 && !moved) held = { ...first, compound: e.compound, number: e.number };
      if (side.length === 1 && moved) {
        // (renumbered, all it held is its geometry's, whatever its numbering: carried, what names atoms by number renumbered with
        //  it - so that it stays alike with its compound's conformers not renumbered, its energy in their list - but the
        //  results that cannot be, and the files they were read from: ./renumbered)
        const now = entryRenumbered(first, order, other ? as!.entry : undefined);
        if ("entry" in now) {
          held = { ...now.entry, compound: e.compound, number: e.number };
          if (now.leftBehind) calc++;
        }
      }
      if (side.length > 1 && side.some((i) => entries[i].energy != null || entries[i].calc || Object.keys(entries[i].properties ?? {}).length)) partsOwn++;
      if (side.length === 1 && first.properties?.[MAPPED_ENTRY]) replaced++;
      // (numbered anew - its atoms in another order, or several made one: said in a label that rides on, each such map after the
      //  last, so that a restraint made in the numbering it had is never held on what are now other atoms - lib/steps NUMBERING)
      if (moved || side.length > 1) held = numberedAnew(held, first, g.reference.map((i) => references[i]));
      if (frames && !before) firsts.set(first.compound, [...frames, { reference: k, entry: held, order: orderedLike(held), changes, ...(text != null ? { text } : {}) }]);
      const matchedWith = plan.chosen.get(side);
      if (matchedWith) held = matchChosen(held, references[matchedWith.onto], matchedWith.by);
      if (chosen) held = withSaid(held, MAP_CHOSEN, `map ${is! + 1} of ${chosen.of}, ${chosen.by}`);
      kept.push(withSaid(held, MAPPED_ENTRY, sideKey(side, is)));
    }
  });
  // (a side of which no map went through, aside with why - each map's that did not, said on it - each entry of it as it came)
  const allSides = plan.groups.flatMap((g) => g.sides);
  const unmapped = allSides.filter((side) => !mappedSides.has(side) && !waiting.has(side)).flat();
  const asideEntries = [...new Set([...plan.aside.map((a) => a.entry), ...unmapped])].sort((p, q) => p - q);
  const aside = asideEntries.map((i) => withSaid(entries[i], SET_ASIDE, (asideWhy.get(i) ?? []).join(" ")));
  const changes = bondChangesTable(done, (d) => d.name);
  const sides = plan.sides - waiting.size;
  const waits = plan.waits + waiting.size;
  const line = [`${mappedSides.size} of ${sides} mapped`];
  if (sides > mappedSides.size) line.push(`${sides - mappedSides.size} not mapped`);
  if (waits) line.push(`${waits} to answer`);
  if (calc) line.push(`part of ${calc === 1 ? "its calculation" : "their calculations"} not carried`);
  if (partsOwn) line.push("the parts' own values not carried");
  line.push(...matchedSaid(matched));
  const apart = holds === "conformers" ? bondedAlike(kept) : { entries: kept, more: 0 };
  if (apart.more) line.push(`${plural(apart.more, "compound")} more, for maps that bond or number the atoms otherwise`);
  if (replaced) line.push(`the ${MAPPED_ENTRY} ${replaced === 1 ? "an entry" : `${replaced} entries`} carried replaced`);
  return { ok: true, holds, kept: apart.entries, aside, said: line.join(", "), tables: { changes }, ...(plan.left ? { left: plan.left } : {}) };
}
/** What a conformer's atoms are numbered as: an entry - a reference, or one mapped onto it - how another's are matched with its, and the bonds its map changed. */
type NumberedAs = { reference: number; entry: SetEntry; order: ReturnType<typeof orderedLike>; changes: BondChangeRow[]; text?: string };
/**
 * The entries of a conformer set, a compound's those whose atoms are in one
 * order and bonded alike (lib/chem/atomOrder `inOneOrder`) - the frames of
 * one molecule, which has one list of atoms and one of bonds: the others of
 * a compound - every map of one entry, each with bonds of its own; two
 * conformers mapped onto two references numbered otherwise - compounds after
 * the last, as many as they are of `more`.
 */
function bondedAlike(entries: readonly SetEntry[]): { entries: SetEntry[]; more: number } {
  const groups = new Map<number, { compound: number; first: Placed }[]>();
  const last = entries.reduce((n, e) => Math.max(n, e.compound), -1);
  let more = 0;
  const out = entries.map((e) => {
    const alike = groups.get(e.compound) ?? [];
    const mine = entryPlaced(e);
    const found = alike.find((g) => inOneOrder(g.first, mine));
    const compound = found?.compound ?? (alike.length ? last + ++more : e.compound);
    if (!found) groups.set(e.compound, [...alike, { compound, first: mine }]);
    return compound === e.compound ? e : { ...e, compound };
  });
  return { entries: out, more };
}
/**
 * Several step's entries as one entry record, their atoms one after another
 * (lib/steps `combined`), or why not - with none of its parts' values: the
 * side is then placed where the map sets it, where a measure carried would
 * be of places it no longer has.
 */
function combinedOf(parts: readonly SetEntry[]): Entry | { failed: string } {
  const out = combined(
    parts.map((e, i) => {
      const { group: _g, number: _n, state: _s, ...properties } = entryOfSet(e, String(i)).properties;
      return { ...entryOfSet(e, String(i)), properties };
    }),
    "side",
  );
  return "failed" in out ? out : { ...out.entry, properties: {} };
}
/**
 * *Displace* (lib/steps `displacedEntry`): each entry's geometry moved
 * along its imaginary vibration - the most negative of several, said - or
 * the one chosen, by the amplitude: the atom moving most by exactly that,
 * the rest in proportion. What it carried rides along, each value saying
 * the geometry it was worked out at; its energy and calculation, of that
 * geometry, are not its own any more. One not finished - its calculation
 * failed, or did not converge - is set aside as not finished: its
 * vibrations are no ground to move it on. One with no vibrations to move
 * along, no imaginary one, or no such vibration, is set aside with why. A
 * conformer set's are counted as frames.
 */
export function displacedSet(entries: readonly SetEntry[], holds: Holds3D, o: { amplitude: number; vibration: "imaginary" | number }): Outcome3D {
  const kept: SetEntry[] = [];
  const aside: SetEntry[] = [];
  const notes = new Set<string>();
  entries.forEach((e, i) => {
    if (entryState(e) !== FINISHED) {
      aside.push(withSaid(e, SET_ASIDE, `not finished: ${entryState(e)}`));
      return;
    }
    const r = displacedEntry(entryOfSet(e, String(i)), o, String(i));
    if ("failed" in r) {
      aside.push(withSaid(e, SET_ASIDE, r.failed));
      return;
    }
    if (r.said) notes.add(r.said);
    const made = setEntryOfEntry(r.entry, { compound: e.compound, number: e.number }, e);
    if (made) kept.push({ ...made, ...NEW_GEOMETRY });
  });
  const line = [`${holds === "conformers" ? plural(kept.length, "frame") : plural(kept.length, "entry", "entries")} displaced`];
  if (aside.length) line.push(`${aside.length} not displaced`);
  return { ok: true, holds, kept, aside, said: [line.join(" \u00b7 "), ...notes].join(". ") };
}
/**
 * *Mode on atoms* (lib/steps `modeOnAtomsEntry`): on each entry, where its
 * lowest vibration ranks the reacting atoms - the window, each one's rank,
 * and how many fall outside it - for a Filter to choose on; every entry
 * kept. The atoms typed, the same for all; or from the table wired into
 * Atoms, read as its columns count them (`atomsOfRows`) - the rows of bonds
 * formed or broken (an Atom map's *Change*), or every row - on every entry,
 * or those whose value in the column named is the entry's value of the
 * property of that name. Mode on atoms' own names an entry carried
 * already are replaced, and said.
 */
export function modeOnAtomsSet(
  entries: readonly SetEntry[],
  holds: Holds3D,
  o: { reach: number; atoms?: number[]; table?: Table | null; which?: "made" | "every"; rows?: string },
): Outcome3D {
  let each: (e: SetEntry) => number[];
  if (o.atoms) each = () => o.atoms!;
  else {
    if (!o.table) return { ok: false, said: "Nothing comes into Atoms" };
    const read = atomsOfRows(o.table);
    if ("why" in read) return { ok: false, said: read.why };
    const change = o.table.columns.findIndex((c) => c.name === CHANGE);
    if (o.which !== "every" && change < 0) return { ok: false, said: `The table has no column ${CHANGE} to tell bonds formed or broken by` };
    const made = new Set([CHANGE_WORDS.formed, CHANGE_WORDS.broken]);
    const name = (o.rows ?? "").trim();
    const column = name ? o.table.columns.findIndex((c) => c.name === name) : -1;
    if (name && column < 0) return { ok: false, said: `The table has no column ${name}` };
    const rows = o.table.rows;
    const on = nameAmong(name, entries);
    if ("why" in on) return { ok: false, said: on.why };
    each = (e) => {
      const value = e.properties?.[on.name]?.value;
      return read.rows.flatMap((atoms, k) =>
        (o.which === "every" || made.has(String(rows[k][change]))) && (!name || (value != null && String(rows[k][column]) === String(value))) ? atoms : [],
      );
    };
  }
  const notes = new Set<string>();
  let replaced = 0;
  let outside = 0;
  let notWorked = 0;
  const made = entries.map((e, i) => {
    if (MODE_NAMES.some((k) => e.properties?.[k])) replaced++;
    const r = modeOnAtomsEntry(entryOfSet(e, String(i)), each(e), o.reach);
    if (r.said) notes.add(r.said);
    if (r.outside?.length) outside++;
    if (!r.outside) notWorked++;
    return r.entry;
  });
  const line = [`${plural(entries.length, "entry", "entries")}, ${outside} with reacting atoms outside the window`];
  if (notWorked) line.push(`${notWorked} not worked out`);
  if (replaced) line.push(`the mode's values ${replaced === 1 ? "an entry" : `${replaced} entries`} carried replaced`);
  return { ok: true, holds, kept: backEach(entries, made), aside: [], said: [line.join(" · "), ...notes].join(". ") };
}
/** How far apart the two sides' entries per compound may be, as a share of their sum, for both to pass (`fewerSideSet`): a quarter, as ConfoTS's own rule has it. */
export const FEWER_SIDE_SHARE = 0.25;
/**
 * *Pass the side with fewer* (docs/WORKFLOWS.md): of two sets, *First* and *Second*, which pass on - *First*'s out of its first exit,
 * *Second*'s out of its second, each as it came or not at all. `pass` "auto" compares their entries per compound (each a species'
 * conformers): within `FEWER_SIDE_SHARE` of their sum, both pass; else only the side with fewer - the rule ConfoTS's own code takes to
 * choose which way its reaction paths run (confots_step1.py, its `path_flag` left "auto"), from the side with fewer conformers kept.
 * "both", "first" and "second" pass those whatever the counts. Its line says both sides' entries per compound and what passed.
 *
 * A side nothing came into is not counted: the other passes, unless the step is set to pass the empty side alone, and its line says
 * which came in empty ("Nothing came into Second: only First passed"). ConfoTS's own code has no such case: it counts each side's
 * conformers per species, and a side of none is nothing it can divide by. Nothing passing at all - both sides empty, or the side
 * it is set to pass - fails, saying so: every step after it would have nothing to work on, and a run that goes no further never
 * reads as done.
 */
export function fewerSideSet(first: readonly SetEntry[], second: readonly SetEntry[], holds: Holds3D, pass: "auto" | "both" | "first" | "second"): Outcome3D {
  if (!first.length && !second.length) return { ok: false, said: "Nothing came into First or Second: nothing passed" };
  if (!first.length || !second.length) {
    const [none, some] = first.length ? (["Second", "First"] as const) : (["First", "Second"] as const);
    if (pass === none.toLowerCase()) return { ok: false, said: `Nothing came into ${none}, the side it is set to pass: nothing passed` };
    return { ok: true, holds, kept: [...first], aside: [...second], said: `Nothing came into ${none}: only ${some} passed` };
  }
  const perCompound = (es: readonly SetEntry[]) => es.length / new Set(es.map((e) => e.compound)).size;
  const [a, b] = [perCompound(first), perCompound(second)];
  const which: "both" | "first" | "second" = pass !== "auto" ? pass : Math.abs(a - b) / (a + b) < FEWER_SIDE_SHARE ? "both" : a < b ? "first" : "second";
  // (a whole count shows as an integer; one that is not whole, as a conformer count over compounds of unlike numbers can be, keeps one decimal)
  const shown = (n: number) => String(Math.round(n * 10) / 10);
  const passed = which === "both" ? "both passed" : which === "first" ? "only First passed" : "only Second passed";
  return {
    ok: true,
    holds,
    kept: which === "second" ? [] : [...first],
    aside: which === "first" ? [] : [...second],
    said: `First ${shown(a)}, Second ${shown(b)} per compound: ${passed}`,
  };
}
