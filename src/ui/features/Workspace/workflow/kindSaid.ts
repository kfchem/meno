/**
 * What a step says of itself, in its card's words (docs/WORKFLOWS.md, *Kinds of step*): how it does its work, in a line, from its options'
 * values, and what it still needs of them before it can run - each kind's own words where Meno does it - with the reading of what is typed
 * into them, which its run reads the same way. What a kind is - what it takes and gives, its name, its options - is in `kinds`, which a page
 * keeps, copies and saves a step by; this is asked for by what draws steps and what runs them alone.
 */
import { stereoisomersHow } from "./stereoisomers";
import { deltaOf, levelsTyped, propertiesTyped } from "../../../../lib/energyDiagram";
import { numberText } from "../../../../lib/calc/results";
import { shownOptions, type Option, type OptionValues } from "../../../../lib/options";
import { boundSaid, type Bound } from "../../../../lib/boundOptions";
import { repeatHow, repeatNeeds } from "./repeat";
import type { StepKind } from "../../../../lib/plugins/steps";
import { keptNames, takeFramesHow, type Which } from "./takeFrames";
import { joinHow, joinNeeds } from "./joinStep";
import { barrierHow, barrierNeeds } from "./barrierStep";
import { addHow, addNeeds, numberHow, numberNeeds } from "./addStep";
import { ensembleHow, ensembleNeeds } from "./ensembleStep";
import { conditionsIn, conditionsText, filterNeeds, settled } from "../../../../lib/nodes/filter";
import type { Named } from "../../../../lib/nodes/names";
import { tagNeeds } from "../../../../lib/nodes/tag";
import { measurementName, measurementsTyped } from "../../../../lib/steps/measure";
import { atomsFromOne } from "../../../../lib/steps/compareBonding";
import { BOND_REACH, REACH_FLOOR } from "../../../../utils/structureParsers";
import { speciesNeeds, speciesTyped } from "../../../../lib/steps/species";
import { angleIn, type RestraintsAsked } from "../../../../lib/steps/restraints";
import { DISTANCE_STRENGTH, TORSION_STEP } from "../../../../lib/steps/restraintStrengths";
import { readLists } from "./enumerate";
import { NO_POSITIONS, readGroups } from "./substituents";
import { positionIds } from "./positions";
import { kindInfo, optionsOf } from "./kinds";

/** What an energy window given none needs, on its card and on its line alike. */
export const WINDOW_NEEDED = "Give the window, in kcal/mol";

/** A number typed on a card, above 0, or why it is not one; null where nothing is typed. */
function aboveZero(text: string, what: string): number | { why: string } | null {
  const t = text.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 && /^[0-9.eE+-]+$/.test(t) ? n : { why: `${what} must be a number above 0` };
}

/** *Restraints*' options as read from its card: what it holds, and the property each row names its molecule by - or why they do not read (its run refuses the same). */
export function restraintsTyped(v: OptionValues): { asked: RestraintsAsked; on: string } | { why: string } {
  const on = String(v.on ?? "").trim();
  if (!on) return { why: "Name the property each row is for (an ID a Tag wrote)" };
  const coordination = v.coordination !== false;
  const factor = aboveZero(String(v.factor ?? ""), "The factor");
  if (coordination && factor == null) return { why: "Set the factor" };
  if (factor && typeof factor === "object") return { why: factor.why };
  const typed = String(v.distances ?? "").trim() ? measurementsTyped(String(v.distances)) : { atoms: [] };
  if ("why" in typed) return { why: typed.why };
  const pair = typed.atoms.find((a) => a.length !== 2);
  if (pair) return { why: `"${pair.map((a) => a + 1).join("-")}" is not a pair of atoms` };
  const fixed = atomsFromOne(String(v.fixed ?? ""));
  if ("why" in fixed) return { why: fixed.why };
  if (!coordination && !typed.atoms.length && !fixed.length) return { why: "Nothing to hold yet" };
  const strength = aboveZero(String(v.strength ?? DISTANCE_STRENGTH), "The strength");
  if ((coordination || typed.atoms.length) && strength == null) return { why: "Set the strength" };
  if (strength && typeof strength === "object") return { why: strength.why };
  return {
    on,
    asked: {
      ...(coordination ? { coordination: factor as number } : {}),
      ...(typed.atoms.length ? { distances: typed.atoms.map((a) => [a[0], a[1]] as const) } : {}),
      ...(fixed.length ? { fixed } : {}),
      ...(typeof strength === "number" ? { strength } : {}),
    },
  };
}

/** What a Restraints step still needs of its options: as its run would refuse them. */
export function restraintsNeeds(v: OptionValues): string | undefined {
  const typed = restraintsTyped(v);
  return "why" in typed ? typed.why : undefined;
}

/** A Restraints step's line: what it holds, and how strongly. */
export function restraintsHow(v: OptionValues): string {
  const typed = restraintsTyped(v);
  if ("why" in typed) return typed.why;
  const { coordination, distances, fixed, strength } = typed.asked;
  const said = [
    coordination != null ? `Coordination bonds at ${coordination} \u00d7 van der Waals (Alvarez 2013)` : "",
    distances?.length ? `${distances.length} ${distances.length === 1 ? "pair" : "pairs"} at their distance` : "",
    fixed?.length ? `${fixed.length} ${fixed.length === 1 ? "atom" : "atoms"} fixed` : "",
  ].filter(Boolean);
  // (the strength where it is not the default: what was chosen, said - and what each row is for)
  return `${said.join("; ")}${strength != null && strength !== DISTANCE_STRENGTH ? `; ${strength} kcal/mol/\u00c5\u00b2` : ""}; for each ${typed.on}`;
}

/** The torsions typed on a Torsion restraints card, one to a line, each four different atoms from 1 (as 0), or why a line does not read. */
export function torsionsTyped(text: string): { torsions: number[][] } | { why: string } {
  const torsions: number[][] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const atoms = line.split(/\s*[-,\s]\s*/).map((a) => (/^[0-9]+$/.test(a) ? Number(a) - 1 : NaN));
    if (atoms.length !== 4 || atoms.some((a) => !(a >= 0)) || new Set(atoms).size !== 4) return { why: `"${line}" is not four different atoms from 1` };
    torsions.push(atoms);
  }
  return { torsions };
}

/** A Torsion restraints step's options as read from its card: what it makes - typed torsions and their angle, or those from the reference - how each is held, and the property each row names its molecule by; or why they do not read. */
export function torsionsRead(v: OptionValues, bound?: Bound): { on: string; hold: TorsionHoldRead } & ({ typed: number[][]; target: number } | { from: "trans" | "own"; property?: string }) | { why: string } {
  const on = String(v.on ?? "").trim();
  if (!on) return { why: "Name the property each row is for (an ID a Tag wrote)" };
  let hold: TorsionHoldRead = { exact: true };
  // (its strength taken from a property, entry by entry: read at its run, each entry's own - lib/boundOptions)
  if (v.hold !== "exact" && bound?.strength) hold = { strengthFrom: bound.strength };
  else if (v.hold !== "exact") {
    const k = aboveZero(String(v.strength ?? TORSION_STEP), "The strength");
    if (k == null) return { why: "Set the strength" };
    if (typeof k === "object") return k;
    hold = { strength: k };
  }
  if (v.torsions === "reference") {
    if (v.reference === "property" && !String(v.property ?? "").trim()) return { why: "Name the property to pair them on" };
    return { on, hold, from: v.at === "own" ? "own" : "trans", ...(v.reference === "property" ? { property: String(v.property).trim() } : {}) };
  }
  const typed = torsionsTyped(String(v.atoms ?? ""));
  if ("why" in typed) return typed;
  if (!typed.torsions.length) return { why: "Type the torsions, four atoms to a line" };
  const t = String(v.target ?? "").trim();
  const target = Number(t);
  if (!t) return { why: "Set the angle to hold them at" };
  if (!Number.isFinite(target) || !/^[0-9.eE+-]+$/.test(t)) return { why: "The angle must be a number, in degrees" };
  return { on, hold, typed: typed.torsions, target };
}

/** How a Torsion restraints step holds each torsion, as its card reads: by a strength, exactly, or by the strength each entry's property gives. */
export type TorsionHoldRead = { strength: number } | { exact: true } | { strengthFrom: string };

/** What a Torsion restraints step still needs of its options. */
export function torsionsNeeds(v: OptionValues, bound?: Bound): string | undefined {
  const r = torsionsRead(v, bound);
  return "why" in r ? r.why : undefined;
}

/** A Torsion restraints step's line: what it holds, at what, how, and what each row is for. */
export function torsionsHow(v: OptionValues, bound?: Bound): string {
  const r = torsionsRead(v, bound);
  if ("why" in r) return r.why;
  const how = "exact" in r.hold ? "exactly" : `${"strengthFrom" in r.hold ? boundSaid(r.hold.strengthFrom) : r.hold.strength} kcal/mol/rad\u00b2`;
  const what =
    "typed" in r
      ? `${r.typed.length} ${r.typed.length === 1 ? "torsion" : "torsions"} at ${angleIn(r.target)}\u00b0`
      : `unlike the reference: ${r.from === "trans" ? "trans there and cis here, at 180\u00b0" : "at its own angle"}${r.property ? `, matched on ${r.property}` : ""}`;
  return `${what}, ${how}; for each ${r.on}`;
}

/** What a Compare torsions step still needs of its options. */
export function compareTorsionsNeeds(v: OptionValues): string | undefined {
  return v.reference === "property" && !String(v.property ?? "").trim() ? "Name the property to pair them on" : undefined;
}

/** A Compare torsions step's line: what it counts, and by what rule (Klyne and Prelog's). */
export function compareTorsionsHow(v: OptionValues): string {
  const needs = compareTorsionsNeeds(v);
  if (needs) return needs;
  // (matched, said first and the rest in fewer words: its card, shut, has four lines, and the name is as long as the chemist made it)
  if (v.reference === "property") return `matched on ${String(v.property).trim()} \u00b7 trans there, cis here \u00b7 trans: over 90\u00b0 (Klyne\u2013Prelog)`;
  return "trans in the reference, cis here \u00b7 trans: more than 90\u00b0 either way (Klyne\u2013Prelog)";
}

/** What an Atom map step still needs of its options. */
export function atomMapNeeds(v: OptionValues): string | undefined {
  const side = (x: unknown) => x === "each" || x === "together";
  if (!side(v.moleculesAre)) return "Choose how the molecules are taken";
  if (!side(v.referenceIs)) return "Choose how the reference is taken";
  if (v.reference === "property" && !String(v.property ?? "").trim()) return "Name the property to pair them on";
  if (v.bonds !== "change" && v.bonds !== "same") return "Choose whether bonds may change";
  return undefined;
}

/** An Atom map step's line: what was chosen - an input taken as one side, whether bonds may change, every map, the property matched on - an input taken each its own, and the defaults, unsaid. */
export function atomMapHow(v: OptionValues): string {
  const needs = atomMapNeeds(v);
  if (needs) return needs;
  // (an input taken each its own, the plain reading, unsaid - one taken as one side said; whether bonds may change, always)
  return [
    // (matched on a property, together is one side for each value of it)
    ...(v.moleculesAre === "together" ? [`molecules as one side${v.reference === "property" ? ` per ${String(v.property).trim()}` : ""}`] : []),
    ...(v.referenceIs === "together" ? [`reference as one side${v.reference === "property" ? ` per ${String(v.property).trim()}` : ""}`] : []),
    v.bonds === "same" ? "bonds stay the same" : "bonds may change",
    ...(v.maps === "every" ? ["every map"] : v.maps === "ask" ? ["asks which map"] : []),
    ...(v.reference === "order" ? ["in order"] : []),
    ...(v.reference === "property" ? [`matched on ${String(v.property).trim()}`] : []),
  ].join(", ");
}

/** *Displace*'s options as read: its amplitude (Å, not 0), and the vibration (from 0) where one is chosen by number - or what it still needs. */
export function displaceRead(v: OptionValues): { amplitude: number; vibration: "imaginary" | number } | { why: string } {
  const amplitude = Number(v.amplitude ?? 0);
  if (!Number.isFinite(amplitude) || amplitude === 0) return { why: "Give the amplitude" };
  if (v.vibration !== "number") return { amplitude, vibration: "imaginary" };
  const n = Number(v.number ?? 1);
  if (!Number.isInteger(n) || n < 1) return { why: `${n} is no vibration's number, from 1` };
  return { amplitude, vibration: n - 1 };
}
const displaceNeeds = (v: OptionValues): string | undefined => {
  const r = displaceRead(v);
  return "why" in r ? r.why : undefined;
};
/** *Displace*'s card line: its amplitude, and the vibration where it is not the imaginary one. */
function displaceHow(v: OptionValues): string {
  const r = displaceRead(v);
  if ("why" in r) return r.why;
  return `${r.amplitude} \u00c5${r.vibration === "imaginary" ? "" : ` along vibration ${r.vibration + 1}`}`;
}

/** What an Enumerate with no lists says: on its card, as how it works and where it would say *Ready*. */
const NO_LISTS = "No lists yet";

/**
 * What an Enumerate step still needs of its options before it can run - as
 * its run would say it, of its options alone (its template is its input's,
 * looked at as it runs): by R groups, lists - and each read, no R listed
 * twice, none empty (enumerate `readLists`); by substituents, positions
 * chosen, and groups, each read (substituents `readGroups`). Nothing, where
 * its options are all there.
 */
export function enumerateNeeds(v: Record<string, string | number | boolean>): string | undefined {
  if (v.way === "substituents") {
    if (!positionIds(String(v.positions ?? "")).length) return NO_POSITIONS;
    return readGroups(String(v.groups ?? "")).problems[0];
  }
  const { lists, problems } = readLists(String(v.lists ?? ""));
  return lists.size ? problems[0] : NO_LISTS;
}

/** A level of an energy diagram by the name *Levels* shows it by, where it gives one (lib/energyDiagram `levelsTyped`); as it is named, else. */
function shownAs(levels: string, name: string): string {
  return levelsTyped(levels).find((l) => l?.of === name)?.as ?? name;
}

/** How a Species step does its work, in a line: what it sets, and what it leaves as each entry has it. */
export function speciesHow(charge: string, multiplicity: string): string {
  const needs = speciesNeeds(charge, multiplicity);
  const typed = speciesTyped(charge, multiplicity);
  if (needs != null || "why" in typed) return needs ?? "";
  const { charge: c, multiplicity: m } = typed.given;
  // (one left blank stays as each entry has it - the one its electrons take, where it was never given: lib/steps species)
  const said = [c != null ? `charge ${c > 0 ? `+${c}` : c}` : "its own charge", m != null ? `multiplicity ${m}` : "its own multiplicity"];
  return said.join(", ").replace(/^./, (x) => x.toUpperCase());
}

/** How a Measure step does its work, in a line: its measurements as typed, or why they do not read. */
export function measureHow(text: string): string {
  const typed = measurementsTyped(text);
  return "why" in typed ? typed.why : typed.atoms.map(measurementName).join(", ");
}

/** How a Filter step does its work, in a line: its conditions as read - by the names and units of what comes in, where that is known (`there`) - and whether all or any; or why they do not read, or that there are none. */
export function filterHow(text: string, match: "all" | "any", there?: Named, sometimes?: readonly string[]): string {
  const needs = filterNeeds(text, match);
  const read = conditionsIn(text, match);
  if (needs != null || "why" in read) return needs ?? "";
  const asked = there ? settled(read.conditions, there, sometimes) : read;
  return conditionsText(("why" in asked ? read : asked).conditions, match);
}

/** What a Rank step's run says where how many it keeps is none it can keep (lib/nodes/rank): said on its card first, never a number that is none. */
export const RANK_KEEP_NEEDED = "How many to keep must be a whole number, 1 or more";

/** What a Rank step still needs of its options: a property to rank by, and - within each value of one - which property; how many it keeps, a whole number from 1, where it holds one. */
export function rankNeeds(v: Record<string, string | number | boolean>): string | undefined {
  if (!String(v.property ?? "").trim()) return "Name the property to rank by";
  if (v.within === "each value" && !String(v.groupBy ?? "").trim()) return "Name the property whose values are the groups";
  if (v.keep !== undefined && !(Number.isInteger(Number(v.keep)) && Number(v.keep) >= 1)) return RANK_KEEP_NEEDED;
  return undefined;
}

/** How a Duplicates step does its work, in a line: only what is not its default - "compared within each product", "mirror images counted as one" - and nothing at all where all is (the card says "Duplicates"). */
export function duplicatesHow(v: Record<string, string | number | boolean>): string {
  const by = String(v.groupBy ?? "").trim();
  if (v.within === "each value" && !by) return "Name the property whose values are the groups";
  return [...(v.mirrors === "counted" ? ["mirror images counted as one"] : []), ...(v.within === "each value" ? [`compared within each ${by}`] : [])].join(" · ");
}

/** What an Energy window still needs before it can run: its window, the chemist's own; and the property, where its groups are a property's values. */
export function energyWindowNeeds(v: Record<string, string | number | boolean>): string | undefined {
  const window = Number(v.window);
  if (v.window === "" || !Number.isFinite(window) || window < 0) return WINDOW_NEEDED;
  return v.within === "each value" && !String(v.groupBy ?? "").trim() ? "Name the property whose values are the groups" : undefined;
}

/** How an Energy window does its work, in a line: "within 3 kcal/mol of each compound's lowest", "within 10 kcal/mol of each path's lowest" - which energy, G or E, its line says once it has run. */
export function energyWindowHow(v: Record<string, string | number | boolean>): string {
  const needs = energyWindowNeeds(v);
  if (needs) return needs;
  return `within ${Number(v.window)} kcal/mol of each ${v.within === "each value" ? String(v.groupBy).trim() : "compound"}'s lowest`;
}

/** How a Rank step does its work, in a line: "the lowest 1 by energy in each group" - or what it still needs. */
export function rankHow(v: Record<string, string | number | boolean>): string {
  const needs = rankNeeds(v);
  if (needs) return needs;
  const within = v.within === "all" ? "of all" : v.within === "each value" ? `in each ${String(v.groupBy).trim()}` : "in each group";
  return `the ${v.order === "highest first" ? "highest" : "lowest"} ${Number(v.keep)} by ${String(v.property).trim()} ${within}`;
}
/** What step `s` still needs of its options before it can run (`KindSaid.needs`), where Meno does it; nothing, where it can run as it is. */
export const needsOf = (s: { kind: StepKind; options?: Record<string, string | number | boolean>; bound?: Bound }): string | undefined => {
  return kindSaid(s.kind).needs?.(optionsOf(kindInfo(s.kind).options ?? [], s.options), s.bound);
};

/** What a step's line calls an option: its `brief`, else its label without what it says in brackets. */
export const briefOf = (o: Option) => o.brief ?? o.label.replace(/\s*\([^)]*\)/g, "").trim();

/** An option and its value `v` by name, in few words: what sets one run of a step apart from another ("New conformers within 10 kcal/mol", "Method: GFN2-xTB", "Solvent: off"). */
export function optionSaid(o: Option, v: string | number | boolean): string {
  const name = briefOf(o);
  if (o.type === "switch") return v ? name : `${name}: off`;
  if (o.type === "number") return typeof v === "number" ? (Number.isFinite(v) ? `${name} ${numberText(v)}${o.unit ? ` ${o.unit}` : ""}` : `${name}: none given`) : `${name} ${v}`;
  if (o.type === "choice") return `${name}: ${o.choices.find((c) => c.value === v)?.label.split(": ")[0] ?? v}`;
  return `${name}: ${String(v).trim().replace(/\s*\n\s*/g, "; ") || "none"}`;
}

/**
 * How a step does its work, in a line: each option that applies (`shownOptions`) - a number by its value with its unit, a
 * switch on by its label, a choice by its name and what is chosen ("Method: GFN2-xTB"), so that two choices alike never
 * read as one twice, by what its label has before a colon ("Lit: light and shadow as a renderer finds them", lit) -; several
 * choices with one value said once, the options after it ("Set aside: parts, radicals"), after the rest. One of none, a number
 * that sets nothing (its `unset`), a number not given yet and a `quiet` one that is as it is without being chosen - its
 * default, or what a choice made sets it to (a look's parts) - left out; or as `said` says it (a kind's `how`, where Meno
 * does it). Those of `apart` are left out: said beside it (runRows).
 */
export function howOf(
  options: readonly Option[],
  own: Record<string, string | number | boolean> | undefined,
  said?: KindSaid["how"],
  bound?: Bound,
  apart?: ReadonlySet<string>,
): string {
  const values = optionsOf(options, own);
  if (said) return said(values, bound);
  const applying = shownOptions(options, values);
  const unchosen = new Map(applying.map((o): [string, string | number | boolean] => [o.id, o.default]));
  for (const o of applying) if (o.type === "choice") for (const [id, v] of Object.entries(o.choices.find((c) => c.value === values[o.id])?.sets ?? {})) unchosen.set(id, v);
  const shown = applying.filter((o) => !apart?.has(o.id) && (!o.quiet || values[o.id] !== unchosen.get(o.id)));
  // (each choice's value as said, and how many choices say it)
  const chosen = (o: Option) => (o.type === "choice" && values[o.id] !== "none" ? (o.choices.find((c) => c.value === values[o.id])?.label.split(": ")[0] ?? String(values[o.id])) : null);
  const alike = new Map<string, Option[]>();
  for (const o of shown) {
    const c = chosen(o);
    if (c != null) alike.set(c, [...(alike.get(c) ?? []), o]);
  }
  const said2 = new Set<string>();
  // (several choices with one value said after the rest: a choice that differs is read first)
  const many = (o: Option) => {
    const c = chosen(o);
    return c != null && alike.get(c)!.length > 1;
  };
  return [...shown.filter((o) => !many(o)), ...shown.filter(many)]
    .flatMap((o) => {
      const v = values[o.id];
      // (one taken from a property: by the property's name, "= k", with its unit)
      const from = bound?.[o.id];
      if (from && (o.type === "number" || o.type === "text")) return [`${boundSaid(from)}${o.unit ? ` ${o.unit}` : ""}`];
      // (a number not given yet - none typed, its field emptied - says nothing: its card asks for it in its state's words)
      if (o.type === "number" && (typeof v === "number" ? !Number.isFinite(v) : !String(v).trim())) return [];
      if (o.type === "number") return o.unset !== undefined && v === o.unset ? [] : [`${typeof v === "number" ? numberText(v) : v}${o.unit ? ` ${o.unit}` : ""}`];
      if (o.type === "choice") {
        const c = chosen(o);
        if (c == null) return [];
        const all = alike.get(c)!;
        if (all.length < 2) return [`${briefOf(o)}: ${c}`];
        if (said2.has(c)) return [];
        said2.add(c);
        // (each name as a word in a list: "Radicals" as "radicals", "SMILES" as it is)
        const lowered = (t: string) => (/^[A-Z][a-z]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
        return [`${c}: ${all.map((x) => lowered(briefOf(x))).join(", ")}`];
      }
      if (o.type === "switch") return v ? [o.label] : [];
      return v ? [String(v)] : [];
    })
    .join(" · ");
}

/** What *Compare bonding*'s run says where its reach, or what it adds to the sum, is none it takes (workflow/structureSteps `comparedSet`): said on its card first, never a number that is none. */
export const REACH_REFUSED = "Bonded within must be from 1 to 2 times the sum of the covalent radii";
export const FLOOR_REFUSED = "At least over the sum must be from 0 to 1 \u00c5";

/** *Compare bonding*'s reach and what it adds to the sum, as its options hold them - each its default where it holds none. */
const reachOf = (v: OptionValues) => ({ reach: v.reach != null ? Number(v.reach) : BOND_REACH, floor: v.floor != null ? Number(v.floor) : REACH_FLOOR });

/** What *Compare bonding* still needs of its options before it can run: a property to pair on, or to write the match as; atoms that read; a reach and what it adds to the sum it takes. */
export function compareNeeds(v: OptionValues): string | undefined {
  if (v.reference === "property" && !String(v.property ?? "").trim()) return "Name the property to pair them on";
  if (v.reference !== "property" && !String(v.writes ?? "matches").trim()) return "Name the property the match is written as";
  const atoms = atomsFromOne(String(v.atoms ?? ""));
  if ("why" in atoms) return atoms.why;
  const { reach, floor } = reachOf(v);
  if (!(reach >= 1 && reach <= 2)) return REACH_REFUSED;
  return floor >= 0 && floor <= 1 ? undefined : FLOOR_REFUSED;
}

/**
 * *Compare bonding*'s line: what was chosen, defaults unsaid - matched on a
 * property, the match written under another name, a reach not the default,
 * R or S, E or Z and every centre by number, what is passed over; "against
 * each reference" where all is as it comes.
 */
export function compareHow(v: OptionValues): string {
  const needs = compareNeeds(v);
  if (needs) return needs;
  const writes = String(v.writes ?? "matches").trim();
  const { reach, floor } = reachOf(v);
  const atoms = String(v.atoms ?? "").trim();
  const elements = String(v.elements ?? "").trim();
  const said = [
    v.reference === "property" ? `matched on ${String(v.property).trim()}` : writes !== "matches" ? `the match as ${writes}` : "",
    reach !== BOND_REACH || floor !== REACH_FLOOR ? `bonded within ${reach} \u00d7 covalent radii${floor !== REACH_FLOOR ? `, at least +${floor} \u00c5` : ""}` : "",
    [v.rs ? "R or S" : "", v.ez ? "E or Z" : "", v.numbered ? "every centre by number" : ""].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1"),
    atoms ? `passing over atoms ${atoms}` : "",
    elements ? `passing over ${elements}` : "",
  ].filter(Boolean);
  return said.length ? said.join("; ") : "against each reference";
}

/** *Mode on atoms*'s options as read: its reach, and its atoms typed (from 0) where they are - or what it still needs. */
export function modeRead(v: OptionValues): { reach: number; atoms?: number[] } | { why: string } {
  const r = String(v.reach ?? "").trim();
  if (!r) return { why: "Give the reach" };
  if (!/^\d+$/.test(r)) return { why: `"${r}" is no reach: a whole number from 0` };
  if (v.from !== "typed") return { reach: Number(r) };
  const typed = String(v.atoms ?? "")
    .split(/[\s,]+/)
    .filter(Boolean);
  if (!typed.length) return { why: "No atoms yet" };
  const bad = typed.find((t) => !/^\d+$/.test(t) || Number(t) < 1);
  if (bad) return { why: `"${bad}" is no atom, from 1` };
  return { reach: Number(r), atoms: typed.map((t) => Number(t) - 1) };
}
const modeNeeds = (v: OptionValues): string | undefined => {
  const r = modeRead(v);
  return "why" in r ? r.why : undefined;
};
/** *Mode on atoms*'s card line: the reach, and what is not the default - atoms typed, every row, rows matched. */
function modeHow(v: OptionValues): string {
  const r = modeRead(v);
  if ("why" in r) return r.why;
  const from = v.from === "typed" ? `atoms ${String(v.atoms).trim()}` : [v.which === "every" ? "every row" : "", String(v.rows ?? "").trim() ? `rows by ${String(v.rows).trim()}` : ""].filter(Boolean).join(", ");
  return [`reach ${r.reach}`, from].filter(Boolean).join(", ");
}

/** What a kind says of itself, where Meno does it (`SAID`). */
export type KindSaid = {
  /** How it does its work, in a line, from its options' values - where Meno does it and says it its own way (howOf). */
  how?: (values: Record<string, string | number | boolean>, bound?: Bound) => string;
  /** What it still needs of its options before it can run, where it cannot as they are: said on its card where *Ready* would be (`needsOf`), as its run would refuse. */
  needs?: (values: Record<string, string | number | boolean>, bound?: Bound) => string | undefined;
};

/** What each kind says of itself, by its id: beside its record (kinds `KINDS`), and no part of it - a page that keeps a step asks for none of it. */
const SAID: { readonly [K in StepKind]?: KindSaid } = {
  "energy-window": {
    how: (v) => energyWindowHow(v),
    needs: (v) => energyWindowNeeds(v),
  },
  duplicates: {
    how: (v) => duplicatesHow(v),
    needs: (v) => (v.within === "each value" && !String(v.groupBy ?? "").trim() ? "Name the property whose values are the groups" : undefined),
  },
  filter: {
    how: (v) => filterHow(String(v.conditions ?? ""), v.match === "any" ? "any" : "all"),
    needs: (v) => filterNeeds(String(v.conditions ?? ""), v.match === "any" ? "any" : "all"),
  },
  rank: {
    how: (v) => rankHow(v),
    needs: (v) => rankNeeds(v),
  },
  "take-frames": {
    how: (v) => takeFramesHow((v.which as Which) ?? "highest", Number(v.either ?? 1), keptNames(String(v.keep ?? ""))),
  },
  choose: {
    how: (v) => (v.which === "number" ? `Number ${v.number}` : "Lowest in energy"),
  },
  stereoisomers: {
    how: stereoisomersHow,
  },
  enumerate: {
    how: (v) => {
      if (v.way === "substituents") {
        const positions = positionIds(String(v.positions ?? "")).length;
        const groups = String(v.groups ?? "").split(/\r?\n/).filter((l) => l.trim()).length;
        if (!positions) return "No positions yet";
        return `${positions} position${positions === 1 ? "" : "s"} \u00d7 ${groups} group${groups === 1 ? "" : "s"}, ${v.combine === "together" ? "together" : "one at a time"}`;
      }
      const { lists } = readLists(String(v.lists ?? ""));
      return lists.size ? [...lists].map(([n, o]) => `R${n} \u00b7 ${o.length}`).join(", ") : NO_LISTS;
    },
    needs: (v) => enumerateNeeds(v),
  },
  chart: {
    how: (v) => (v.x || v.y ? `${v.y || "the second column of numbers"} against ${v.x || "the first"}` : "The first two columns of numbers"),
  },
  "energy-diagram": {
    how: (v) =>
      [
        `${deltaOf(String(v.quantity || "energy"))}, relative to ${shownAs(String(v.levels ?? ""), String(v.reference ?? "")) || "the first"}`,
        ...(propertiesTyped(String(v.levelsBy ?? "")).length ? [`levels by ${propertiesTyped(String(v.levelsBy)).join(", ")}`] : []),
        ...(propertiesTyped(String(v.joinedBy ?? "")).length ? [`joined by ${propertiesTyped(String(v.joinedBy)).join(", ")}`] : []),
        ...(v.conformers === "every" ? ["every conformer"] : []),
      ].join(", "),
  },
  tag: {
    how: (v) => tagNeeds(String(v.name ?? "")) ?? `Each its own ${String(v.name).trim()}`,
    needs: (v) => tagNeeds(String(v.name ?? "")),
  },
  species: {
    how: (v) => speciesHow(String(v.charge ?? ""), String(v.multiplicity ?? "")),
    needs: (v) => speciesNeeds(String(v.charge ?? ""), String(v.multiplicity ?? "")),
  },
  combine: {
    how: () => "In the set's order, as one complex",
  },
  measure: {
    how: (v) =>
      v.from === "table"
        ? String(v.rows ?? "").trim()
          ? `atoms from the table, rows by ${String(v.rows).trim()}`
          : "atoms from the table"
        : measureHow(String(v.measurements ?? "")),
    needs: (v) => {
      if (v.from === "table") return undefined;
      const typed = measurementsTyped(String(v.measurements ?? ""));
      return "why" in typed ? typed.why : undefined;
    },
  },
  "mode-on-atoms": {
    how: (v) => modeHow(v),
    needs: (v) => modeNeeds(v),
  },
  merge: {
    how: (v) => (v.keep === "one" ? (String(v.property ?? "").trim() ? `First's, then Second's: one of each ${String(v.property).trim()}` : "Name the property to keep one of each") : "First's, then Second's: all \u00b7 several wires into one input do the same"),
    needs: (v) => (v.keep === "one" && !String(v.property ?? "").trim() ? "Name the property to keep one of each" : undefined),
  },
  "fewer-side": {
    how: (v) =>
      v.pass === "both" ? "Both pass" : v.pass === "first" ? "First only passes" : v.pass === "second" ? "Second only passes" : "Entries per compound: within a quarter of their sum, both pass; else the side with fewer",
  },
  rebond: {
    how: (v) => (v.pairs === "property" ? (String(v.property ?? "").trim() ? `Paired on ${String(v.property).trim()}` : "Name the property to pair them on") : "Each geometry with each bonding"),
    needs: (v) => (v.pairs === "property" && !String(v.property ?? "").trim() ? "Name the property to pair them on" : undefined),
  },
  "compare-bonding": {
    how: (v) => compareHow(v),
    needs: (v) => compareNeeds(v),
  },
  join: {
    how: (v) => joinHow(v),
    needs: (v) => joinNeeds(v),
  },
  barrier: {
    how: (v) => barrierHow(v),
    needs: (v) => barrierNeeds(v),
  },
  restraints: {
    how: (v) => restraintsHow(v),
    needs: (v) => restraintsNeeds(v),
  },
  "torsion-restraints": {
    how: (v, bound) => torsionsHow(v, bound),
    needs: (v, bound) => torsionsNeeds(v, bound),
  },
  "compare-torsions": {
    how: (v) => compareTorsionsHow(v),
    needs: (v) => compareTorsionsNeeds(v),
  },
  number: {
    how: (v) => numberHow(v),
    needs: (v) => numberNeeds(v),
  },
  add: {
    how: (v) => addHow(v),
    needs: (v) => addNeeds(v),
  },
  "atom-map": {
    how: (v) => atomMapHow(v),
    needs: (v) => atomMapNeeds(v),
  },
  displace: {
    how: (v) => displaceHow(v),
    needs: (v) => displaceNeeds(v),
  },
  ensemble: {
    how: (v) => ensembleHow(v),
    needs: (v) => ensembleNeeds(v),
  },
  repeat: {
    how: (v) => repeatHow(v),
    needs: (v) => repeatNeeds(v),
  },
};

/** What `kind` says of itself: nothing, where a plugin does it or it has no words of its own. */
export const kindSaid = (kind: StepKind): KindSaid => SAID[kind] ?? {};
