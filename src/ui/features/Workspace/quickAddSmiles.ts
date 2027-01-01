/** A SMILES read from Quick Add's field (./QuickAdd), plain, to be tested without a page. */
import { patternSaid, type PatternReading } from "./quickAddPattern";
import { NoPlugin, type ChemState } from "../../../lib/roles/worker";
import type { RoleId } from "../../../lib/plugins/roles";
import { firstSetUpStep, type FirstSetUpCard } from "../../../lib/plugins/setUpCard";
import { formulaCharged, resolve, sameFormula, type Reading } from "./chem/resolve";
import type { NameShown } from "./chem/namesAnswered";
import type { OrbitalForm } from "../../../lib/chem/orbitals";
import { orbitalName, orbitalNamed } from "./utils/orbitals";
import { groupRead, groupsBeside, spiroBeside } from "./utils/grow";
import { plainlyNoSmiles } from "./utils/looksLikeSmiles";
import { noCompoundSaid, readsAsName } from "./utils/readsAsName";
import { failureSaid } from "../../../lib/plugins/failureSaid";
import { formulaNotReadSaid } from "../../../lib/chem/formulaNotRead";
import { chargeWritten } from "../../../lib/chem/chargeWritten";
import { isCommonCompound } from "../../../lib/chem/reagents";
import { SmilesNotRead } from "../../../lib/chem/smilesWhy";
import { listSaid, onlyFound, unaskedIn, unaskedSaid, type Answer, type FoundBy, type LookUpAsked } from "./chem/nameLookup";

/**
 * What came of it: drawn (null), or why not - and, where no plugin here reads it, the role the plugins online are offered for
 * (./RoleOffer); and, where Meno's reader refused it, the characters at fault (`place`: from `at`, `length` of them, in the SMILES read).
 */
export type SmilesRead = null | { error: string; needs: RoleId | null; place?: { at: number; length: number } };

/**
 * A SMILES read and drawn (`onSmiles`), or why not - where Meno's own reader refused it, its words and where (lib/chem/smilesWhy
 * `SmilesNotRead`). Read again once the plugin offered for it is added (./RoleOffer `done`): what was typed is drawn then, not typed
 * again. A name of the dictionary's drawn likewise, said as a compound (`where`). A text that is a name with a slip in it more than a SMILES
 * with one (utils/readsAsName), or plainly none (utils/looksLikeSmiles `plainlyNoSmiles`: rt, 10%), is said to be no name Meno has: the reader's fault in it would be a letter of the name.
 */
export async function readSmiles(smiles: string, onSmiles: (smiles: string) => Promise<void>, plugin: string, where: "SMILES" | "compound" = "SMILES"): Promise<SmilesRead> {
  try {
    await onSmiles(smiles);
    return null;
  } catch (err) {
    const said = notDrawnSaid(err, where, plugin);
    // (a complex's formula is no SMILES with a slip in it: what of it is not read, said of the formula)
    const formula = err instanceof SmilesNotRead && where === "SMILES" ? formulaNotReadSaid(smiles) : null;
    if (formula) return { ...said, error: formula.said, ...(formula.place ? { place: formula.place } : {}) };
    if (err instanceof SmilesNotRead && where === "SMILES" && (plainlyNoSmiles(smiles) || readsAsName(smiles))) return { ...said, error: noCompoundSaid(smiles) };
    return err instanceof SmilesNotRead ? { ...said, place: { at: err.at, length: err.length } } : said;
  }
}

/**
 * Where in the field (`value`, as it stands now) the characters at fault in a SMILES refused lie (`place`, in `smiles`, the field's
 * text trimmed as it was read): the field's own start and end, to be selected - none where the field holds other text by now.
 */
export function faultInField(value: string, smiles: string, place: { at: number; length: number }): [number, number] | null {
  if (value.trim() !== smiles) return null;
  const lead = value.length - value.trimStart().length;
  const start = Math.min(lead + place.at, lead + smiles.length);
  return [start, Math.min(start + place.length, lead + smiles.length)];
}

/**
 * Why a structure asked for in Quick Add - a SMILES typed, a compound found by its name - was not drawn: in
 * Meno's words where they say why ("This SMILES could not be read: …"); where no plugin here draws it, that one
 * is needed, with the plugins online that do (./RoleOffer); else by what kind of failure it was, for `plugin`
 * by its name (lib/plugins/failureSaid).
 */
export function notDrawnSaid(err: unknown, where: "SMILES" | "compound", plugin: string): { error: string; needs: RoleId | null } {
  return { error: failureSaid(err, where, plugin), needs: err instanceof NoPlugin ? err.role : null };
}

/**
 * The plugin offered for the SMILES typed added (./RoleOffer `done`): what
 * was typed read again, and drawn - unless the field is empty, or a read is
 * under way already; then the offer and what it said only let go.
 */
export function afterAdded(typed: string, reading: boolean, read: (smiles: string) => void, letGo: () => void): void {
  const smiles = typed.trim();
  if (smiles && !reading) read(smiles);
  else letGo();
}

/**
 * The plugin offered under the field added (./RoleOffer `done`): where it was offered for a compound found by its
 * name (`found`), that compound drawn - not looked up again; where it was for looking names up, the offer let go
 * (a name is looked up only on the chemist's Enter); else what was typed read again (`afterAdded`).
 */
export function offerDone<F>(needs: RoleId, found: F | null, typed: string, reading: boolean, does: { read: (smiles: string) => void; draw: (found: F) => void; letGo: () => void }): void {
  if (needs === "names") does.letGo();
  else if (found) does.draw(found);
  else afterAdded(typed, reading, does.read, does.letGo);
}

/** A template of the chemist's own whose name is typed in the field (utils/templates), read beside what else the text is: by its id, its name as it was given it, and its formula ("" for none). */
export type TemplateReading = { typed: string; as: "template"; id: string; name: string; formula: string };

/** A part of a PDB entry on the page named in the field (utils/entryTyped): what it is called - HIS 57 (A), Chain B - and its residues. */
export type PartReading = { typed: string; as: "part"; name: string; residues: readonly number[] };

/** The text itself, set as words: over the arrow the field is for (`over`), or where it is aimed (utils/wordsTyped). */
export type WordsReading = { typed: string; as: "words"; over: boolean };

/** A compound the text typed is the name of, as Meno reads it (lib/chem/names): its structure, the name Meno itself writes for it (`name`; none: the one typed), and its formula, the charge with it. Of a name that leaves something open, one of several. */
export type NameReading = { typed: string; as: "name"; smiles: string; name?: string; formula: string };

/** What the field does with a text as words: read beside what else it is (`others`) - and whether they come before that (`first`) - and, on Enter, set on the page (utils/wordsTyped `wordsTyped`). */
export type WordsTyped = { read: (text: string, others: readonly FieldReading[]) => { reading: WordsReading; first: boolean } | null; draw: (r: WordsReading) => void };

/** What the field does with a template's name typed in it: read - and whether it is written as the name is, in its capitals (`exact`) - and, on Enter, put down whole as it was laid (utils/quickAddSmiles `templateTyped`). */
export type TemplateTyped = { read: (text: string) => { reading: TemplateReading; exact: boolean } | null; draw: (r: TemplateReading) => void };

/** What the field does with a part of an entry named in it: read - and whether it comes before what else the text is (`first`: the entry aimed at) - and, on Enter, selected (utils/entryTyped `partTyped`). */
export type PartTyped = { read: (text: string) => { readings: PartReading[]; first: boolean }; draw: (r: PartReading) => void };

/**
 * The rows offered under the field: each reading of the text - offered only
 * where the dictionary has it, or it is a template's name or a part's of an
 * entry on the page, or the text is a
 * group typed (`group`, put where the field is aimed: `fieldReadings`), or
 * where a lookup is offered beside them - and
 * the lookup, last, where a plugin looks names up and the field is not
 * empty: first only where nothing else reads (docs/EDITOR-2D.md, *Quick Add*).
 * `first`: the row chosen until another is - the first, but the lookup's where
 * the text reads as nothing but a peptide's one-letter symbols: EDTA, DTT and
 * TNT are names to nearly all who type them; and none (-1) where the text is one name of several compounds.
 */
export function fieldRows(readings: readonly FieldReading[], lookable: boolean, group: FieldReading | null = null): { offered: readonly FieldReading[]; lookup: boolean; rows: number; first: number } {
  const offered = readings.some((r) => r === group || r.as === "label" || r.as === "ring" || r.as === "peptide" || r.as === "template" || r.as === "part" || r.as === "words" || r.as === "pattern" || r.as === "name") || lookable ? readings : [];
  const letters = offered.filter((r) => r.as === "peptide" && r.letters).length;
  const named = lookable && offered.every((r) => r.as === "pattern" || (r.as === "peptide" && r.letters)) && (letters > 0 || !offered.length);
  return { offered, lookup: lookable, rows: offered.length + (lookable ? 1 : 0), first: named ? offered.length : offered[0]?.as === "name" && offered[1]?.as === "name" ? -1 : 0 };
}

/**
 * What Quick Add's field does with a group typed in it - a ring's size, a group the dictionary has (Ph, OMe, Boc, CO2Et), an
 * element's symbol, a SMILES with its "*" - read by the same reader (chem/resolve) and put where the field is aimed (`on`,
 * utils/fieldAim): joined to an atom by a bond of its own; a ring fused on a bond; drawn whole at a point. Drawn on Enter, nothing
 * before (`draw`); unless it is refused (`refused`: why, said in its chip, and nothing drawn). `inRing`: whether the atom it is aimed
 * at is in a ring already, by which the ring with that atom in it is named (utils/grow `inRingAlready`). The same for Quick Add however it is
 * opened - two clicks on empty page, or Space pressed twice (utils/quickAddSmiles `groupTyped`).
 */
export type GroupTyped = { on: "atom" | "bond" | "point"; draw: (r: GroupReading) => void; inRing?: () => boolean; refused?: (r: GroupReading) => string | null };

/** An orbital's name typed in the field - "p orbital" (utils/orbitals `orbitalNamed`): put on what the field is aimed at, as a group typed is. */
export type OrbitalReading = { typed: string; as: "orbital"; form: OrbitalForm };

/** What the field's text reads as that goes where the field is aimed: a structure, by the one reader of them (chem/resolve), or an orbital. */
export type GroupReading = Reading | OrbitalReading;

/** What the field's text reads as: one of those; or a template, which is put down as it was laid; or a part of an entry, which is selected; or words, set as they are; or a pattern, which selects what it matches (./quickAddPattern). */
export type FieldReading = GroupReading | TemplateReading | PartReading | WordsReading | PatternReading | NameReading;

/** A group typed that cannot be put where the field is aimed: what it is, as its chip names it (`head`, a label in a formula's type where it is one), and why not (`why`). */
export type Refused = { head: string; headIsFormula: boolean; why: string };

/**
 * What the SMILES field's text reads as (chem/resolve): the readings offered under it (`fieldRows`) - the dictionary's, where it takes
 * names (`named`), and a group, where it takes one (`typed`), read by the same reader - as a conversation's grow reads it (utils/grow
 * `groupRead`). The group typed (`group`), drawn by `typed`'s
 * `draw` - on an atom, the first reading, the rest what else the text could be, drawn on their own; on a bond or at a point, a ring,
 * or else a group only where nothing else reads: a SMILES or a molecule the dictionary has is drawn on its own, as before. Refused
 * (`refused`): no reading offered, its chip says why, and Enter draws nothing - as for a SMILES with a "*" that cannot be read. Read as
 * it is typed, and nothing more: nothing is shown on the page before Enter.
 *
 * A ring's size on an atom is two things: the ring joined to it by a bond, first, and the ring the atom is itself in, after it (*Spiro
 * ring of 5*, or *Ring of 5 with this atom* where the atom is in no ring yet: utils/grow `spiroBeside`). Where the atom has room for the first alone, why the second is not offered (`beside`), said as
 * what is refused is; Enter draws the first all the same.
 *
 * A peptide's line of symbols (chem/resolve) is drawn on its own, wherever the field is aimed; one of one-letter symbols comes after
 * whatever else the text is, a group too. Where a symbol of a line is not known, that is said the same way (`beside`), with no
 * reading: a name such as Glu-urea-Lys may still be looked up.
 *
 * A template's name (`templates`), typed as it was given, is the template first, and what else the text is beside it - never refused,
 * wherever the field is aimed; typed in other capitals, it comes after what else the text is, as a label is (Ph, with one named "ph"),
 * but before a common compound of that name (lib/chem/commonCompounds): cholesterol, with one named "Cholesterol".
 *
 * A part of an entry (`parts`) comes first where the entry is what the field is aimed at, else last; a text that names one is never refused.
 *
 * Words (`words`): over an arrow any text is that arrow's words, first - but after a SMILES that is nothing else, a step to put in there -
 * with what else it is beside it; at a point, a text that is plainly no structure (rt, 10%, reflux). Never refused.
 */
export function fieldReadings(text: string, named: boolean, typed?: GroupTyped, templates?: TemplateTyped, parts?: PartTyped, words?: WordsTyped): FieldRead {
  const read = structuresOrParts(text, named, typed, templates, parts);
  const w = words?.read(text, read.readings) ?? null;
  if (!w) return read;
  return { readings: w.first ? [w.reading, ...read.readings] : [...read.readings, w.reading], group: read.refused ? null : read.group, refused: null };
}

/** The rows a name read by Meno gives (`useNameRead`), in the order it was read: none where it was not. */
export function nameReadings(typed: string, read: NameShown | null): NameReading[] {
  if (!read || !("readings" in read)) return [];
  return read.readings.map(({ smiles, name }) => {
    const structure = resolve(smiles, "molecule").readings.find((r) => r.as !== "peptide");
    return { typed, as: "name", smiles, ...(name ? { name } : {}), formula: structure ? formulaCharged(structure) : "" };
  });
}

/** `read` with the compounds the text is the name of: before the text set as words at a point, after the words of an arrow the field is over. */
export function withNames(read: FieldRead, names: readonly NameReading[]): FieldRead {
  if (!names.length) return read;
  const words = read.readings.findIndex((r) => r.as === "words" && !r.over);
  const at = words < 0 ? read.readings.length : words;
  return { ...read, readings: [...read.readings.slice(0, at), ...names, ...read.readings.slice(at)] };
}

/** `fieldReadings` of what is no words: what would be drawn, and a part of an entry. */
function structuresOrParts(text: string, named: boolean, typed?: GroupTyped, templates?: TemplateTyped, parts?: PartTyped): FieldRead {
  const others = drawnReadings(text, named, typed, templates);
  const { readings: of, first } = parts?.read(text) ?? { readings: [], first: false };
  if (!of.length) return others;
  return { readings: first ? [...of, ...others.readings] : [...others.readings, ...of], group: others.refused ? null : others.group, refused: null, ...(others.beside && !first ? { beside: others.beside } : {}) };
}

/** What the field's text reads as, the first what Enter does; the group among them; why it cannot go there; and why a ring's second reading is not offered. */
export type FieldRead = { readings: readonly FieldReading[]; group: GroupReading | null; refused: Refused | null; beside?: Refused };

/** `fieldReadings` of what the text would put on the page: structures, an orbital, and a template. */
function drawnReadings(text: string, named: boolean, typed?: GroupTyped, templates?: TemplateTyped): FieldRead {
  const others = structureReadings(text, named, typed);
  const template = templates?.read(text) ?? null;
  if (!template) return others;
  // (typed as it was given it is the template: nothing is said of a ring it might have been)
  if (template.exact) return { readings: [template.reading, ...others.readings], group: others.refused ? null : others.group, refused: null };
  if (others.refused) return others;
  const compound = others.readings.findIndex((r) => r.as === "label" && isCommonCompound(r.label));
  const at = compound < 0 ? others.readings.length : compound;
  return { ...others, readings: [...others.readings.slice(0, at), template.reading, ...others.readings.slice(at)] };
}

/** `fieldReadings` without the templates: an orbital, by its name, or else the structures the text reads as, by the reader of them. */
function structureReadings(text: string, named: boolean, typed?: GroupTyped): FieldRead {
  // (an orbital's name reads as nothing else)
  const form = typed ? orbitalNamed(text) : null;
  if (form && typed) {
    const orbital: OrbitalReading = { typed: text, as: "orbital", form };
    const why = typed.refused?.(orbital) ?? null;
    return why ? { readings: [], group: orbital, refused: { head: orbitalName(form), headIsFormula: false, why } } : { readings: [orbital], group: orbital, refused: null };
  }
  const { readings: molecules, problem } = named ? resolve(text, "molecule") : { readings: [], problem: undefined };
  const letters = molecules.filter((r) => r.as === "peptide" && r.letters);
  const inRing = () => typed?.inRing?.() ?? false;
  const read = typed && text.trim() ? groupRead(text, typed.on, molecules.length > letters.length, inRing) : null;
  if (!read || !typed) return { readings: molecules, group: null, refused: null, ...(problem ? { beside: { head: text.trim(), headIsFormula: false, why: problem } } : {}) };
  if ("problem" in read) {
    const formula = formulaNotReadSaid(text);
    return { readings: [], group: null, refused: { head: formula ? "Formula" : "SMILES", headIsFormula: false, why: formula?.said ?? read.problem } };
  }
  const refused = refusedAs(read, typed);
  if (refused) return { readings: [], group: read, refused };
  const spiro = spiroBeside(read, typed.on, inRing);
  if (spiro) {
    const beside = refusedAs(spiro, typed);
    return beside ? { readings: [read], group: read, refused: null, beside } : { readings: [read, spiro], group: read, refused: null };
  }
  return { readings: typed.on === "atom" && read.as !== "ring" ? [read, ...groupsBeside(text, typed.on), ...molecules] : [read, ...letters], group: read, refused: null };
}

/** `r` as its chip says it where it cannot go where the field is aimed, or null where it can. */
function refusedAs(r: GroupReading, typed: GroupTyped): Refused | null {
  const why = typed.refused?.(r) ?? null;
  if (!why) return null;
  const { head, headIsFormula } = readingParts(r);
  return { head, headIsFormula, why };
}

/** What Enter does in the field: draws the group typed, or another the text may be there (`beside`: Cys by its C=O), or the ring offered beside it with the atom in it (`spiro`), puts a template down, selects a part of an entry or what a pattern matches, sets the text as words, draws one of several found, looks the text up, draws the dictionary's molecule, or reads the text as a SMILES. */
export type EnterDoes = "name" | "peptide" | "group" | "beside" | "spiro" | "template" | "part" | "words" | "pattern" | "found" | "look up" | "named" | "smiles";

/**
 * What Enter does, with the row `choice` chosen among `rows`, and several
 * found by a lookup on show or not. A lookup is sent only where its row is
 * the one chosen: never by typing, and never in place of a reading - which
 * comes first, chosen till another is. The group typed chosen (`group`,
 * `fieldReadings`) draws it where the field is aimed.
 */
export function enterDoes(rows: ReturnType<typeof fieldRows>, choice: number, several: boolean, group: FieldReading | null = null): EnterDoes {
  if (several) return "found";
  const at = Math.min(choice, Math.max(0, rows.rows - 1));
  if (rows.lookup && at === rows.offered.length) return "look up";
  const r = rows.offered[at];
  if (r?.as === "words" || r?.as === "pattern") return r.as;
  if (r?.as === "ring" && r !== group) return "spiro";
  if (r?.as === "peptide" || r?.as === "name") return r.as;
  // (a group beside the first, joined where that would be; a molecule is attached by none of its atoms)
  if (r?.as === "label" && r !== group && r.group.attach.length) return "beside";
  return r && r === group ? "group" : r?.as === "template" ? "template" : r?.as === "part" ? "part" : r?.as === "label" ? "named" : "smiles";
}

/**
 * Where chemistry stands while it is not ready, in one phrase said the same in each place that says it - the chip at the
 * workspace's corner (./Workspace) and the line under Quick Add's SMILES field (`chemistryLine`): the step its set-up is at -
 * what it downloads coming, how far it has come (`share`, 0 to 1, rounded) or, where that is not known, how much has
 * (`bytes`), else its environment set up - or its being started. None where it is ready, or nothing has asked for it yet (what
 * is said of a plugin missing, or offline, is said as before).
 */
export function chemistryStep(chem: ChemState, share: number | undefined, card?: FirstSetUpCard, bytes?: number): string | null {
  // (the card's phrase: lib/plugins/setUpCard `firstSetUpStep`)
  if (chem.state === "setting-up") return firstSetUpStep(share != null ? "files" : "environment", chem.plugin, share, bytes);
  if (chem.state === "starting") return `Starting ${chem.plugin}`;
  // (the first start's card setting chemistry up: its step, as the card says it)
  if (card?.phase === "going") return firstSetUpStep(card.step, card.plugin?.name, share, bytes);
  return null;
}

/**
 * The one line under the SMILES field: `chemistryStep` as a sentence. A SMILES typed meanwhile waits for none of it: Meno reads and
 * draws it itself (chem/fromSmiles `structureFromSmiles`).
 */
export function chemistryLine(chem: ChemState, share: number | undefined, card?: FirstSetUpCard, bytes?: number): string | null {
  const step = chemistryStep(chem, share, card, bytes);
  return step ? `${step}.` : null;
}

/** The longest line of a peptide written out in its chip, in characters. */
const LINE_SHOWN = 24;

/** What a reading under the SMILES field shows: its name (or "SMILES", or its label, or its formula) and its formula after it, with its charge - none where the head is that formula already. A ring's size, as a molecule the dictionary has: its name - cyclooctane - and formula; one the atom is itself in, its name alone; a template, the name it was given and its formula; a part of an entry, its name; words, that they are text, and where they go. */
export function readingParts(r: FieldReading): { head: string; headIsFormula: boolean; formula: string | null } {
  if (r.as === "words") return { head: r.over ? "Text over the arrow" : "Text", headIsFormula: false, formula: null };
  if (r.as === "part") return { head: r.name, headIsFormula: false, formula: null };
  if (r.as === "pattern") return { head: patternSaid(r), headIsFormula: false, formula: null };
  if (r.as === "template") return { head: r.name, headIsFormula: false, formula: r.formula || null };
  if (r.as === "name") return { head: r.name ?? r.typed.trim(), headIsFormula: false, formula: r.formula || null };
  if (r.as === "orbital") return { head: orbitalName(r.form), headIsFormula: false, formula: null };
  // (the line with the ends it was read with; a long one, which would push its formula out of the chip, by its length)
  if (r.as === "peptide") return { head: r.label.length > LINE_SHOWN ? `${r.ring ? "Cyclic peptide" : "Peptide"} of ${r.residues} residues` : r.label, headIsFormula: false, formula: r.formula };
  const named = r.as === "smiles" ? "SMILES" : (r.as === "label" || r.as === "ring") && r.name ? r.name : null;
  const head = named ?? (r.as === "label" ? r.label : r.formula);
  // (its charge after it, as the list of SMILES has it - chem/nameLookup `formulaWritten` -: the chloride's Cl-, azide's N3-)
  const charge = "group" in r ? r.group.atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0) : 0;
  const written = r.as === "label" && !r.name ? (charge ? chargeWritten(r.label) : { body: r.label, charge }) : null;
  const once = (written != null && written.charge === charge && sameFormula(written.body, r.formula)) || (r.as === "ring" && r.spiro);
  return { head, headIsFormula: named === null, formula: once ? null : formulaCharged(r) };
}

/** What a reading under the SMILES field shows, as words: its name for assistive technology (`readingParts`). */
export function readingSaid(r: FieldReading): string {
  const { head, formula } = readingParts(r);
  return formula ? `${head} \u00b7 ${formula}` : head;
}

/**
 * One Quick Add, as a look-up sent from it hears of it: Escape pressed while
 * it was open (`cancelled`) - the look-up let go; or closed some other way
 * (`closed`) - a press elsewhere, a turn of the wheel, a choice, another
 * opened - the look-up going on, its answer no longer the field's. The
 * look-up under way, while there is one (`under`): so that Escape lets it
 * go at its plugins too, and the page says it goes on once the field that
 * said so is gone. `drawing`: the structure being laid out for it, let go
 * of with it (`letGoOf`) - or alone, by Stop in the field or by another
 * text typed there.
 */
export type QuickAddAsk = { cancelled: boolean; closed: boolean; under?: LookUpUnderWay | null; drawing?: AbortController | null };

/** What a Quick Add still waits for let go of, nothing of it to come any more. */
export function letGoOf(ask: QuickAddAsk): void {
  ask.cancelled = true;
  ask.drawing?.abort();
}

/** A name being looked up: the name, where, and the purposes it goes out for, which the network's card for it goes by (./chem/nameLookup `LookUpAsked`), since when, how it is let go of, and its end - answered and drawn or said, or let go of. */
export type LookUpUnderWay = LookUpAsked & { name: string; since: number; stop: () => void; done: Promise<void> };

export const quickAddAsk = (): QuickAddAsk => ({ cancelled: false, closed: false });

/**
 * Quick Add closed: by Escape the look-up it is waiting for let go; by
 * anything else, only closed (./quickAddLeave), and the look-up under way
 * then handed to the page (`goesOn`), once, to say that it goes on.
 */
export function quickAddClosed(ask: QuickAddAsk, by: "escape" | "elsewhere", goesOn?: (under: LookUpUnderWay) => void): void {
  if (ask.closed) return;
  ask.closed = true;
  if (by === "escape") {
    letGoOf(ask);
    ask.under?.stop();
  } else if (ask.under) goesOn?.(ask.under);
}

/**
 * A name sent to be looked up from Quick Add's field (docs/EDITOR-2D.md
 * *Quick Add*), of every plugin that takes it, their answers come together
 * (`look`). Dropped where another has been asked since (`current`), or
 * Escape let it go. With the field still open, it is the field's
 * (`inField`: one compound found among them all drawn, several offered,
 * none or errors said under it). With Quick Add closed by anything else,
 * one compound found among them all is drawn (`draw`) - put down where
 * Quick Add was opened (utils/quickAddSmiles `putDownFound`) - and anything
 * else is said on the page, as the chemistry's line says what was asked and
 * did not come (`say`; `lookedUpNotAdded`). While it goes on it is its
 * Quick Add's `under`: let go of there (`stop`) - by Escape, another text,
 * Stop in the field or on the page - it is let go of at its plugins too
 * (the signal `look` is given), and what comes of it is dropped. Done once
 * what came is drawn, offered or said.
 */
export function sendLookUp(
  name: string,
  asked: LookUpAsked,
  look: (signal: AbortSignal) => Promise<Answer[]>,
  ask: QuickAddAsk,
  current: () => boolean,
  to: LookedUpTo,
): Promise<void> {
  const going = new AbortController();
  const stop = () => {
    // (its Quick Add closed: nothing else of it to come, so a compound being drawn is dropped too)
    if (ask.closed) letGoOf(ask);
    going.abort();
  };
  const done = lookedUp(name, look(going.signal), ask, () => current() && !going.signal.aborted, to).finally(() => {
    if (ask.under === under) ask.under = null;
  });
  const under: LookUpUnderWay = { ...asked, name, since: Date.now(), stop, done };
  ask.under = under;
  return done;
}

/** Where what a look-up brings goes: to the field, drawn, or said on the page. */
type LookedUpTo = { inField: (answers: Answer[]) => void | Promise<void>; draw: (found: FoundBy) => void | Promise<void>; say: (words: string) => void };

/** What a look-up sent brought, given where it goes (`sendLookUp`). */
async function lookedUp(
  name: string,
  look: Promise<Answer[]>,
  ask: QuickAddAsk,
  current: () => boolean,
  to: LookedUpTo,
): Promise<void> {
  const answers = await look;
  if (!current() || ask.cancelled) return;
  if (!ask.closed) return to.inField(answers);
  const only = onlyFound(answers);
  if (only) return to.draw(only);
  to.say(lookedUpNotAdded(name, answers));
}

/** "has" of one, "have" of several. */
const has = (names: readonly string[]) => (names.length === 1 ? "has" : "have");

/**
 * What is said of the answers to a name looked up, besides the compounds
 * found (`foundIn`): which services have none by this name - "PubChem has
 * no compound by this name", "PubChem and Nikkaji have …" - and each error,
 * in its plugin's words, after its name where several were asked and it
 * does not begin with it. Each a
 * line under the field, in the order of the answers: none first, then
 * errors.
 */
export function answersSaid(answers: readonly Answer[]): { none: string | null; errors: string[] } {
  const none = answers.filter((a) => "none" in a.found).map((a) => a.by.name);
  const errors = answers.flatMap((a) => ("error" in a.found ? [answers.length > 1 && !a.found.error.startsWith(a.by.name) ? `${a.by.name}: ${a.found.error}` : a.found.error] : []));
  return { none: none.length ? `${listSaid(none)} ${has(none)} no compound by this name` : null, errors };
}

/**
 * What is said on the page where a name looked up from a Quick Add closed
 * since brought no structure: none by that name, several, or one where
 * another could not be looked up - to be chosen among only in the field,
 * so looked up again - or why not, in the words the
 * field would say it in; of each service asked, by its name.
 */
export function lookedUpNotAdded(name: string, answers: readonly Answer[]): string {
  const found = answers.filter((a) => "found" in a.found);
  if (found.length) {
    const count = found.reduce((n, a) => n + ("found" in a.found ? a.found.found.length + a.found.more : 0), 0);
    const by = found.map((a) => a.by.name);
    const unasked = unaskedIn(answers);
    return `“${name}” was not added: ${listSaid(by)} ${has(by)} ${count} ${count === 1 ? "compound" : "compounds"} by this name${unasked ? `, and ${unaskedSaid(unasked)}` : ""}; look it up again to choose one.`;
  }
  const { none, errors } = answersSaid(answers);
  const said = [...(none ? [`${none}.`] : []), ...errors];
  return `“${name}” was not added: ${said.join(" ")}`;
}
