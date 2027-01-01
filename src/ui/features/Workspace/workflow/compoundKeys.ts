/** What makes two structures the same compound, and molecules of one compound its conformers (docs/WORKFLOWS.md): asked by the page itself, and by what Meno's own steps work out (./meno). */
import { notShown, stereoIdentity } from "../../../../lib/entry";
import { constitutionGroupKey, constitutionOf } from "../../../../lib/nodes/constitution";
import { identityAsked, identityKnown } from "../chem/identityOff";
import { compoundLetter, recordOfSet, unlikeMade, type SetEntry } from "./entries";
import { asFirstInTurns, matchedSaid, noneMatched } from "./renumbered";
import { NEW_GEOMETRY } from "./copies";
import { drained } from "../../../../lib/turns";
import type { Outcome3D } from "./meno";

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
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
  if (!stereo) return "it has not been asked";
  if (!stereo.perceived) return stereo.why;
  const open = notShown(stereo.elements);
  return open ? `its geometry does not clearly show ${open}` : "it is not said what read it";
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
export function* asConformersInTurns(entries: readonly SetEntry[], due: () => boolean, past?: ReadonlySet<SetEntry>): Generator<number, Outcome3D> {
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
/** Meno's names on an entry in 3D that say something where none has one - that no run failed, that no frequencies were worked out, that there is no second imaginary one - and so are never refused as no property any has. */
export const SOMETIMES: readonly string[] = ["name", "failure", "converged", "mirror", "degeneracy", "imaginary", "imaginary.first", "imaginary.second"];
/** A turn that is never over: work done at once. */
export const never = () => false;
