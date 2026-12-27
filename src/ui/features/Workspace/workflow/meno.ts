/**
 * The steps Meno does itself (docs/WORKFLOWS.md, *Who does a step*), on a
 * set's entries alone: *As conformers*, *Energy window*, *Duplicates*,
 * *Populations* and *Choose one* - written for Meno from the specification and the
 * published methods. Each takes the entries that came in and says which
 * it keeps, which it sets aside, and what it found; or why it could not.
 */
import { speciesOf as speciesBy } from "../../../../lib/io/writers";
import { stereoIdentity } from "../../../../lib/entry";
import { constitutionGroupKey, constitutionOf } from "../../../../lib/nodes/group";
import { identityAsked, identityKnown } from "../chem/identityOff";
import type { OptionValues } from "../../../../lib/options";
import { compoundLetter, drawnAsEntry, entryOfSet, recordOfSet, entryState, FINISHED, freeEnergyOf, imaginaryOf, madeFrom, MARKS_UNREAD, notWeighed, weighedOnce, STATE_FINISHED, numberedRecord, recordNumber, shadowedIn, unlikeMade, type DrawnEntry, type SetEntry } from "./entries";
import { structureInputOf } from "../chem/identityOf";
import { identity, type Identity } from "../../../../lib/chem/identity";
import { LetGo } from "../../../../lib/work/keptWorker";
import { conditionsIn, filter, type Condition } from "../../../../lib/nodes/filter";
import { alikeIn, entries as countEntries, PROPERTY, symmetryHeld, workedOutAs, workedOutDiffer } from "../../../../lib/nodes/base";
import { enumerated, type Enumerated } from "./enumerate";
import type { EnumerateAsked } from "./enumerateOff";
import { matchAsks, type Asking, type LeftAsked } from "./matchAsked";
import { combinedSet, comparedSet, displacedSet, measuredSet, fewerSideSet, mergedSet, atomMapSet, rebondedSet, restrainedSet, SET_ASIDE, speciesSet, taggedSet, comparedTorsionsSet, withSaid } from "./structureSteps";
import type { Table } from "../../../../lib/table";
import { positionIds, substituted } from "./substituents";
import { whyCounted } from "../../../../lib/whyCounted";
import { stateOfText } from "../../../../lib/chem/ligandsNotStated";
import { rankedSet, valueKeysOf } from "./valueSteps";
import { joinedSet } from "./joinStep";
import { barrierSet } from "./barrierStep";
import { asFirstInTurns, matchedSaid, noneMatched } from "./renumbered";
import { ensembleSet } from "./ensembleStep";
import type { StyleChoice } from "../../../../lib/chem/style";
import type { DrawnRecord, SeriesCore } from "../store/types";
import { displaceRead, kindInfo, optionsOf, WINDOW_NEEDED, type Holds3D, type StepKind } from "./kinds";
import { rmsd } from "../../../../lib/chem/rigidFit";
import { NEW_GEOMETRY } from "./copies";
import { entryWeights, weighedSaid, withSymmetry } from "./forms";
import { AlikeWhereTheyStand, cappedSaid, openSaid, SAME_CONFORMER, Sameness } from "./sameConformer";
import { MirrorImages } from "./mirrorImage";
import { least } from "../../../../lib/chem/lists";
import { inTurns, type Turns } from "../utils/inTurns";
import { drained } from "../../../../lib/turns";
import { boltzmann, type Formed } from "../../../../lib/boltzmann";
import { factor } from "../../../../lib/units";
import { imaginaryWords, levelOf, type CalcInfo } from "../../../../lib/calc/output";
import { numberText } from "../../../../lib/calc/results";
import { orderSaid } from "../../../../lib/chem/perception/graph";
import { FAILURE_WORDS } from "./failures";
import { convergedOf, heldWhy } from "./converged";

/** Kilocalories per mole in a hartree (Meno's units table). */
const KCAL_PER_HARTREE = factor("Eh", "kcal/mol");

/** What a step did: the entries it kept - with their shares, where it found them - and those it set aside, as a set that holds `holds`; or why it could not. */
export type Outcome = Outcome3D | DrawnOutcome;
/** What a step did on molecules in 3D (`Outcome`). */
export type Outcome3D =
  | { ok: true; holds: Holds3D; kept: SetEntry[]; aside: SetEntry[]; shares?: number[]; said: string; asideDrawn?: DrawnEntry[]; tables?: Readonly<Record<string, Table>>; /** What it asked, where it asks (workflow/matchAsked). */ left?: LeftAsked }
  | { ok: false; said: string };
/** What a step did on structures drawn: those it kept and those it set aside, each as drawn (`DrawnEntry`); or why it could not. */
export type DrawnOutcome = { ok: true; holds: "structures"; kept: DrawnEntry[]; aside: DrawnEntry[]; said: string; core?: SeriesCore } | { ok: false; said: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A molecule's calculation as far as its energies' level goes: its program, method, basis and solvation (run `energyLevels`). */
export type CalcLevel = Pick<CalcInfo, "program" | "method" | "basis" | "solvation">;

/** A Meno step of `kind` on `entries`, of a set that holds `holds`, with its options (over its kind's defaults) - and what their energies are, where it ranks by them (`energiesBy`), and each molecule's, by id, where it compares them across molecules (`energyLevels`). */
export function runMeno(kind: StepKind, entries: readonly SetEntry[], holds: Holds3D, own?: OptionValues, energiesBy?: string, levels?: ReadonlyMap<number, CalcLevel>): Outcome3D {
  if (!entries.length) return { ok: false, said: "Nothing came in" };
  const options = optionsOf(kindInfo(kind).options ?? [], own);
  switch (kind) {
    case "as-conformers":
      return asConformers(entries);
    case "energy-window":
      return options.within === "each value" ? energyWindowByValue(entries, holds, windowOf(options.window), String(options.groupBy ?? "")) : energyWindow(entries, windowOf(options.window), holds);
    case "duplicates":
      return drained(duplicates(entries, holds, mirrorsOf(options), never, options.within === "each value" ? String(options.groupBy ?? "") : undefined, levels));
    case "populations":
      return populations(entries, Number(options.temperature));
    case "choose":
      return chooseOne(entries, options.which === "number" ? Number(options.number) : null, energiesBy);
    case "filter":
      return filtered(entries, holds, String(options.conditions ?? ""), options.match === "any" ? "any" : "all");
    case "rank":
      return rankedSet(entries, holds, {
        property: String(options.property ?? ""),
        order: options.order === "highest first" ? "highest first" : "lowest first",
        keep: Number(options.keep),
        within: options.within === "all" ? "all" : options.within === "each value" ? "each value" : "each group",
        groupBy: String(options.groupBy ?? ""),
      });
    case "ensemble":
      return ensembleSet(entries, holds, options);
    case "tag":
      return taggedSet(entries, holds, String(options.name ?? ""));
    case "species":
      return speciesSet(entries, holds, String(options.charge ?? ""), String(options.multiplicity ?? ""));
    case "combine":
      return combinedSet(entries);
    case "measure":
      return measuredSet(entries, holds, String(options.measurements ?? ""));
    case "restraints":
      return restrainedSet(entries, holds, options);
    case "displace": {
      const r = displaceRead(options);
      return "why" in r ? { ok: false, said: r.why } : displacedSet(entries, holds, r);
    }
    default:
      return { ok: false, said: "Meno does not do this itself" };
  }
}

/** The kinds Meno does on two inputs, each a set's entries (workflow/structureSteps, workflow/joinStep): *Merge*, *Re-bond*, *Compare bonding*, *Compare torsions*, *Join*, *Atom map* and *Barrier*. */
export const PAIRED: readonly StepKind[] = ["merge", "fewer-side", "rebond", "compare-bonding", "compare-torsions", "join", "atom-map", "barrier"];

/** A Meno step of two inputs, `kind`, on what came into each - its first input's, `a`, and its second's, `b` - with its options (over its kind's defaults). */
export function runMenoPair(kind: StepKind, a: { entries: readonly SetEntry[]; holds: Holds3D }, b: { entries: readonly SetEntry[]; holds: Holds3D }, own?: OptionValues, asking?: Asking): Outcome3D {
  const o = optionsOf(kindInfo(kind).options ?? [], own);
  // (Merge of two sets, one of them empty: nothing of it to add - the other's entries, its line saying so; both empty, nothing to merge)
  if (kind === "merge" && !a.entries.length !== !b.entries.length) {
    const out = mergedSet(a.entries, b.entries, a.entries.length ? a.holds : b.holds, o.keep === "one" ? "one" : "all", String(o.property ?? ""));
    return out.ok ? { ...out, said: `${out.said} · nothing came from ${a.entries.length ? "Second" : "First"}` } : out;
  }
  // (Pass the side with fewer, a side empty or both: it says itself what passes - the other side, where it is to pass - and fails where nothing does)
  if (kind === "fewer-side") return fewerSideSet(a.entries, b.entries, a.entries.length ? a.holds : b.holds, o.pass === "both" || o.pass === "first" || o.pass === "second" ? o.pass : "auto");
  if (!a.entries.length) return { ok: false, said: "Nothing came into its first input" };
  if (!b.entries.length) return { ok: false, said: "Nothing came into its second input" };
  switch (kind) {
    case "merge":
      return mergedSet(a.entries, b.entries, a.holds, o.keep === "one" ? "one" : "all", String(o.property ?? ""));
    case "rebond":
      return rebondedSet(a.entries, b.entries, a.holds, o.pairs === "property" ? "property" : "each", String(o.property ?? ""), asking);
    case "compare-bonding":
      return comparedSet(a.entries, b.entries, a.holds, {
        reference: o.reference === "property" ? "property" : "each",
        property: String(o.property ?? ""),
        writes: String(o.writes ?? ""),
        from: String(o.from ?? ""),
        rs: o.rs === true,
        ez: o.ez === true,
        numbered: o.numbered === true,
        atoms: String(o.atoms ?? ""),
        elements: String(o.elements ?? ""),
        reach: Number(o.reach),
        floor: Number(o.floor),
      }, asking);
    case "join":
      return joinedSet(a.entries, b.entries, a.holds, String(o.on ?? ""), String(o.carry ?? ""));
    case "barrier":
      return barrierSet(a.entries, b.entries, a.holds, {
        energy: o.energy === "E" ? "E" : "G",
        free: String(o.free ?? ""),
        pairs: o.pairs === "each" ? "each" : o.pairs === "property" ? "property" : "order",
        property: String(o.property ?? ""),
        symmetry: o.symmetry === "left-out" ? "left-out" : "as-read",
      }, matchAsks(asking));
    case "compare-torsions":
      return comparedTorsionsSet(a.entries, b.entries, a.holds, o, asking);
    case "atom-map":
      return atomMapSet(a.entries, b.entries, a.holds, o, undefined, asking);
    default:
      return { ok: false, said: "Meno does not do this itself on two inputs" };
  }
}

/**
 * A Meno step of `kind` on structures drawn, each as drawn, with its
 * options (over its kind's defaults) - laid out in the workspace's `style`
 * where it draws anything: what it keeps, and what it sets aside, as
 * structures drawn, each with what the step says of it. *Enumerate*
 * (workflow/enumerate) and *Filter* do.
 */
export function runMenoDrawn(kind: StepKind, entries: readonly DrawnEntry[], own?: OptionValues, style?: StyleChoice, said: readonly string[] = []): DrawnOutcome {
  if (!entries.length) return { ok: false, said: "Nothing came in" };
  switch (kind) {
    case "enumerate": {
      const asked = enumerateAsked(entries, own, style);
      if ("said" in asked) return asked;
      return enumerateOutcome(asked.way === "substituents" ? substituted(asked.template, asked.positions, asked.text, asked.combine, asked.style) : enumerated(asked.template, asked.text, asked.style), entries, said);
    }
    case "filter": {
      const options = optionsOf(kindInfo(kind).options ?? [], own);
      return filteredDrawn(entries, String(options.conditions ?? ""), options.match === "any" ? "any" : "all");
    }
    case "duplicates": {
      const options = optionsOf(kindInfo(kind).options ?? [], own);
      return drained(duplicatesDrawn(entries, never, options.within === "each value" ? String(options.groupBy ?? "") : undefined));
    }
    default:
      return { ok: false, said: "Meno does not do this itself on structures drawn" };
  }
}

/** What Enumerate is asked, from what came in and its options (`runMenoDrawn`), or why it cannot run. */
export function enumerateAsked(entries: readonly DrawnEntry[], own?: OptionValues, style?: StyleChoice): EnumerateAsked | { ok: false; said: string } {
  if (entries.length > 1) return { ok: false, said: `Enumerate takes one structure drawn, its template: ${entries.length} came in` };
  const options = optionsOf(kindInfo("enumerate").options ?? [], own);
  return options.way === "substituents"
    ? { way: "substituents", template: entries[0].drawn, positions: positionIds(String(options.positions ?? "")), text: String(options.groups ?? ""), combine: options.combine === "together" ? "together" : "one", style }
    : { way: "lists", template: entries[0].drawn, text: String(options.lists ?? ""), style };
}

/** Enumerate's outcome from its products (`enumerated`, `substituted`): each with its record, made from its template's. */
export function enumerateOutcome(r: Enumerated, entries: readonly DrawnEntry[], said: readonly string[]): DrawnOutcome {
  if (!r.ok) return { ok: false, said: r.problems.join(" \u00b7 ") };
  // (each made from its template: what that was made from, and its values as the template's - `made_from.nll` - never as
  //  its own; a template drawn on the page has none)
  const template = entries[0].record;
  const fromTemplate = (record: DrawnRecord): DrawnRecord => ({
    ...(template?.from?.length ? { from: template.from } : {}),
    ...record,
    properties: { ...record.properties, ...Object.fromEntries(madeFrom(template)) },
  });
  const as = (m: (typeof r.made)[number], why?: string) => ({ place: m.number - 1, drawn: m.drawn, record: fromTemplate(numberedRecord(m.number, m.how, why)) });
  // (its valence as it was checked before it ran, where it was: never claimed where it was not)
  // (run with nothing asked first - in another step's run, as one before it: neither its valence nor its configurations left open looked at, and said so)
  const valence = said.length ? said : ["Valence not checked", "Configurations left open not looked for"];
  return { ok: true, holds: "structures", kept: r.made.map((m) => as(m)), aside: r.aside.map((m) => as(m, m.why)), said: [...r.said, ...valence].join(" \u00b7 "), core: r.core };
}


/**
 * `runMeno`, Duplicates and As conformers done in turns that let the page
 * go on between them - thousands of conformers alike, or hundreds whose
 * atoms are listed in as many orders, take seconds - saying after each how
 * many entries it has been through, and given up between two where it is
 * stopped: null. The other steps take no time to speak of, and are done
 * at once. `past`: entries As conformers passes over, asked about.
 */
export async function runMenoInTurns(kind: StepKind, entries: readonly SetEntry[], holds: Holds3D, own?: OptionValues, energiesBy?: string, how: Turns = {}, levels?: ReadonlyMap<number, CalcLevel>, past?: ReadonlySet<SetEntry>): Promise<Outcome3D | null> {
  if (kind === "as-conformers" && entries.length) return inTurns((due) => asConformersInTurns(entries, due, past), how);
  if (kind !== "duplicates" || !entries.length) return runMeno(kind, entries, holds, own, energiesBy, levels);
  const options = optionsOf(kindInfo(kind).options ?? [], own);
  return inTurns((due) => duplicates(entries, holds, mirrorsOf(options), due, options.within === "each value" ? String(options.groupBy ?? "") : undefined, levels), how);
}

/**
 * Duplicates on structures drawn done in turns, as on molecules in 3D
 * (`runMenoInTurns`): a thousand a model sampled take seconds. Each
 * identity is worked out off the drawing thread (chem/identityOff): a very
 * large complex's alone takes seconds. Given up where it is stopped: null.
 */
export async function runDuplicatesDrawnInTurns(entries: readonly DrawnEntry[], own?: OptionValues, how: Turns = {}): Promise<DrawnOutcome | null> {
  if (!entries.length) return { ok: false, said: "Nothing came in" };
  const options = optionsOf(kindInfo("duplicates").options ?? [], own);
  const asked = await identitiesOfDrawn(entries, how);
  if (!asked) return null;
  return inTurns((due) => duplicatesDrawn(entries, due, options.within === "each value" ? String(options.groupBy ?? "") : undefined, asked), how);
}

type Read = Pick<Identity, "text" | "complete"> & { unread: readonly number[] };

/** Each of `entries`' identities, read off its drawing in turns and asked of the worker; null where it is stopped. */
async function identitiesOfDrawn(entries: readonly DrawnEntry[], how: Turns): Promise<Read[] | null> {
  const inputs = await inTurns(
    function* (due): Generator<number, ReturnType<typeof structureInputOf>[]> {
      const read: ReturnType<typeof structureInputOf>[] = [];
      for (const e of entries) {
        if (read.length && due()) yield read.length;
        read.push(structureInputOf(e.drawn));
      }
      return read;
    },
    { ...how, onDone: undefined },
  );
  if (!inputs) return null;
  const leave = new AbortController();
  const watch = setInterval(() => how.stopped?.() && leave.abort(), 100);
  try {
    return await Promise.all(inputs.map(async ({ input, unread }) => ({ ...(await identityAsked(input, "identity", leave.signal)), unread })));
  } catch (why) {
    if (why instanceof LetGo) return null;
    throw why;
  } finally {
    clearInterval(watch);
  }
}

const readHere = (e: DrawnEntry): Read => {
  const { input, unread } = structureInputOf(e.drawn);
  return { ...identity(input), unread };
};

/**
 * An entry's compound as *Group* by constitution keys it (lib/nodes/group `constitutionGroupKey`): the same atoms, bonded the
 * same way, however numbered - a ring in either of its Kekule structures one (lib/chem/identity `constitutionKey`) - and of the
 * same charge and spin, as the programs are told them, so that a triplet is never a conformer of its singlet. Its
 * constitution's key as kept (chem/identityOff), asked first where a caller may wait (`compoundKeysAsked`): one not yet known
 * is worked out here where it is small, else asked of the worker - undefined, until its answer lands, and where none came.
 */
export function compoundKey(e: SetEntry): string | undefined {
  const record = recordOfSet(e);
  const found = identityKnown(constitutionOf(record), "constitution");
  return found && !found.late ? constitutionGroupKey(record, found.text) : undefined;
}

/**
 * Each entry's constitution's key (`compoundKey`) asked off the drawing thread (chem/identityOff `identityAsked`): a large
 * structure's takes several frames to work out, which the page does not wait on. Left where `signal` aborts: a key nobody waits for
 * is not worked out to its end.
 */
export function compoundKeysAsked(entries: readonly SetEntry[], signal?: AbortSignal): Promise<void> {
  return Promise.all(entries.map((e) => identityAsked(constitutionOf(recordOfSet(e)), "constitution", signal).catch(() => undefined))).then(() => undefined);
}

/**
 * An entry's charge and spin multiplicity, as the programs are told them
 * (lib/io/writers `speciesOf`): what a calculation it was read from said,
 * else what its atoms say. Entries that differ in them are different
 * species - an anion read from a calculation is no conformer of its neutral.
 */
function speciesOf(e: Pick<SetEntry, "atoms" | "charge" | "multiplicity" | "skeleton">): string {
  const atoms = e.atoms.map((a) => ({ el: a.el, x: 0, y: 0, z: 0, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}) }));
  // (a skeleton's has none: such entries go together, as they are - their shapes alone are compared)
  const species = speciesBy({ atoms, bonds: [], ...(e.skeleton ? { skeleton: true } : {}) }, e);
  return species ? `${species.charge} ${species.multiplicity}` : "skeleton";
}

/**
 * `value` added to the group of `key` in `groups`, in place, and the groups
 * given back: grouping thousands of entries copied each group again for
 * every entry put in it, and took seconds at 20,000.
 */
export function pushTo<K, V>(groups: Map<K, V[]>, key: K, value: V): Map<K, V[]> {
  const group = groups.get(key);
  if (group) group.push(value);
  else groups.set(key, [value]);
  return groups;
}

/** Why which stereoisomer an entry is is not known; none, where it is. */
export function isomerUnknown({ stereo }: Pick<SetEntry, "stereo">): string | null {
  if (stereoIdentity(stereo) != null) return null;
  return !stereo ? "it has not been asked" : !stereo.perceived ? stereo.why : "a centre or double bond of it is left unspecified";
}

/** `asConformersInTurns`, done at once. */
export const asConformers = (entries: readonly SetEntry[]): Outcome3D => drained(asConformersInTurns(entries, never));

/**
 * A compound set as a conformer set: entries of the same constitution, as
 * *Group* by constitution takes it (`compoundKey`, its key asked before it
 * runs), and the same stereoisomer (lib/entry `stereoIdentity`, from each one's own
 * geometry, asked before it runs: kinds `perceives`) as conformers of one
 * compound, numbered in the order they came - where each compound's
 * entries were made alike (entries `unlikeMade`): one calculation's
 * energies in one list, what made them said once. Else not at all, and
 * why: an entry whose stereoisomer is not known - not asked, not
 * perceived, or a centre left unspecified - is no conformer of a known
 * compound; constitution alone would sum diastereomers. A conformer set has
 * one atom order, its first's: an entry whose atoms are listed in another -
 * another program's, another drawing's - is renumbered as its compound's
 * first (lib/chem/atomOrder `orderedAs`, ./renumbered), all it keeps by atom
 * with it, and counted - of its equal atoms, each the one that lays it
 * nearest the first, or said that a nearer could be missed (`matchedSaid`);
 * where which atom is which is not certain, not at all, and why. Those of
 * `past`, which the chemist is asked about, are passed over, the others
 * numbered as they came in.
 */
function* asConformersInTurns(entries: readonly SetEntry[], due: () => boolean, past?: ReadonlySet<SetEntry>): Generator<number, Outcome3D> {
  const unknown = entries.findIndex((e) => !past?.has(e) && isomerUnknown(e) != null);
  if (unknown >= 0) return { ok: false, said: `Which stereoisomer entry ${unknown + 1} is is not known: ${isomerUnknown(entries[unknown])}` };
  const keys = entries.map((e) => (past?.has(e) ? "" : compoundKey(e)));
  const none = keys.findIndex((k) => k == null);
  if (none >= 0) return { ok: false, said: `Which compound entry ${none + 1} is was not worked out in time` };
  const groups = new Map<string, SetEntry[]>();
  entries.forEach((e, i) => past?.has(e) || pushTo(groups, `${keys[i]}|${stereoIdentity(e.stereo)}`, e));
  const kept: SetEntry[] = [];
  const matched = noneMatched();
  for (const [compound, came] of [...groups.values()].entries()) {
    const through = kept.length;
    const turns = asFirstInTurns(came, due);
    let turn = turns.next();
    for (; !turn.done; turn = turns.next()) yield through + turn.value;
    const one = turn.value;
    if ("why" in one) return { ok: false, said: `Compound ${compoundLetter(compound)}: which atom of entry ${entries.indexOf(came[one.at]) + 1} is which of entry ${entries.indexOf(came[0]) + 1} is not certain: ${one.why}` };
    const unlike = unlikeMade(one.entries);
    if (unlike) return { ok: false, said: `Compound ${compoundLetter(compound)}: ${unlike}` };
    for (const key of ["moved", "cut", "kept", "unlike"] as const) matched[key] += one.matched[key];
    kept.push(...one.entries.map((e, i) => ({ ...e, ...NEW_GEOMETRY, compound, number: i + 1 })));
  }
  const said = [plural(groups.size, "compound"), String(kept.length), ...(matched.moved ? [`atoms of ${matched.moved} put in the first's order`] : []), ...matchedSaid(matched)];
  return { ok: true, holds: "conformers", kept, aside: [], said: said.join(" \u00b7 ") };
}

/** The entries of each compound, in the order they came. */
function byCompound(entries: readonly SetEntry[]): SetEntry[][] {
  const out = new Map<number, SetEntry[]>();
  for (const e of entries) pushTo(out, e.compound, e);
  return [...out.values()];
}

/** The properties a Filter's condition reads: its own, and the one it is compared with where it is another of the entry's. */
const namesOf = (c: Condition): string[] => ("its" in c ? [c.property, c.its] : [c.property]);

/**
 * Entries kept by conditions on their properties (lib/nodes `filter`), read
 * as each is an entry (`entryOfSet`): those that meet them, the rest set
 * aside - said, both counted, with why each of the rest was, an entry with
 * no value for a property named among them. A condition on a name that is
 * both Meno's own and one an entry carries of its own is refused, never
 * read as either.
 */
function filtered(entries: readonly SetEntry[], holds: Holds3D, text: string, match: "all" | "any"): Outcome3D {
  const read = conditionsIn(text);
  if ("why" in read) return { ok: false, said: read.why };
  // (a condition on a name that is Meno's and an entry's own too - "energy" given by a plugin as well: which is meant cannot be told, so it is not guessed)
  for (const name of read.conditions.flatMap(namesOf)) {
    const both = entries.filter((e) => shadowedIn(e).includes(name)).length;
    if (both) return { ok: false, said: `"${name}" is Meno's own, and ${both === 1 ? "1 entry carries one" : `${both} entries carry one`} of its own by that name too: which is meant cannot be told` };
  }
  // (a value of one that is no result - failed, not converged, its marks unread - is not to be trusted: on a condition on any
  //  value but its state, never kept, but set aside named, its state said; on its state alone it is judged by that)
  const onValues = read.conditions.some((c) => namesOf(c).some((n) => n !== "state"));
  const notResult = (x: { id: string }) => {
    const e = entries[Number(x.id)];
    const state = entryState(e);
    return state === FINISHED ? null : `${compoundLetter(e.compound)} #${e.number} ${state}`;
  };
  const out = filter(
    entries.map((e, i) => entryOfSet(e, String(i))),
    { conditions: read.conditions, match, ...(onValues ? { unread: notResult } : {}) },
  );
  if (!out.ok) return out;
  const back = (es: readonly { id: string }[]) => es.map((e) => entries[Number(e.id)]);
  return { ok: true, holds, kept: back(out.exits.kept), aside: back(out.exits.rest), said: out.said };
}

/** Why Duplicates refuses a set of structures drawn and molecules in 3D together: one comparison is not the other's. */
export const DRAWN_AND_3D = "Structures drawn and molecules in 3D together: compare them in separate steps";

/**
 * *Duplicates* on structures drawn (docs/WORKFLOWS.md, *Duplicates on
 * structures drawn*): alike is the same structure by Meno's identity -
 * constitution and each configuration as drawn, each label drawn out
 * (chem/identityOf `identityOfStructure`), the one that
 * Enumerate's *Same as n* and a record's key go by. The first of each is
 * kept, in the order they came; the rest set aside saying which they are
 * the same as: by the number their records carry, where every one carries
 * one (Enumerate's), else by their place in what came in, from 1. Within
 * each value of a property (`groupBy`) where one is named; those without
 * it compared among themselves, and said. One whose identity could not be
 * worked out in full, or whose wedges do not read, is never set aside as
 * alike: kept, and counted as not compared. Mirror images: identity keeps
 * a drawn configuration, so enantiomers are two; the option is not shown.
 */
function* duplicatesDrawn(entries: readonly DrawnEntry[], due: () => boolean, groupBy?: string, asked?: readonly Read[]): Generator<number, DrawnOutcome> {
  const by = groupBy?.trim();
  if (groupBy != null && !by) return { ok: false, said: "Name the property whose values are the groups" };
  const numbered = entries.every((e) => recordNumber(e.record) != null);
  const name = (e: DrawnEntry) => String(numbered ? recordNumber(e.record)! : e.place + 1);
  const valueOf = (e: DrawnEntry): string | null => {
    const v = by ? e.record?.properties?.[by]?.value : undefined;
    return v == null ? null : JSON.stringify(v);
  };
  const first = new Map<string, DrawnEntry>();
  const kept: DrawnEntry[] = [];
  const aside: DrawnEntry[] = [];
  const notCompared = new Map<string, number>();
  let without = 0;
  let done = 0;
  for (const e of entries) {
    if (done > 0 && due()) yield done;
    done++;
    const found = asked?.[done - 1] ?? readHere(e);
    const why = found.unread.length ? "wedges that do not read" : stateOfText(found.text) ?? (!found.complete ? "its identity not worked out in full" : null);
    if (by && valueOf(e) == null) without++;
    // (kept: its record without the status it came in with - an earlier step's "aside" is not what this one says of it)
    const { status: _status, ...rest } = e.record ?? {};
    const { record: _record, ...drawn } = e;
    const asCame = Object.keys(rest).length ? { ...drawn, record: rest } : drawn;
    if (why) {
      notCompared.set(why, (notCompared.get(why) ?? 0) + 1);
      kept.push(asCame);
      continue;
    }
    const key = `${by ? valueOf(e) : ""}|${found.text}`;
    const one = first.get(key);
    if (!one) {
      first.set(key, e);
      kept.push(asCame);
      continue;
    }
    // (set aside: which it is the same as, on its record - after an earlier step's why, where one gave it)
    const now = `Same as ${name(one)}`;
    const before = typeof e.record?.status === "object" ? ("aside" in e.record.status ? e.record.status.aside : e.record.status.failed) : "";
    aside.push({ ...e, record: { ...e.record, status: { aside: before ? `${before}; ${now}` : now } } });
  }
  const said =
    `${kept.length} of ${countEntries(entries.length)} kept` +
    (aside.length ? ` \u00b7 rest ${aside.length}` : "") +
    (notCompared.size ? ` \u00b7 ${[...notCompared.values()].reduce((a, b) => a + b, 0)} not compared ${whyCounted(notCompared)}` : "") +
    (without ? ` \u00b7 ${without} without ${by}, compared among themselves` : "");
  return { ok: true, holds: "structures", kept, aside, said };
}

/**
 * *Filter* on structures drawn (lib/nodes `filter`): each read by its
 * record alone - the properties a step gave it (Descriptors' molecular
 * weight, a model's NLL), each with its unit and what worked it out - the
 * drawing itself not read. Those kept as they came, but for what an
 * earlier step said of them: kept, none is set aside. The rest each with
 * its record saying why - after why an earlier step set it aside, where
 * one did. One edited since its properties were given has none left to
 * read (workflow/entries `recordNow`): it goes to the rest saying so (its
 * record's `stale`), counted by that on the line.
 */
function filteredDrawn(entries: readonly DrawnEntry[], text: string, match: "all" | "any"): DrawnOutcome {
  const read = conditionsIn(text);
  if ("why" in read) return { ok: false, said: read.why };
  // (its state is Meno's on a structure drawn too: one its record carries of its own by that name cannot be told from it)
  if (read.conditions.some((c) => namesOf(c).includes("state"))) {
    const both = entries.filter((e) => e.record?.properties && "state" in e.record.properties).length;
    if (both) return { ok: false, said: `"state" is Meno's own, and ${both === 1 ? "1 structure carries one" : `${both} structures carry one`} of its own by that name too: which is meant cannot be told` };
  }
  // (edited since its properties were given: none to read. And one that failed is no result: on a condition on any value but
  //  its state never kept, but set aside named, its why said; on its state alone it is judged by that)
  const onValues = read.conditions.some((c) => namesOf(c).some((n) => n !== "state"));
  const unread = (x: { id: string }) => {
    const e = entries[Number(x.id)];
    if (e.record?.stale) return e.record.stale;
    const status = e.record?.status;
    return onValues && typeof status === "object" && "failed" in status ? `structure ${e.place + 1} failed: ${status.failed}` : null;
  };
  const out = filter(entries.map((e, i) => drawnAsEntry(e, String(i))), { conditions: read.conditions, match, unread });
  if (!out.ok) return out;
  // (kept: its record without the status it came in with - an earlier step's "aside" is not what this one says of it)
  const kept = out.exits.kept.map((e) => {
    const was = entries[Number(e.id)];
    const { status: _status, ...rest } = was.record ?? {};
    const { record: _record, ...drawn } = was;
    return Object.keys(rest).length ? { ...drawn, record: rest } : drawn;
  });
  // (set aside: why, on its record - after an earlier step's why, where one set it aside or it failed; its properties as they were)
  const aside = out.exits.rest.map((e) => {
    const was = entries[Number(e.id)];
    const now = typeof e.status === "object" && "aside" in e.status ? e.status.aside : "";
    const before = typeof was.record?.status === "object" ? ("aside" in was.record.status ? was.record.status.aside : was.record.status.failed) : "";
    // (an earlier why first - but once, where this one says it already)
    return { ...was, record: { ...was.record, status: { aside: before && !now.includes(before) ? `${before}; ${now}` : now } } };
  });
  return { ok: true, holds: "structures", kept, aside, said: out.said };
}

/** Where compounds have one conformer each, so that a window or shares over them can do nothing: how many, said after a step's line - none where none has. */
function onesSaid(entries: readonly SetEntry[]): string {
  const groups = byCompound(entries);
  const ones = groups.filter((g) => g.length === 1).length;
  if (!ones) return "";
  if (ones === groups.length) return groups.length === 1 ? " · the compound has one conformer" : " · each compound has one conformer";
  return ` · ${ones === 1 ? "1 compound has" : `${ones} compounds have`} one conformer`;
}

const NO_ENERGY: Outcome3D = { ok: false, said: "Not every entry has an energy" };

/** Whether an entry has an energy: one that is a number - NaN or an infinite one is none. */
export const hasEnergy = (e: SetEntry): boolean => e.energy != null && Number.isFinite(e.energy);

/**
 * The energy a window or shares are worked out on (docs/WORKFLOWS.md,
 * *Which energy*): the free energy G, where every entry has one (entries
 * `freeEnergyOf`) and each compound's were all worked out alike - the same
 * temperature, pressure, solvent, program, method, basis and treatment
 * (lib/nodes `workedOutAs`) - at `kelvin`, where shares are asked at one;
 * else the energy each carries (`energiesWords`), and, where any had a G,
 * why not it. Said either way: which it was.
 */
export type Basis = {
  energy: (e: SetEntry) => number | undefined;
  /** The rotational symmetry number that energy has in it (lib/boltzmann `Formed`): a free energy's, as its program said it. */
  held: (e: SetEntry) => NonNullable<Formed["held"]>;
  free: boolean;
  words: string;
};

/**
 * What an entry's energy is, in the words Meno says it in elsewhere: where
 * what made it names what its energies are from - a force field's, as a
 * conformer search made it, as its chip says "Energies from" it - energies
 * from that; else, read from a calculation that names its program or method,
 * its electronic energy; else energies alone, of no kind Meno can name.
 */
export function energyWords(e: SetEntry): string {
  const from = e.keep?.made?.energies;
  if (from) return `energies from ${from}`;
  return e.calc?.program || e.calc?.method ? "electronic energies" : "energies";
}

/** What entries' energies are (`energyWords`): their one kind, where all are of it - else energies alone, never one kind for all. */
export const energiesWords = (entries: readonly SetEntry[]): string => {
  const kinds = new Set(entries.filter(hasEnergy).map(energyWords));
  return kinds.size === 1 ? [...kinds][0] : "energies";
};

export function basisOf(entries: readonly SetEntry[], kelvin?: number, groups: readonly { said: string; entries: readonly SetEntry[] }[] = byCompound(entries).map((c) => ({ said: `compound ${compoundLetter(c[0].compound)}'s`, entries: c }))): Basis {
  const name = (e: SetEntry) => `${compoundLetter(e.compound)} #${e.number}`;
  const electronic = (why?: string): Basis => ({
    energy: (e) => (hasEnergy(e) ? e.energy : undefined),
    held: () => 1,
    free: false,
    words: `${energiesWords(entries)}${why ? ` (not free energies: ${why})` : ""}`,
  });
  const g = new Map(entries.map((e) => [e, freeEnergyOf(e)]));
  if (![...g.values()].some(Boolean)) return electronic();
  const without = entries.find((e) => !g.get(e));
  if (without) return electronic(`${name(without)} has none`);
  for (const { said, entries: c } of groups) {
    for (const e of c.slice(1)) {
      const d = workedOutDiffer(g.get(c[0])!, g.get(e)!);
      if (d) return electronic(`${said} differ in ${d[0]}: ${d[1]} (${name(c[0])}) and ${d[2]} (${name(e)})`);
    }
  }
  if (kelvin != null) {
    const off = entries.find((e) => g.get(e)!.at?.kelvin !== kelvin);
    if (off) {
      const at = g.get(off)!.at?.kelvin;
      return electronic(at == null ? `${name(off)}'s G states no temperature` : `${name(off)}'s G is at ${at} K, not ${kelvin} K`);
    }
  }
  const at = g.get(entries[0])!.at?.kelvin;
  const same = entries.every((e) => g.get(e)!.at?.kelvin === at);
  // (G given with nothing said of how - no temperature, program, method...: said so, never read as of known conditions)
  const unsaid = entries.every((e) => workedOutAs(g.get(e)!).every(([, v]) => v === "not stated" || v === "unknown"));
  const words = `free energies (G${kelvin == null && same && at != null ? `, ${at} K` : ""})${unsaid ? ", conditions not stated" : ""}`;
  // (asked of an entry that is one of these, its symmetry number told since: read of it as it is)
  const of = (e: SetEntry) => g.get(e) ?? freeEnergyOf(e)!;
  return { energy: (e) => of(e).value as number, held: (e) => symmetryHeld(PROPERTY.freeEnergy, of(e)), free: true, words };
}

/**
 * Each compound's zero (docs/WORKFLOWS.md, *One zero*): the lowest energy of
 * its conformers among `given`, those a step was given - of the energy each
 * carries, which its chip counts above. None of a compound none of whose
 * has one.
 */
export function zerosOf(given: readonly SetEntry[]): Map<number, number> {
  const zeros = new Map<number, number>();
  for (const e of given) if (hasEnergy(e) && !e.failed) zeros.set(e.compound, Math.min(zeros.get(e.compound) ?? Infinity, e.energy!));
  return zeros;
}

/** An entry a step puts out with its compound's zero (`zerosOf`), where it has one - of a conformer set's alone: a molecule of its own is its own compound. */
const withZero = (zeros: ReadonlyMap<number, number>, holds: Holds3D) => (e: SetEntry): SetEntry => (holds === "conformers" && zeros.has(e.compound) ? { ...e, zero: zeros.get(e.compound)! } : e);

/** Entries as a part of their compound's conformers (`SetEntry.partOf`). */
const asPart = (g: readonly SetEntry[]): SetEntry[] => g.map((e) => (e.partOf ? e : { ...e, partOf: true as const }));

/**
 * Each compound's conformers within `kcal` of its lowest; the rest set
 * aside. A compound split between the two, a part of it in each
 * (`partOf`); one all within, whole as it came.
 */
function energyWindow(entries: readonly SetEntry[], kcal: number, holds: Holds3D): Outcome3D {
  // (as Populations refuses a temperature it cannot use: a window below 0 would keep nothing, not even the lowest)
  const refused = windowRefused(kcal);
  if (refused) return refused;
  // (molecules are no compound's conformers: each its own group, as Rank takes them, so none is outside its window - said, that the chemist names a property to take them together)
  if (holds !== "conformers") return { ok: true, holds, kept: [...entries], aside: [], said: `${entries.length} of ${countEntries(entries.length)} kept: each molecule is its own group` };
  const basis = basisOf(entries);
  if (!basis.free && !entries.every(hasEnergy)) return NO_ENERGY;
  // (one that did not converge is no minimum: its energy is where its optimisation stopped. One its calculation found
  //  imaginary frequencies of - a transition state, a saddle point - is none either, on electronic energies as on free
  //  ones: kept in a window, or set aside from it, as if it were a conformer, it would stand for a population it has not)
  const unconverged = notAllMinima(entries);
  if (unconverged) return { ok: false, said: unconverged };
  const kept: SetEntry[] = [];
  const aside: SetEntry[] = [];
  for (const g of byCompound(entries)) {
    const lowest = least(g.map((e) => basis.energy(e)!));
    const within = g.filter((e) => (basis.energy(e)! - lowest) * KCAL_PER_HARTREE <= kcal + 1e-9);
    const out = g.filter((e) => !within.includes(e));
    kept.push(...(out.length ? asPart(within) : within));
    aside.push(...asPart(out));
  }
  // (each with its compound's zero, kept and outside alike: a conformer reads one energy above in both)
  const zero = withZero(zerosOf(entries), "conformers");
  return { ok: true, holds: "conformers", kept: kept.map(zero), aside: aside.map(zero), said: `${kept.length} of ${entries.length} kept, on ${basis.words}${onesSaid(entries)}` };
}

const NO_WINDOW: Outcome3D = { ok: false, said: "The window must be 0 kcal/mol or more" };

/** An Energy window's window as its options hold it, a number - none (NaN) where there is none, never an empty text read as 0. */
const windowOf = (v: string | number | boolean | undefined): number => (typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : Number.NaN);

/** Why a window cannot be used: none given - the chemist's to give, there being no default - or one below 0 or past any number; else none. */
const windowRefused = (kcal: number): Outcome3D | null => (Number.isNaN(kcal) ? { ok: false, said: WINDOW_NEEDED } : Number.isFinite(kcal) && kcal >= 0 ? null : NO_WINDOW);

/** What an entry is, as its frequencies say: a saddle point where it has an imaginary one, a minimum where they were worked out with none, else not known (entries `imaginaryOf`). */
const kindOf = (e: SetEntry): "minimum" | "saddle point" | "not known" => {
  const im = imaginaryOf(e);
  return im === "not computed" ? "not known" : im.length ? "saddle point" : "minimum";
};
/** An entry as a step's line names it: its compound's letter and its number ("b #2"). */
const named = (e: SetEntry) => `${compoundLetter(e.compound)} #${e.number}`;

/**
 * Entries within `kcal` of the lowest of those with the same value of
 * `name` (*Within: Each value of a property* - a path, a product): each
 * group's lowest and those near it kept, the rest set aside, each saying
 * how far above it. One without that property, or without an energy, is
 * set aside saying so - never taken into a group, nor left out unsaid.
 * Entries that are no result are refused, named, as the window over
 * compounds refuses them; a saddle point is not - which entries should be
 * transition states is the chemist's to say (a window over each product's
 * transition states, say). The energy is chosen as over compounds
 * (`basisOf`), each group's values alike.
 */
function energyWindowByValue(entries: readonly SetEntry[], holds: Holds3D, kcal: number, groupBy: string): Outcome3D {
  const refused = windowRefused(kcal);
  if (refused) return refused;
  const name = groupBy.trim();
  if (!name) return { ok: false, said: "Name the property whose values are the groups" };
  const failed = notResults(entries, (k) => compoundLetter(entries[k].compound));
  if (failed) return { ok: false, said: failed };
  const keys = valueKeysOf(entries.map((e, i) => entryOfSet(e, String(i))), name);
  const why = new Map<SetEntry, string>();
  entries.forEach((e, i) => keys[i] == null && why.set(e, `it has no ${name}`));
  const valued = entries.filter((_, i) => keys[i] != null);
  const groups = new Map<string, SetEntry[]>();
  valued.forEach((e) => pushTo(groups, keys[entries.indexOf(e)]!, e));
  const basis = basisOf(valued, undefined, [...groups.entries()].map(([key, g]) => ({ said: `the ${name} ${key}'s`, entries: g })));
  const kept: SetEntry[] = [];
  // (a window means something within one kind: minima, or saddle points - one of each in a group is refused for that group, and one whose kind is not known beside one whose is; a group none of whose is known is windowed, and the line says so)
  let unknown = 0;
  for (const [key, g] of groups) {
    const kinds = g.map((e) => kindOf(e));
    const unlike = kinds.includes("minimum") && kinds.includes("saddle point") ? `its ${name} ${key} holds minima and saddle points together: not windowed against each other` : null;
    const open = kinds.includes("not known") && kinds.some((k) => k !== "not known") ? `in its ${name} ${key}, whether ${named(g[kinds.indexOf("not known")])} is a minimum or a saddle point is not known (no frequencies)` : null;
    if (unlike ?? open) {
      for (const e of g) why.set(e, (unlike ?? open)!);
      continue;
    }
    if (kinds.every((k) => k === "not known")) unknown++;
    const has = g.filter((e) => basis.energy(e) != null);
    for (const e of g) if (basis.energy(e) == null) why.set(e, "it has no energy");
    if (!has.length) continue;
    const lowest = least(has.map((e) => basis.energy(e)!));
    for (const e of has) {
      const above = (basis.energy(e)! - lowest) * KCAL_PER_HARTREE;
      if (above <= kcal + 1e-9) kept.push(e);
      else why.set(e, `${numberText(above, 2)} kcal/mol above the lowest of its ${name}`);
    }
  }
  // (a compound's conformers split between the two exits: a part of it in each, as over compounds)
  const outOf = new Set(entries.filter((e) => why.has(e)).map((e) => e.compound));
  const inOf = new Set(kept.map((e) => e.compound));
  const part = (e: SetEntry): SetEntry => (holds === "conformers" && outOf.has(e.compound) && inOf.has(e.compound) ? { ...e, partOf: true as const } : e);
  // (each with its compound's zero, kept and outside alike, as over compounds)
  const zero = withZero(zerosOf(entries), holds);
  const keptOut = entries.filter((e) => !why.has(e)).map((e) => zero(part(e)));
  const aside = entries.filter((e) => why.has(e)).map((e) => withSaid(zero(part(e)), SET_ASIDE, why.get(e)!));
  const counts = new Map<string, number>();
  for (const w of why.values()) {
    const k = /kcal\/mol above/.test(w) ? "outside the window" : w;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  // (the reasons counted only where any is more than being outside it - its exit says that much, and each entry its own)
  const only = counts.size === 1 && counts.has("outside the window");
  const rest = aside.length ? ` · rest ${aside.length}${only ? "" : ` (${[...counts].map(([w, n]) => `${n}: ${w}`).join("; ")})`}` : "";
  const kinds = unknown ? ` · ${unknown === groups.size ? "whether minima or saddle points not known" : `${unknown} of ${groups.size} ${name}s: whether minima or saddle points not known`} (no frequencies)` : "";
  return { ok: true, holds, kept: keptOut, aside, said: `${keptOut.length} of ${countEntries(entries.length)} kept, on ${basis.words}${rest}${kinds}` };
}

/** How Duplicates takes a conformer's mirror image, in an achiral molecule: kept apart (the default), or counted in its twin. */
type Mirrors = "apart" | "counted";
const mirrorsOf = (options: OptionValues): Mirrors => (options.mirrors === "counted" ? "counted" : "apart");

/**
 * Each entry unlike the others kept: an entry that is the same conformer as
 * one kept before it (workflow/sameConformer: all atoms within 0.01 Å, over
 * the ways the molecule maps onto itself, never reflected) is set aside.
 * Taken lowest energy first where all have one, else in order. In a
 * conformer set they are compared within each compound; in a compound set,
 * each with those of the same atoms, bonded alike, in the same order - a
 * structure there twice is the same structure, not two compounds. Never
 * two of different charge or spin: they are different species, however
 * alike in shape.
 *
 * A conformer's mirror image (the maintainer, 2026-10-22) is kept apart -
 * an atom's average over both needs both: enantiotopic atoms swap values
 * between them - unless `mirrors` is `counted`: then the two are one, whose
 * degeneracy is 2, the atoms the mirror image swaps kept with it
 * (`SetEntry.mirror`) so that an average by atom can still be made. It is 2
 * whether or not the mirror image is among those that came - a search comes
 * upon it or not by chance, and the shares would hang on that - and 1 where
 * a conformer lies over its own mirror image, by the one definition of the
 * same conformer: butane's anti form 1, its gauche form 2. Where it did not
 * come, the atoms it swaps are worked out from the one geometry
 * (./mirrorImage). Only of one stereoisomer - a chiral molecule's mirror
 * image is its enantiomer, never counted in - so each entry's must be
 * known, or nothing is done. A count above one that an entry came with, its
 * search's own (CREST's), holds its forms alike, mirror images among them,
 * and stands, those of a mirror image that came apart added to it; one that
 * an earlier step counted both in stands too, or is halved where the
 * conformer has come to lie over its mirror image since.
 *
 * In a conformer set, those set aside are a part of their compound's
 * conformers (`partOf`); those kept, the compound as it came, its copies
 * merged. In a compound set they are copies of a structure, of no search.
 */
function* duplicates(entries: readonly SetEntry[], holds: Holds3D, mirrors: Mirrors, due: () => boolean, groupBy?: string, levels?: ReadonlyMap<number, CalcLevel>): Generator<number, Outcome3D> {
  if (mirrors === "counted") {
    const unknown = entries.findIndex((e) => stereoIdentity(e.stereo) == null);
    if (unknown >= 0) return { ok: false, said: `Which stereoisomer entry ${unknown + 1} is is not known: a mirror image is counted in only where it is the same stereoisomer` };
  }
  // (in each value of a property - a product, a path - across compounds: each saddle point its own compound, the same one found by two paths is two entries of one value)
  const by = groupBy?.trim();
  if (groupBy != null && !by) return { ok: false, said: "Name the property whose values are the groups" };
  const why = new Map<SetEntry, string>();
  let unknownKinds = 0;
  let valued = entries;
  let valueOf = new Map<SetEntry, string | undefined>();
  let keyOf = (e: SetEntry) => `${holds === "conformers" ? `#${e.compound}` : `${atomsOf(e)}|${bondsOf(e)}`}|${speciesOf(e)}`;
  if (by) {
    const failed = notResults(entries, (k) => compoundLetter(entries[k].compound));
    if (failed) return { ok: false, said: failed };
    const keys = valueKeysOf(entries.map((e, i) => entryOfSet(e, String(i))), by);
    valueOf = new Map(entries.map((e, i) => [e, keys[i]]));
    for (const e of entries) if (valueOf.get(e) == null) why.set(e, `it has no ${by}`);
    // (a comparison means something within one kind, as a window does: minima and saddle points of one value are set aside together, and one whose kind is not known beside one whose is)
    const ofValue = new Map<string, SetEntry[]>();
    for (const e of entries) if (valueOf.get(e) != null) pushTo(ofValue, valueOf.get(e)!, e);
    for (const [key, g] of ofValue) {
      const kinds = g.map(kindOf);
      const unlike = kinds.includes("minimum") && kinds.includes("saddle point") ? `its ${by} ${key} holds minima and saddle points together: not compared with each other` : null;
      const open = kinds.includes("not known") && kinds.some((k) => k !== "not known") ? `in its ${by} ${key}, whether ${named(g[kinds.indexOf("not known")])} is a minimum or a saddle point is not known (no frequencies)` : null;
      if (unlike ?? open) for (const e of g) why.set(e, (unlike ?? open)!);
      else if (kinds.every((k) => k === "not known")) unknownKinds++;
    }
    valued = entries.filter((e) => !why.has(e));
    // (across compounds the same atoms may come numbered and bonded each its own way - a saddle point found from both
    //  directions, by each side's map: compared by what they are and where they stand, numbered alike below)
    keyOf = (e: SetEntry) => `${valueOf.get(e)}|${formulaOf(e)}|${speciesOf(e)}`;
  }
  const energies = valued.every(hasEnergy);
  const groups = [...valued.reduce((m, e) => pushTo(m, keyOf(e), e), new Map<string, SetEntry[]>()).values()];
  // (across compounds, of those alike - first found so, as they came - the lower is kept only where their energies were
  //  worked out alike: across paths they need not be. Free energies where each has one, else electronic, as Energy
  //  window's basis; energies of two levels never decide, those alike set aside saying how they differ - those unlike
  //  any other kept, whatever their level. Where one of those alike has no energy, the first kept, the line saying so)
  let asCame = 0;
  // (ranked by energy, which copy is kept is the lowest's: one that is no minimum - not converged, a saddle point, its
  //  marks not read - would be kept for an energy that is not a minimum's. Refused, naming it, as Populations does; in
  //  each value of a property, saddle points are compared with saddle points, as the kinds above are kept apart)
  const notMinimum = energies && !by ? notAllMinima(entries) : null;
  if (notMinimum) return { ok: false, said: notMinimum };
  // (each kept: whether it lies over its own mirror image, and what that is of it (./mirrorImage) - and, where that came too, the atoms it swaps and how many forms it stood for)
  // (and in how many ways it lies on itself, by the ways its compound's conformers are compared by: ./forms)
  const kept = new Map<SetEntry, { itself?: boolean; image?: number[] | "another" | null; came?: { to: number[]; forms: number } }>();
  const symmetry = new Map<SetEntry, Pick<SetEntry, "symmetryNumber">>();
  let done = 0;
  // (compounds with too many ways onto themselves to try, taken atom against atom: a duplicate of one could be missed - said)
  let capped = 0;
  // (entries with more bonds half made than are tried both ways, each bonded as its distances say: a duplicate of one could be missed - said)
  let opened = 0;
  for (const g of groups) {
    // (within a compound, as they came; in each value of a property, by where their atoms stand - AlikeWhereTheyStand -
    //  each entry's ways worked out when it is first come to, one entry a turn)
    const same = new Sameness(g[0].atoms, g[0].bonds, g[0].xyz);
    const where = by ? new AlikeWhereTheyStand(g) : null;
    const at = new Map(g.map((e, i) => [e, i]));
    const isSame = (k: SetEntry, e: SetEntry) => (where ? where.same(at.get(k)!, at.get(e)!) : same.same(k.xyz, e.xyz));
    // (the mirror image's atoms by its own numbers: the kept one's atom i plays in it the part of its atom to[i])
    const mirrorTo = (k: SetEntry, e: SetEntry) => (where ? where.mirrorOf(at.get(k)!, at.get(e)!) : (same.mirrorOf(k.xyz, e.xyz)?.to ?? null));
    // (what a mirror image is asked by an entry's own atoms and bonds: a compound's for all of them, in each value of a property each its own)
    const images = mirrors === "counted" && !by ? new MirrorImages(g[0], same) : null;
    // (the stereoisomers whose mirror image is another: so for every conformer of each)
    const chiral = new Set<string | null>();
    const imageOf = (e: SetEntry) => {
      if (chiral.has(stereoIdentity(e.stereo))) return "another" as const;
      const image = (images ?? new MirrorImages(e, new Sameness(e.atoms, e.bonds, e.xyz))).to(e.xyz);
      if (image === "another") chiral.add(stereoIdentity(e.stereo));
      return image;
    };
    if (!where && same.capped && (g.length > 1 || mirrors === "counted")) capped++;
    const signatureOf = (e: SetEntry) => (where ? where.signature(at.get(e)!) : same.signature(e.xyz));
    const here: { e: SetEntry; sig: Float64Array }[] = [];
    let order: readonly SetEntry[] = energies ? [...g].sort((p, q) => p.energy! - q.energy!) : g;
    if (by) {
      const seeds: { e: SetEntry; sig: Float64Array; members: SetEntry[] }[] = [];
      for (const e of g) {
        if (done > 0 && due()) yield done;
        done++;
        where?.prepare(at.get(e)!);
        const sig = signatureOf(e);
        const seed = seeds.find((k) => same.bound(k.sig, sig) <= SAME_CONFORMER + 1e-9 && isSame(k.e, e));
        if (seed) seed.members.push(e);
        else seeds.push({ e, sig, members: [e] });
      }
      order = seeds.flatMap(({ members }) => {
        if (members.length === 1) return members;
        const level = members.every(hasEnergy) ? levelsOf(members, levels) : null;
        if (level && "unlike" in level) {
          for (const e of members) why.set(e, `in its ${by} ${valueOf.get(e)}, ${LOWER_UNKNOWN}: ${level.unlike}`);
          return [];
        }
        const first = level ? members.reduce((a, b) => (level.energy(b) < level.energy(a) ? b : a)) : members[0];
        if (!level) asCame++;
        for (const e of members) if (e !== first) why.set(e, `the same as ${named(first)}, which was kept`);
        return [first];
      });
    }
    for (const e of order) {
      if (done > 0 && due()) yield done;
      if (!by) done++;
      const sig = signatureOf(e);
      // (only those it could be within reach of: a mirror image's atoms lie as far from its centre)
      const near = here.filter((k) => same.bound(k.sig, sig) <= SAME_CONFORMER + 1e-9);
      const twinOf = near.find((k) => isSame(k.e, e));
      if (twinOf) {
        if (by) why.set(e, `the same as ${named(twinOf.e)}, which was kept`);
        continue;
      }
      if (mirrors === "counted") {
        // (the mirror image of one kept - or another copy of it: a search comes upon each as often as it does)
        const twin = near.find((k) => kept.get(k.e)!.image !== "another" && stereoIdentity(k.e.stereo) === stereoIdentity(e.stereo) && mirrorTo(k.e, e));
        if (twin) {
          const k = kept.get(twin.e)!;
          if (!k.itself) k.came ??= { to: mirrorTo(twin.e, e)!, forms: e.degeneracy ?? 1 };
          continue;
        }
        // (one kept whose mirror image this is, and another stereoisomer: enantiomers, each)
        for (const k of near) if (stereoIdentity(k.e.stereo) !== stereoIdentity(e.stereo) && mirrorTo(k.e, e)) for (const one of [k.e, e]) chiral.add(stereoIdentity(one.stereo));
        const itself = mirrorTo(e, e) != null;
        kept.set(e, itself ? { itself } : { image: imageOf(e) });
      } else kept.set(e, {});
      if (!by && holds === "conformers" && e.symmetryNumber == null && !e.countsFrom) symmetry.set(e, { symmetryNumber: same.ontoItself(e.xyz)?.length ?? "unknown" });
      here.push({ e, sig });
    }
    for (const { e } of here) if (chiral.has(stereoIdentity(e.stereo))) kept.set(e, { image: "another" });
    if (where && g.length > 1) {
      if (where.capped.size) capped++;
      opened += where.opened.size;
    }
  }
  // (in the order they came; counted in, each kept says how many it stands for - every one, so that Populations counts them)
  // (and each conformer there once now, so that it may be weighed: workflow/copies - of a compound compared whole, not one whose
  //  conformers have two values of the property, each compared with those of its own alone)
  const values = new Map<number, Set<string | undefined>>();
  if (by) for (const e of entries) values.set(e.compound, (values.get(e.compound) ?? new Set()).add(valueOf.get(e)));
  const keptOnes = entries.filter((e) => kept.has(e)).map((e) => {
    const { mayHoldCopies: _copies, ...once } = e;
    const asCameIn: SetEntry = e.mayHoldCopies && (values.get(e.compound)?.size ?? 1) === 1 ? once : e;
    const one = symmetry.has(e) ? { ...asCameIn, ...symmetry.get(e) } : asCameIn;
    if (mirrors !== "counted") return one;
    const { itself, image, came } = kept.get(e)!;
    const { mirror: was, ...alone } = one;
    const forms = e.degeneracy ?? 1;
    // (both counted in by an earlier step: as they were, or one now that the two have come to be one)
    if (was) return itself ? { ...alone, degeneracy: Math.ceil(forms / 2) } : { ...one, degeneracy: forms };
    if (came) return { ...one, degeneracy: forms + came.forms, mirror: came.to };
    // (one form, not over its mirror image: that is another, as low - come upon or not)
    if (Array.isArray(image) && forms === 1) return { ...one, degeneracy: 2, mirror: image };
    return { ...one, degeneracy: forms };
  });
  const counted = mirrors === "counted" ? keptOnes.filter((e) => e.mirror).length : 0;
  // (those alike, the copies taken out - in a conformer set, a part of its compound's conformers; in a compound set, copies of a
  // structure, of no search, as they came)
  const alike = entries.filter((e) => !kept.has(e));
  const twins = counted ? ` · ${counted} mirror image${counted === 1 ? "" : "s"} counted in (degeneracy 2)` : "";
  const cap = `${capped ? ` \u00b7 ${cappedSaid(capped)}${mirrors === "counted" ? ", and a mirror image is counted in only where it was found" : ""}` : ""}${opened ? ` \u00b7 ${openSaid(opened)}` : ""}`;
  if (!by) {
    const aside = holds === "conformers" ? asPart(alike) : alike;
    return { ok: true, holds, kept: keptOnes, aside, said: `${keptOnes.length} of ${entries.length} kept${onesSaid(entries)}${twins}${cap}` };
  }
  // (each set aside saying why - the one it is the same as, named; a compound's conformers split between the two exits, a part of it in each)
  const outOf = new Set(alike.map((e) => e.compound));
  const inOf = new Set(keptOnes.map((e) => e.compound));
  const part = (e: SetEntry): SetEntry => (holds === "conformers" && outOf.has(e.compound) && inOf.has(e.compound) ? { ...e, partOf: true as const } : e);
  const aside = alike.map((e) => withSaid(part(e), SET_ASIDE, why.get(e) ?? "the same as one kept"));
  const counts = new Map<string, number>();
  for (const e of alike) {
    const w = why.get(e) ?? "";
    const k = w.startsWith("the same as ") ? "the same as one kept" : w.includes(LOWER_UNKNOWN) ? "alike, energies at different levels" : w;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  // (the reasons counted only where any is more than being alike: its exit is named *Alike*, and each says which it is the same as)
  const only = counts.size === 1 && counts.has("the same as one kept");
  const rest = alike.length ? ` · rest ${alike.length}${only ? "" : ` (${[...counts].map(([w, n]) => `${n}: ${w}`).join("; ")})`}` : "";
  const kinds = unknownKinds ? ` · whether minima or saddle points not known (no frequencies)` : "";
  const first = asCame ? ` · where one of those alike has no energy, the first kept` : "";
  return { ok: true, holds, kept: keptOnes.map(part), aside, said: `${keptOnes.length} of ${countEntries(entries.length)} kept${rest}${first}${twins}${cap}${kinds}` };
}

/** Why those alike across compounds are set aside, before how their energies differ (`levelsOf`): the line counts them under one reason. */
const LOWER_UNKNOWN = "alike, but which is lower is not known";

/**
 * How entries' energies were worked out, where Duplicates keeps the lower
 * of those alike across compounds: their free energies, where each has one
 * worked out the same way (`workedOutAs`); else their electronic energies,
 * where each molecule's calculation (`levels`, by molecule id - its program
 * and level, `energyLevels`) is the same, or none says one: the method and
 * basis whatever their case (lib/nodes `alikeIn`). Else how two
 * differ - "free energies differ in method, M1 (b #1) and M2 (c #1)".
 */
function levelsOf(g: readonly SetEntry[], levels?: ReadonlyMap<number, CalcLevel>): { energy: (e: SetEntry) => number } | { unlike: string } {
  const free = g.map(freeEnergyOf);
  if (free.every(Boolean)) {
    for (let i = 1; i < g.length; i++) {
      const d = workedOutDiffer(free[0]!, free[i]!);
      if (d) return { unlike: `free energies differ in ${d[0]}, ${d[1]} (${named(g[0])}) and ${d[2]} (${named(g[i])})` };
    }
    return { energy: (e) => freeEnergyOf(e)!.value as number };
  }
  const level = (e: SetEntry) => (e.from != null ? levels?.get(e.from) : undefined);
  const said = (e: SetEntry) => {
    const c = level(e);
    return c ? [c.program, levelOf(c)].filter(Boolean).join(" \u00b7 ") : "not stated";
  };
  // (the method and basis whatever their case, as every value's are compared - lib/nodes `alikeIn`)
  const alike = (a?: CalcLevel, b?: CalcLevel) =>
    !a || !b ? a === b : a.program === b.program && a.solvation === b.solvation && alikeIn("method", a.method ?? "", b.method ?? "") && alikeIn("basis", a.basis ?? "", b.basis ?? "");
  const k = g.findIndex((e) => !alike(level(e), level(g[0])));
  if (k >= 0) return { unlike: `energies differ in level, ${said(g[0])} (${named(g[0])}) and ${said(g[k])} (${named(g[k])})` };
  return { energy: (e) => e.energy! };
}

const atomsOf = (e: SetEntry) => e.atoms.map((a) => a.el).join(" ");
/** An entry's atoms by what each is - element and isotope - in no order: what entries numbered each their own way are first grouped by. */
const formulaOf = (e: SetEntry) => e.atoms.map((a) => `${a.isotope ?? ""}${a.el}`).sort().join(" ");
const bondsOf = (e: SetEntry) => e.bonds.map((b) => `${Math.min(b.a1, b.a2)}-${Math.max(b.a1, b.a2)}:${orderSaid(b)}`).sort().join(" ");

/**
 * Of `order` - entries of the same atoms in the same order - those kept,
 * each unlike every one kept before it: its RMSD after the best fit to
 * each above `most`. Each is laid over only those kept that could be
 * within `most` of it, by two bounds the RMSD is never below (its atoms
 * taken in their own order, lib/chem/rigidFit): the difference of their radii of
 * gyration, and, atom by atom, of their distances from their middles - so
 * none alike is missed. Laid over every one kept, thousands of distinct
 * conformers took minutes. `measure` is the RMSD (counted, in a test).
 */
export function keptApart(order: readonly SetEntry[], most: number, measure: (p: readonly number[], q: readonly number[]) => number = rmsd): SetEntry[] {
  return drained(keptApartInTurns(order, most, measure, never));
}

/** A turn that is never over: work done at once. */
const never = () => false;

/** `keptApart`, in turns, each over once it is `due`: after each, how many of `order` it has been through. */
function* keptApartInTurns(order: readonly SetEntry[], most: number, measure: (p: readonly number[], q: readonly number[]) => number, due: () => boolean): Generator<number, SetEntry[]> {
  // (bounds worked out in floating point, given a hair's room: one alike by a hair is never passed over)
  const reach = most + 1e-9;
  const kept: { e: SetEntry; radii: Float64Array; rg: number }[] = [];
  const out: SetEntry[] = [];
  // (the first kept whose radius of gyration is at least `rg`: those kept are in that order)
  const from = (rg: number) => {
    let lo = 0;
    let hi = kept.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (kept[mid].rg < rg) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  for (const [done, e] of order.entries()) {
    if (done > 0 && due()) yield done;
    const shape = shapeOf(e.xyz);
    let alike = false;
    for (let j = from(shape.rg - reach); j < kept.length && kept[j].rg <= shape.rg + reach && !alike; j++) {
      const k = kept[j];
      if (apartAtLeast(k.radii, shape.radii) > reach) continue;
      alike = measure(k.e.xyz, e.xyz) <= most;
    }
    if (alike) continue;
    kept.splice(from(shape.rg), 0, { e, ...shape });
    out.push(e);
  }
  return out;
}

/** A geometry's atoms' distances from its middle, in their order, and its radius of gyration. */
function shapeOf(xyz: readonly number[]): { radii: Float64Array; rg: number } {
  const n = xyz.length / 3;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < n; i++) {
    cx += xyz[3 * i];
    cy += xyz[3 * i + 1];
    cz += xyz[3 * i + 2];
  }
  cx /= n;
  cy /= n;
  cz /= n;
  const radii = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(xyz[3 * i] - cx, xyz[3 * i + 1] - cy, xyz[3 * i + 2] - cz);
    radii[i] = r;
    sum += r * r;
  }
  return { radii, rg: n ? Math.sqrt(sum / n) : 0 };
}

/** The least RMSD two geometries could have after any fit, from their atoms' distances from their middles: each atom at least as far from its fellow as their distances differ. */
function apartAtLeast(p: Float64Array, q: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < p.length; i++) sum += (p[i] - q[i]) ** 2;
  return p.length ? Math.sqrt(sum / p.length) : 0;
}

/**
 * Why `entries` cannot be weighed against one another by their energies,
 * where one is no result to stand on or no minimum: every one that failed,
 * by any kind, or whose file's marks did not read (`notResults`) - then
 * every one its calculation judged has an imaginary frequency (the
 * maintainer, 2026-10-22: each program's own judgement of which are
 * imaginary) - each named, for the chemist to take it out. Null where none
 * is.
 */
export function notAllMinima(entries: readonly SetEntry[]): string | null {
  const name = (e: SetEntry) => `${compoundLetter(e.compound)} #${e.number}`;
  const failed = notResults(entries, (k) => compoundLetter(entries[k].compound));
  if (failed) return failed;
  // (one optimised with atoms held where they stood: no minimum, whatever its frequencies)
  const held = entries.flatMap((e) => {
    const why = heldWhy(convergedOf(e));
    return why ? [`${name(e)}: ${why.charAt(0).toLowerCase()}${why.slice(1)}`] : [];
  });
  if (held.length) return held.join("; ");
  const saddles = entries.filter((x) => x.imaginary?.length).map((e) => `${name(e)} has ${imaginaryWords(e.imaginary!)}`);
  if (!saddles.length) return null;
  return saddles.length === 1 ? `${saddles[0]}: it is no minimum - take it out first` : `${saddles.join("; ")}: they are no minima - take them out first`;
}

/**
 * Of entries a value is read from as a result - an energy diagram's levels
 * - those that are none: one that failed, by any kind (not converged,
 * refused, an error...), or whose file's marks did not read
 * (`MARKS_UNREAD`) - each named by `name` and its number, in the words a
 * step's line counts them in (`FAILURE_WORDS`), for the chemist to take it
 * out first. As `notAllMinima` refuses for Energy window and Populations,
 * but every one named, and every kind of failure: a level's lowest may be
 * the one that failed, and the lowest of the rest is then not its energy.
 * A Filter on the entries' state takes them out (`STATE_FINISHED`).
 * Imaginary frequencies are not among them: which level should be a saddle
 * point is the chemist's to say. Null where none is.
 */
/** The condition that keeps only the entries that are results to stand on, as a Filter is given it (entries `entryState`, `STATE_FINISHED`). */
export { STATE_FINISHED };

export function notResults(entries: readonly SetEntry[], name: (k: number) => string): string | null {
  const bad = entries.flatMap((e, k) =>
    e.failed ? [`${name(k)} #${e.number} ${FAILURE_WORDS[e.failed.kind] ?? e.failed.kind}`] : e.marksUnread ? [`${name(k)} #${e.number}: ${MARKS_UNREAD}`] : [],
  );
  return bad.length ? `Not every entry is a result to stand on: ${bad.join("; ")} - take ${bad.length === 1 ? "it" : "them"} out first (a Filter on "${STATE_FINISHED}")` : null;
}

/**
 * Each conformer's Boltzmann population within its compound at `kelvin`.
 * Of a part of a search's conformers (`partOf`), shares over those given,
 * and it says so: they are not the compound's populations.
 */
function populations(given: readonly SetEntry[], kelvin: number): Outcome3D {
  let entries = given;
  // (at 0 K or below there are no shares to give: all would be 0/0, or the highest energy the most - and none at no number of kelvins, or infinitely many)
  if (!(kelvin > 0 && Number.isFinite(kelvin))) return { ok: false, said: "The temperature must be above 0 K" };
  const basis = basisOf(entries, kelvin);
  if (!basis.free && !entries.every(hasEnergy)) return NO_ENERGY;
  // (a structure of several parts, each searched alone: one part varied at a time, the rest at their lowest - no compound's; or a
  //  search's conformers, its copies among them, each of which would be weighed again)
  const why = notWeighed(entries);
  if (why) return { ok: false, said: why };
  // (a saddle point's energy weighed as a minimum's would be a population of nothing: refused, naming it)
  const saddle = notAllMinima(entries);
  if (saddle) return { ok: false, said: saddle };
  entries = withSymmetry(entries);
  const shares = new Map<SetEntry, number>();
  for (const g of byCompound(entries)) {
    // (each by how much it counts: its forms, its own symmetry, and that its energy has in it already - or as many times as its
    //  conformer search found it alike, where it said: as a search's own populations count it)
    const w = boltzmann(g.map((e) => basis.energy(e)!), kelvin, entryWeights(g, basis.held));
    g.forEach((e, i) => shares.set(e, w[i]));
  }
  const groups = byCompound(entries);
  // (shares over a part of a search's conformers are not the compound's populations: said so, next to the temperature)
  const parts = groups.filter((g) => g.some((e) => e.partOf));
  const over = !parts.length
    ? ""
    : groups.length === 1
      ? ` · shares over the ${plural(entries.length, "conformer")} given, part of a search`
      : ` · ${parts.length} of them part of a search, shares over the conformers given`;
  return {
    ok: true,
    holds: "conformers",
    kept: weighedOnce(entries),
    aside: [],
    shares: entries.map((e) => shares.get(e)!),
    // (which energy they are of - free energies, or electronic ones and why not free: said, so that the one is never read as the other)
    said: `${plural(groups.length, "compound")} at ${kelvin} K, from ${basis.words}${onesSaid(entries)}${over}${weighedSaid(entries, basis.held)}`,
  };
}

/**
 * One conformer of each compound, chosen on purpose (docs/WORKFLOWS.md,
 * *Kinds of step*): its lowest in energy - or, given `number`, the one of
 * that number - as a compound of its own; the rest set aside, each a part
 * of its compound's conformers where it had more than one. What it says
 * names the one chosen, of how many, and what the energies it was ranked
 * by are (`by`: the program and method that worked them out).
 */
function chooseOne(entries: readonly SetEntry[], number: number | null, by?: string): Outcome3D {
  if (number == null && !entries.every(hasEnergy)) return NO_ENERGY;
  // (the lowest chosen is the lowest minimum: one that is no minimum is refused, naming it - chosen by number, any may be)
  const notMinimum = number == null ? notAllMinima(entries) : null;
  if (notMinimum) return { ok: false, said: notMinimum };
  const kept: SetEntry[] = [];
  const aside: SetEntry[] = [];
  const groups = byCompound(entries);
  for (const g of groups) {
    const chosen = number == null ? g.reduce((a, b) => (b.energy! < a.energy! ? b : a)) : g.find((e) => e.number === number);
    if (!chosen) return { ok: false, said: `${compoundLetter(g[0].compound)} has no conformer ${number}` };
    // (one of several, and the others: each a part of the compound's conformers)
    kept.push({ ...chosen, compound: kept.length, ...(g.length > 1 ? { partOf: true as const } : {}) });
    aside.push(...asPart(g.filter((e) => e !== chosen)));
  }
  const which = number == null ? "lowest" : "chosen";
  const said =
    groups.length === 1 ? `#${kept[0].number} of ${entries.length}, ${which}` : `${plural(groups.length, "compound")}, each its ${number == null ? "lowest" : `#${number}`}`;
  return { ok: true, holds: "molecules", kept, aside, said: by && number == null ? `${said} · ${by}` : said };
}

