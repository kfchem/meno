/**
 * A structure found by its name, in a database outside Meno or in a
 * dictionary on this computer: the two names roles (docs/PLUGINS.md,
 * *Roles*; docs/EDITOR-2D.md, *Quick Add*). Several
 * plugins may fill each: each says what text it takes (lib/plugins/accepts),
 * and a name is asked of those that take it (`fitting`), in turn
 * (`ASKED_IN_TURN`). What a plugin
 * answers is read here strictly - never guessed at - and what it gives is
 * checked before anything is drawn: where it gives a formula and charge, the
 * structure Meno reads must have them. A plugin may give the structure alone
 * - its SMILES or MOL block - and Meno then works the rest out from it
 * (./foundWorkedOut). Plain, to be tested without a page. The service is
 * named by its plugin's own name: Meno's core names none.
 */
import { isReactionSmiles } from "../../../../lib/chem/reactionSmiles";
import { timesOf } from "./repeatUnits";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import { fits } from "../../../../lib/plugins/accepts";
import type { ConsentRequest } from "../../../../lib/net/network";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import type { Model } from "../store/types";
import { readIn, undrawnHydrogens } from "./drawing";

/** The role of a plugin that looks names up at a service outside Meno (lib/plugins/roles). */
export const NAMES_ROLE = "names" as const;

/** The role of a plugin that finds them in a dictionary on this computer, and goes out nowhere (lib/plugins/roles). */
export const NAMES_HERE_ROLE = "names-here" as const;

/** A role that finds a structure by its name. */
export type NamesRole = typeof NAMES_ROLE | typeof NAMES_HERE_ROLE;

/**
 * Whom a name is asked of, in turn: every plugin of a turn at once, and the
 * next turn's only where none of them found it - so that a name a
 * dictionary on this computer has goes out nowhere. The order is this line
 * alone: the other way round, a dictionary is asked what no service found;
 * both in one turn, all are asked at once.
 */
export const ASKED_IN_TURN: readonly (readonly NamesRole[])[] = [[NAMES_HERE_ROLE], [NAMES_ROLE]];

/**
 * The most matches asked for: what a Quick Add list holds without
 * scrolling. The maintainer's to change.
 */
export const MOST_NAMED = 8;

/** The longest name sent, and the longest title, SMILES and MOL block taken back. */
export const NAME_MOST = 300;
const TITLE_MOST = 300;
const SMILES_MOST = 4000;
const MOLBLOCK_MOST = 200_000;
const FORMULA_MOST = 300;
const ID_MOST = 100;
/** The most stereocentres, double bonds or parts a record may say it has: anything more is no record. */
const COUNT_MOST = 100_000;

/** Names in words: "a", "a and b", "a, b and c". */
export const listSaid = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/**
 * The purpose a names plugin uses the network under, its hosts in it, in
 * order (src-tauri/src/model.rs `Hosted::purpose`, the same): a yes is for
 * those hosts - a plugin updated to name others is asked of again.
 */
export const lookupPurpose = (plugin: string, hosts: readonly string[]) => `lookup:${plugin}@${[...hosts].sort().join(",")}`;

/** The hosts a names plugin talks to, as its manifest names them: none for a dictionary on this computer. */
export const lookupHosts = (p: PythonPlugin): readonly string[] => p.roleHosts?.[NAMES_ROLE] ?? [];

/**
 * Whether a names plugin looks names up on this computer: it names no host, and its worker then has no way out (src-tauri/src/model.rs
 * `hosted_of`). A plugin fills one of the two roles, never both (lib/plugins/roles `alone`).
 */
export const isHere = (p: PythonPlugin): boolean => !lookupHosts(p).length;

/** The names role a plugin fills. */
const namesRoleOf = (p: PythonPlugin): NamesRole => (isHere(p) ? NAMES_HERE_ROLE : NAMES_ROLE);

/** `plugins` in the turns a name is asked of them (`ASKED_IN_TURN`), each turn's in the order given; no turn empty. */
export const inTurn = (plugins: readonly PythonPlugin[], turns: readonly (readonly NamesRole[])[] = ASKED_IN_TURN): PythonPlugin[][] =>
  turns.map((roles) => plugins.filter((p) => roles.includes(namesRoleOf(p)))).filter((turn) => turn.length > 0);

/** Where a name is asked, in the order it is: "at PubChem and Nikkaji", "in Names dictionary, then at PubChem". */
export function whereAsked(plugins: readonly PythonPlugin[], turns: readonly (readonly NamesRole[])[] = ASKED_IN_TURN): string {
  const said = (word: string, ps: readonly PythonPlugin[]) => (ps.length ? [`${word} ${listSaid(ps.map((p) => p.name))}`] : []);
  return inTurn(plugins, turns)
    .map((turn) => listSaid([...said("in", turn.filter(isHere)), ...said("at", turn.filter((p) => !isHere(p)))]))
    .join(", then ");
}

/** The question asked the first time a name is looked up: where it goes, and that nothing else does. */
export function lookupConsentOf(p: PythonPlugin): ConsentRequest {
  const hosts = lookupHosts(p);
  return {
    purpose: lookupPurpose(p.id, hosts),
    title: `Look names up at ${listSaid(hosts)}, for ${p.name}?`,
    detail: "Each name you choose to look up goes there. Nothing else does.",
    sources: [`${p.name}: ${hosts.join(", ")}`],
    hosts: [...hosts],
  };
}

/** What a look-up under way says and goes by: where the name is asked (`whereAsked`), and the purposes it may go out for - none for a dictionary on this computer. */
export type LookUpAsked = { where: string; purposes: readonly string[] };

/** A look-up of `plugins`, as it is said while it goes on. */
export const lookUpAsked = (plugins: readonly PythonPlugin[]): LookUpAsked => ({
  where: whereAsked(plugins),
  purposes: plugins.filter((p) => !isHere(p)).map((p) => lookupPurpose(p.id, lookupHosts(p))),
});

/**
 * The plugins of `finders` (those that fill a names role, in Meno's order) a text is asked of: each whose declaration it fits - every
 * one that declares none - never one for an empty text, nor for a reaction SMILES, which is no compound's name.
 */
export const fitting = (text: string, finders: readonly PythonPlugin[]): PythonPlugin[] => (isReactionSmiles(text) ? [] : finders).filter((p) => fits(text, p.roleAccepts?.[namesRoleOf(p)]));

/** Defined and undefined, each a count. */
type Pair = { defined: number; undefined: number };

/** A compound found by its name, as the service gives it. */
export type NamedStructure = {
  /** The service's own id for it, as the service writes it: "CID 2244". */
  id: string;
  /** Its page at the service: https, on a host the plugin names; none in a dictionary on this computer. */
  page?: string;
  /** What the service calls it. */
  title: string;
  /** Its structure, one of the two: with its configurations and isotopes, as the service gives it. */
  smiles?: string;
  /** Its structure as a MOL block, a drawing - where the service gives that rather than a SMILES. */
  molblock?: string;
  /** Its formula: the service's - or, where it gave the structure alone (`structureOnly`), Meno's reading of it, where Meno could read it. */
  formula?: string;
  charge?: number;
  centres?: Pair;
  doubleBonds?: Pair;
  /** Covalently bound units. */
  parts?: number;
  /** Under this name are entries of this one compound that contradict each other's configuration, and nothing there tells which is meant: each of them says so. */
  configurationDiffers?: true;
  /** The service gave its structure alone: what else is said of it Meno worked out (./foundWorkedOut) - nothing to check it against. */
  structureOnly?: true;
};

/** An entry under the name that could not be looked up now, whatever it is: its id and name, as the service writes them. */
export type Unasked = { id: string; title: string };

/**
 * What a lookup found: the first matches, how many more the service has,
 * and which entries could not be looked up now (`unasked`: none, and what
 * was found is whole; not there, and the plugin does not say); none by this
 * name; or an error, in the plugin's words.
 */
export type NameFound = { found: NamedStructure[]; more: number; unasked?: Unasked[] } | { none: true } | { error: string };

/**
 * Whether an answer is known to be whole, so that it may be kept and given
 * again: none by that name, or compounds found by a plugin that says none
 * was left out. A plugin that does not say may have left some out.
 */
export const isWhole = (a: NameFound): boolean => "none" in a || ("found" in a && a.unasked?.length === 0);

/** Who answered: a plugin that looks names up, by its id and name. */
export type Finder = { id: string; name: string };

/** One plugin's answer to a name looked up of several: who, and what it found. */
export type Answer = { by: Finder; found: NameFound };

/** A compound found, with who found it. */
export type FoundBy = { f: NamedStructure; by: Finder };

/** Every compound the answers found, in the plugins' order, each in its service's order. */
export const foundIn = (answers: readonly Answer[]): FoundBy[] => answers.flatMap((a) => ("found" in a.found ? a.found.found.map((f) => ({ f, by: a.by })) : []));

/** How many entries under the name could not be looked up now, by all the answers. */
export const unaskedIn = (answers: readonly Answer[]): number => answers.reduce((n, a) => n + ("found" in a.found ? (a.found.unasked?.length ?? 0) : 0), 0);

/** The one compound found among all the answers, drawn with nothing to choose - none where several were, or where another could not be looked up or contradicts its configuration: it is offered then, so that it is not taken for the only one. */
export function onlyFound(answers: readonly Answer[]): FoundBy | null {
  const all = foundIn(answers);
  return all.length === 1 && !unaskedIn(answers) && !all[0].f.configurationDiffers ? all[0] : null;
}

/** That `n` entries under the name could not be looked up now. */
export const unaskedSaid = (n: number) => `${n} more could not be looked up now`;

/** What Meno does not read of a plugin's answer. */
export const NOT_READ = "The plugin that looks names up gave what Meno does not read";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const count = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= COUNT_MOST;
const text = (v: unknown, most: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= most;

/** A page at the service: https, on one of `hosts` exactly, with no port and no one's name in it. */
function pageOk(page: unknown, hosts: readonly string[]): page is string {
  if (typeof page !== "string" || page.length > 2000) return false;
  try {
    const u = new URL(page);
    return u.protocol === "https:" && hosts.includes(u.hostname) && !u.port && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** A record's page as it is kept: one that is right (`pageOk`) - or, of a plugin that names no hosts, none, and the record none where it gives one; null where it is amiss. */
const pageOf = (page: unknown, hosts: readonly string[]): { page?: string } | null => (hosts.length ? (pageOk(page, hosts) ? { page } : null) : page === undefined ? {} : null);

/** Defined and undefined, each a count, as read. */
function pairOf(v: unknown): Pair | null {
  return isRecord(v) && count(v.defined) && count(v.undefined) ? { defined: v.defined, undefined: v.undefined } : null;
}

/** What the service may say of a compound besides its structure: all of it, or none. */
const TOLD = ["formula", "charge", "centres", "doubleBonds", "parts"] as const;

/**
 * One compound, read strictly; null where anything of it is amiss. Its
 * structure is a SMILES or a MOL block, one of them; what is said of it
 * besides - formula, charge, stereo and parts - all given, or none
 * (`structureOnly`): a record with some of it is amiss. That the entries
 * differ on its configuration is said by true, or not at all.
 */
function namedOf(v: unknown, hosts: readonly string[]): NamedStructure | null {
  if (!isRecord(v)) return null;
  const page = pageOf(v.page, hosts);
  if (!text(v.id, ID_MOST) || !page || !text(v.title, TITLE_MOST)) return null;
  const smiles = v.smiles !== undefined;
  const block = v.molblock !== undefined;
  if (smiles === block || (smiles && !text(v.smiles, SMILES_MOST)) || (block && !text(v.molblock, MOLBLOCK_MOST))) return null;
  if (v.configurationDiffers !== undefined && v.configurationDiffers !== true) return null;
  const structure = { ...(smiles ? { smiles: v.smiles as string } : { molblock: v.molblock as string }), ...(v.configurationDiffers ? { configurationDiffers: true as const } : {}) };
  const given = TOLD.filter((k) => v[k] !== undefined).length;
  if (!given) return { id: v.id, ...page, title: v.title, ...structure, structureOnly: true };
  // (some given and not all: refused below, each read strictly)
  const centres = pairOf(v.centres);
  const doubleBonds = pairOf(v.doubleBonds);
  if (!text(v.formula, FORMULA_MOST)) return null;
  if (typeof v.charge !== "number" || !Number.isInteger(v.charge) || Math.abs(v.charge) > COUNT_MOST || !centres || !doubleBonds || !count(v.parts) || v.parts < 1) return null;
  return { id: v.id, ...page, title: v.title, ...structure, formula: v.formula, charge: v.charge, centres, doubleBonds, parts: v.parts };
}

/** The entries a plugin could not look up now, read strictly: each its id and name, no id twice; null where anything is amiss. */
function unaskedOf(v: unknown): Unasked[] | null {
  if (!Array.isArray(v) || !count(v.length)) return null;
  const read = v.map((e: unknown) => (isRecord(e) && text(e.id, ID_MOST) && text(e.title, TITLE_MOST) ? { id: e.id, title: e.title } : null));
  return read.every((e) => e !== null) && new Set(read.map((e) => e.id)).size === read.length ? read : null;
}

/**
 * A plugin's answer to `find_name`, read strictly: its matches - at most
 * `most`, each whole, its page on a host the plugin names (and none of one
 * that names no hosts: a dictionary on this computer) - how many more
 * the service has, and the entries it could not look up now, where it says
 * them; none by this name; or its error in its words.
 * Anything else is refused whole (NOT_READ), never guessed at.
 */
export function foundOf(raw: unknown, most: number, hosts: readonly string[]): NameFound {
  if (!isRecord(raw)) throw new Error(NOT_READ);
  const keys = Object.keys(raw);
  if (keys.length === 1 && raw.none === true) return { none: true };
  if (keys.length === 1 && text(raw.error, 2000)) return { error: raw.error };
  // (a plugin made before it could say what it could not look up says nothing of it: read as it was)
  const says = "unasked" in raw;
  const unasked = says ? unaskedOf(raw.unasked) : undefined;
  if (keys.length !== (says ? 3 : 2) || unasked === null || !Array.isArray(raw.found) || !count(raw.more)) throw new Error(NOT_READ);
  if (!raw.found.length || raw.found.length > most) throw new Error(NOT_READ);
  const found = raw.found.map((v) => namedOf(v, hosts));
  if (found.some((f) => !f) || new Set(found.map((f) => f!.id)).size !== found.length) throw new Error(NOT_READ);
  return { found: found as NamedStructure[], more: raw.more, ...(unasked ? { unasked } : {}) };
}

/** A formula read: each element's count, and its charge. */
export type Formula = { counts: ReadonlyMap<string, number>; charge: number };

/** Deuterium and tritium, written as their own symbols: counted as hydrogen. */
const HYDROGEN_ISOTOPES = new Set(["D", "T"]);

/**
 * A formula as a database writes one - Hill order or any other, the charge
 * after it ("C2H3O2-", "Fe+2", "SO4-2"), parts after dots with a count
 * before each ("C2H3O2.Na", "CuO4S.5H2O") - read as counts, never as text.
 * D and T count as hydrogen: no isotope is told apart. Null where it does
 * not read so: a number at its very start ("13CH4" - a count stands only
 * before a part after a dot), a symbol that is no element, brackets,
 * anything else.
 */
export function formulaRead(written: string): Formula | null {
  const counts = new Map<string, number>();
  let charge = 0;
  for (const [i, part] of written.split(".").entries()) {
    const m = /^(\d*)((?:[A-Z][a-z]?\d*)+)([+-]\d*)?$/.exec(part);
    if (!m || (i === 0 && m[1])) return null;
    const times = m[1] ? Number(m[1]) : 1;
    if (!times) return null;
    for (const [, symbol, n] of m[2].matchAll(/([A-Z][a-z]?)(\d*)/g)) {
      const el = HYDROGEN_ISOTOPES.has(symbol) ? "H" : symbol;
      if (!isElementSymbol(el)) return null;
      const k = n ? Number(n) : 1;
      if (!k) return null;
      counts.set(el, (counts.get(el) ?? 0) + times * k);
    }
    if (m[3]) charge += times * (m[3][0] === "-" ? -1 : 1) * (m[3].length > 1 ? Number(m[3].slice(1)) : 1);
  }
  return counts.size ? { counts, charge } : null;
}

/**
 * What Meno reads a drawing as: each element's count - its hydrogens too, drawn or not, a repeat unit's atoms as often as its count
 * says - and its charge; null where an atom is no element, or a unit's count is not stated (./repeatUnits). `hs`: the hydrogens each
 * atom has undrawn, by its id, where they are not those Meno counts (./readSince).
 */
export function formulaOfDrawn(model: Model, hs: ReadonlyMap<number, number> = undrawnHydrogens(model)): Formula | null {
  const units = timesOf(model);
  if ("why" in units) return null;
  const read = readIn(model);
  const counts = new Map<string, number>();
  let charge = 0;
  // (the star at the middle of a ring or chain a metal binds by its face is no atom)
  const middles = new Set(model.bonds.flatMap((b) => (b.endpoints?.length ? [b.a, b.b] : [])));
  for (const a of model.atoms) {
    if (a.el === "*" && middles.has(a.id)) continue;
    const el = HYDROGEN_ISOTOPES.has(a.el) ? "H" : a.el;
    if (!isElementSymbol(el) || a.abbrev || (el === a.el && !isElementSymbol(read(a)))) return null;
    const times = units.times.get(a.id) ?? 1;
    counts.set(el, (counts.get(el) ?? 0) + times);
    const h = hs.get(a.id) ?? 0;
    if (h) counts.set("H", (counts.get("H") ?? 0) + times * h);
    charge += times * (a.charge ?? 0);
  }
  return { counts, charge };
}

/** A formula written in Hill order - carbon, hydrogen, then the rest alphabetically; with no carbon, all alphabetically - its charge after it: "C9H8O4", "C2H3O2-", "Na+". */
export function formulaWritten(f: Formula): string {
  const els = [...f.counts.keys()].filter((el) => f.counts.get(el));
  const order = f.counts.get("C") ? ["C", ...(f.counts.get("H") ? ["H"] : []), ...els.filter((e) => e !== "C" && e !== "H").sort()] : els.sort();
  const charge = f.charge ? `${f.charge > 0 ? "+" : "-"}${Math.abs(f.charge) > 1 ? Math.abs(f.charge) : ""}` : "";
  return order.map((el) => `${el}${f.counts.get(el)! > 1 ? f.counts.get(el) : ""}`).join("") + charge;
}

/** Whether two formulae are alike: the same elements, each as many, and the same charge. */
const alike = (a: Formula, b: Formula) => a.charge === b.charge && a.counts.size === b.counts.size && [...a.counts].every(([el, n]) => b.counts.get(el) === n);

/**
 * Why what was found is not drawn, or null where it may be: the structure
 * Meno reads from its SMILES (`drawn`) must have the formula and charge the
 * service gives - in words that put the fault on neither side. A formula
 * Meno cannot read is said so, never "unlike".
 */
export function notDrawnWhy(drawn: Model, found: NamedStructure, service: string): string | null {
  // (its structure alone given: what is said of it is Meno's own reading - nothing of the service's to compare)
  if (found.structureOnly || found.formula === undefined || found.charge === undefined) return null;
  // (their formula quoted as they wrote it - spaces about it aside - never as Meno would write it)
  const written = found.formula.trim();
  const theirs = formulaRead(written);
  if (!theirs) return `Meno does not read ${service}'s formula for ${found.title}, ${written}: not drawn.`;
  const ours = formulaOfDrawn(drawn);
  if (!ours) return `Meno does not read ${service}'s structure for ${found.title} as a formula: not drawn.`;
  const given = { counts: theirs.counts, charge: found.charge };
  // (the charge the formula writes, where it writes one, is the record's too)
  if (theirs.charge !== found.charge && theirs.charge !== 0) return `${service} gives ${found.title} the formula ${written} and the charge ${chargeSaid(found.charge)}: not drawn.`;
  if (alike(ours, given)) return null;
  // (a charge the record gives that its formula does not write: said beside it)
  const charge = found.charge && !theirs.charge ? `, charge ${chargeSaid(found.charge)}` : "";
  return `Meno reads ${service}'s structure for ${found.title} as ${formulaWritten(ours)}; ${service}'s formula is ${written}${charge}. Not drawn.`;
}

/** A charge as a chemist says it: "+1", "−2", "0". */
const chargeSaid = (c: number) => (c ? `${c > 0 ? "+" : "−"}${Math.abs(c)}` : "0");

/** What is not plain about a compound found, in words: that the entries of the name differ on its configuration, first, as the row's end may be cut; its stereo left undefined, its parts, its charge. */
export function foundNotes(f: NamedStructure): string[] {
  const of = (p: Pair | undefined, one: string, many: string) =>
    p?.undefined ? `${p.undefined} of ${p.defined + p.undefined} ${p.defined + p.undefined === 1 ? one : many} not defined` : "";
  return [
    f.configurationDiffers ? "Entries differ on the configuration" : "",
    of(f.centres, "stereocentre", "stereocentres"),
    of(f.doubleBonds, "stereo double bond", "stereo double bonds"),
    (f.parts ?? 1) > 1 ? `${f.parts} parts` : "",
    f.charge ? `charge ${chargeSaid(f.charge)}` : "",
  ].filter(Boolean);
}

/** The undo step's name for a compound drawn from what was found: "Add aspirin (CID 2244)". */
export const addedName = (f: NamedStructure) => `Add ${f.title} (${f.id})`;
