/** A SMILES read from Quick Add's field (./QuickAdd), plain, to be tested without a page. */
import { NoPlugin, type ChemState } from "../../../lib/roles/worker";
import type { RoleId } from "../../../lib/plugins/roles";
import { firstSetUpStep, type FirstSetUpCard } from "../../../lib/plugins/firstSetUp";
import { groupFormula, resolve, ringReading, sameFormula, type Reading } from "./chem/resolve";
import { structureFormula, type GroupStructure } from "../../../lib/chem/ligands";
import { failureSaid } from "../../../lib/plugins/failureSaid";
import { SmilesNotRead } from "../../../lib/chem/smilesWhy";
import { foundIn, listSaid, type Answer, type FoundBy } from "./chem/nameLookup";

/**
 * What came of it: drawn (null), or why not - and, where no plugin here reads it, the role the plugins online are offered for
 * (./RoleOffer); and, where Meno's reader refused it, the characters at fault (`place`: from `at`, `length` of them, in the SMILES read).
 */
export type SmilesRead = null | { error: string; needs: RoleId | null; place?: { at: number; length: number } };

/**
 * A SMILES read and drawn (`onSmiles`), or why not - where Meno's own reader refused it, its words and where (lib/chem/smilesWhy
 * `SmilesNotRead`). Read again once the plugin offered for it is added (./RoleOffer `done`): what was typed is drawn then, not typed
 * again.
 */
export async function readSmiles(smiles: string, onSmiles: (smiles: string) => Promise<void>, plugin: string): Promise<SmilesRead> {
  try {
    await onSmiles(smiles);
    return null;
  } catch (err) {
    const said = notDrawnSaid(err, "SMILES", plugin);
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

/**
 * The rows offered under the field: each reading of the text - offered only
 * where the dictionary has it, or the text is a group typed (`group`, put
 * where the field is aimed: `fieldReadings`), or where a lookup is offered
 * beside them - and
 * the lookup, last, where a plugin looks names up and the field is not
 * empty: first only where nothing else reads (docs/EDITOR-2D.md, *Quick Add*).
 */
export function fieldRows(readings: readonly Reading[], lookable: boolean, group: Reading | null = null): { offered: readonly Reading[]; lookup: boolean; rows: number } {
  const offered = readings.some((r) => r === group || r.as === "label" || r.as === "ring") || lookable ? readings : [];
  return { offered, lookup: lookable, rows: offered.length + (lookable ? 1 : 0) };
}

/**
 * What Quick Add's field does with a group typed in it - a ring's size, a group the dictionary has (Ph, OMe, Boc, CO2Et), an
 * element's symbol, a SMILES with its "*" - read by the same reader (chem/resolve) and put where the field is aimed (`on`,
 * utils/fieldAim): joined to an atom by a bond of its own; a ring fused on a bond; drawn whole at a point. Drawn on Enter, nothing
 * before (`draw`); unless it is refused (`refused`: why, said in its chip, and nothing drawn). The same for Quick Add however it is
 * opened - two clicks on empty page, or Space pressed twice (utils/quickAddSmiles `groupTyped`).
 */
export type GroupTyped = { on: "atom" | "bond" | "point"; draw: (r: Reading) => void; refused?: (r: Reading) => string | null };

/** A group typed that cannot be put where the field is aimed: what it is, as its chip names it (`head`, a label in a formula's type where it is one), and why not (`why`). */
export type Refused = { head: string; headIsFormula: boolean; why: string };

/**
 * What the SMILES field's text reads as (chem/resolve): the readings offered under it (`fieldRows`) - the dictionary's, where it takes
 * names (`named`), and a group, where it takes one (`typed`), read by the same reader. The group typed (`group`), drawn by `typed`'s
 * `draw` - on an atom, the first reading, the rest what else the text could be, drawn on their own; on a bond or at a point, a ring,
 * or else a group only where nothing else reads: a SMILES or a molecule the dictionary has is drawn on its own, as before. Refused
 * (`refused`): no reading offered, its chip says why, and Enter draws nothing - as for a SMILES with a "*" that cannot be read. Read as
 * it is typed, and nothing more: nothing is shown on the page before Enter.
 */
export function fieldReadings(text: string, named: boolean, typed?: GroupTyped): { readings: readonly Reading[]; group: Reading | null; refused: Refused | null } {
  const molecules = named ? resolve(text, "molecule").readings : [];
  const read = typed && text.trim() ? groupOn(text, typed.on, molecules.length > 0) : null;
  if (!read || !typed) return { readings: molecules, group: null, refused: null };
  if ("problem" in read) return { readings: [], group: null, refused: { head: "SMILES", headIsFormula: false, why: read.problem } };
  const why = typed.refused?.(read) ?? null;
  if (why) {
    const { head, headIsFormula } = readingParts(read);
    return { readings: [], group: read, refused: { head, headIsFormula, why } };
  }
  return { readings: typed.on === "atom" && read.as !== "ring" ? [read, ...molecules] : [read], group: read, refused: null };
}

/**
 * The group a text typed in Quick Add's field is, as it is put `on` what the field is aimed at (`fieldReadings`): a ring's size, the
 * cycloalkyl on an atom, the cycloalkane fused on a bond or on its own (chem/resolve `ringReading`); else, on an atom, a group read as
 * an R group is (chem/resolve, `"group"`) - an element's symbol the atom it names, joined by one bond (C, methyl; Cl) - and on a bond or
 * at a point, the same but an element's symbol, only where the text reads as no molecule (`others`): at a point, drawn whole, an H where its bond out was
 * (Ph, benzene), by its label and formula - a group's name is not the molecule's. Why a SMILES with a "*" cannot be read, wherever
 * it is typed (`problem`); none for any other text.
 */
function groupOn(text: string, on: GroupTyped["on"], others: boolean): Reading | { problem: string } | null {
  const ring = ringReading(text, on === "atom" ? "group" : "molecule");
  if (ring) return ring;
  const { readings, problem } = resolve(text, "group");
  const [r] = readings;
  if (!r) return text.normalize("NFKC").includes("*") ? { problem: problem! } : null;
  // (an element's symbol is a group only on an atom - C, methyl; alone it is a SMILES, read as before)
  if (on !== "atom" && (others || r.as === "element")) return null;
  const g = r.as === "element" ? elementGroup(r) : r;
  if (on !== "point" || g.as === "ring") return g;
  const whole: GroupStructure = { ...g.group, attach: [] };
  return { typed: g.typed, as: g.as, label: g.label, group: whole, formula: structureFormula(whole) };
}

/** An element's symbol read as a group: that element's one atom, joined by its one bond - labelled as typed (OH), its formula a group's (C, CH3). */
function elementGroup(r: Extract<Reading, { as: "element" }>): Exclude<Reading, { as: "element" | "ring" }> {
  const group: GroupStructure = { atoms: [{ el: r.el, ...(r.charge ? { charge: r.charge } : {}), ...(r.isotope ? { isotope: r.isotope } : {}) }], bonds: [], attach: [0] };
  return { typed: r.typed, as: "label", label: r.typed.normalize("NFKC").trim(), group, formula: groupFormula(group) };
}

/** What Enter does in the field: draws the group typed, one of several found, looks the text up, draws the dictionary's molecule, or reads the text as a SMILES. */
export type EnterDoes = "group" | "found" | "look up" | "named" | "smiles";

/**
 * What Enter does, with the row `choice` chosen among `rows`, and several
 * found by a lookup on show or not. A lookup is sent only where its row is
 * the one chosen: never by typing, and never in place of a reading - which
 * comes first, chosen till another is. The group typed chosen (`group`,
 * `fieldReadings`) draws it where the field is aimed.
 */
export function enterDoes(rows: ReturnType<typeof fieldRows>, choice: number, several: boolean, group: Reading | null = null): EnterDoes {
  if (several) return "found";
  const at = Math.min(choice, Math.max(0, rows.rows - 1));
  if (rows.lookup && at === rows.offered.length) return "look up";
  const r = rows.offered[at];
  return r && r === group ? "group" : r?.as === "label" ? "named" : "smiles";
}

/**
 * Where chemistry stands while it is not ready, in one phrase said the same in each place that says it - the chip at the
 * workspace's corner (./Workspace) and the line under Quick Add's SMILES field (`chemistryLine`): the step its set-up is at -
 * the plugin's files downloading, how far they have come (`share`, 0 to 1, rounded) where that is reported, else its
 * environment set up, which reports none - or its being started. None where it is ready, or nothing has asked for it yet (what
 * is said of a plugin missing, or offline, is said as before).
 */
export function chemistryStep(chem: ChemState, share: number | undefined, card?: FirstSetUpCard): string | null {
  // (the card's phrase: lib/plugins/firstSetUp `firstSetUpStep`)
  if (chem.state === "setting-up") return firstSetUpStep(share != null ? "files" : "environment", chem.plugin, share);
  if (chem.state === "starting") return `Starting ${chem.plugin}`;
  // (the first start's card setting chemistry up: its step, as the card says it)
  if (card?.phase === "going") return firstSetUpStep(card.step, card.plugin?.name, card.step === "files" ? share : undefined);
  return null;
}

/**
 * The one line under the SMILES field: `chemistryStep` as a sentence. A SMILES typed meanwhile waits for none of it: Meno reads and
 * draws it itself (chem/fromSmiles `structureFromSmiles`).
 */
export function chemistryLine(chem: ChemState, share: number | undefined, card?: FirstSetUpCard): string | null {
  const step = chemistryStep(chem, share, card);
  return step ? `${step}.` : null;
}

/** What a reading under the SMILES field shows: its name (or "SMILES", or its label, or its formula) and its formula after it - none where the head is that formula already. A ring's size, as a molecule the dictionary has: its name - cyclooctane - and formula. */
export function readingParts(r: Reading): { head: string; headIsFormula: boolean; formula: string | null } {
  const named = r.as === "smiles" ? "SMILES" : (r.as === "label" || r.as === "ring") && r.name ? r.name : null;
  const head = named ?? (r.as === "label" ? r.label : r.formula);
  return { head, headIsFormula: named === null, formula: r.as === "label" && !r.name && sameFormula(r.label, r.formula) ? null : r.formula };
}

/** What a reading under the SMILES field shows, as words: its name for assistive technology (`readingParts`). */
export function readingSaid(r: Reading): string {
  const { head, formula } = readingParts(r);
  return formula ? `${head} \u00b7 ${formula}` : head;
}

/**
 * One Quick Add, as a look-up sent from it hears of it: Escape pressed while
 * it was open (`cancelled`) - the look-up let go; or closed some other way
 * (`closed`) - a press elsewhere, a turn of the wheel, a choice, another
 * opened - the look-up going on, its answer no longer the field's.
 */
export type QuickAddAsk = { cancelled: boolean; closed: boolean };

export const quickAddAsk = (): QuickAddAsk => ({ cancelled: false, closed: false });

/** Quick Add closed: by Escape the look-up it is waiting for let go; by anything else, only closed (./quickAddLeave). */
export function quickAddClosed(ask: QuickAddAsk, by: "escape" | "elsewhere"): void {
  if (by === "escape" && !ask.closed) ask.cancelled = true;
  ask.closed = true;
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
 * did not come (`say`; `lookedUpNotAdded`).
 */
export async function sendLookUp(
  name: string,
  look: () => Promise<Answer[]>,
  ask: QuickAddAsk,
  current: () => boolean,
  to: { inField: (answers: Answer[]) => void; draw: (found: FoundBy) => void; say: (words: string) => void },
): Promise<void> {
  const answers = await look();
  if (!current() || ask.cancelled) return;
  if (!ask.closed) return to.inField(answers);
  const found = foundIn(answers);
  if (found.length === 1) return to.draw(found[0]);
  to.say(lookedUpNotAdded(name, answers));
}

/** "has" of one, "have" of several. */
const has = (names: readonly string[]) => (names.length === 1 ? "has" : "have");

/**
 * What is said of the answers to a name looked up, besides the compounds
 * found (`foundIn`): which services have none by this name - "PubChem has
 * no compound by this name", "PubChem and Nikkaji have …" - and each error,
 * in its plugin's words, after its name where several were asked. Each a
 * line under the field, in the order of the answers: none first, then
 * errors.
 */
export function answersSaid(answers: readonly Answer[]): { none: string | null; errors: string[] } {
  const none = answers.filter((a) => "none" in a.found).map((a) => a.by.name);
  const errors = answers.flatMap((a) => ("error" in a.found ? [answers.length > 1 ? `${a.by.name}: ${a.found.error}` : a.found.error] : []));
  return { none: none.length ? `${listSaid(none)} ${has(none)} no compound by this name` : null, errors };
}

/**
 * What is said on the page where a name looked up from a Quick Add closed
 * since brought no structure: none by that name, several - to be chosen
 * among only in the field, so looked up again - or why not, in the words the
 * field would say it in; of each service asked, by its name.
 */
export function lookedUpNotAdded(name: string, answers: readonly Answer[]): string {
  const found = answers.filter((a) => "found" in a.found);
  if (found.length) {
    const count = found.reduce((n, a) => n + ("found" in a.found ? a.found.found.length + a.found.more : 0), 0);
    const by = found.map((a) => a.by.name);
    return `“${name}” was not added: ${listSaid(by)} ${has(by)} ${count} compounds by this name; look it up again to choose one.`;
  }
  const { none, errors } = answersSaid(answers);
  const said = [...(none ? [`${none}.`] : []), ...errors];
  return `“${name}” was not added: ${said.join(" ")}`;
}
