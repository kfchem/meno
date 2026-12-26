/**
 * A file saved before Meno read which groups are across from each other at a main-group atom of six bonds, and at a square-planar metal
 * with a hydrogen drawn on it unless its bonds lay as an X, settled as it is read, by what it leaves unsaid (lib/fileForms
 * `arrangementsUntold`):
 *
 * - a centre whose drawing nobody is known to have given is marked "not given", as this Meno marks one it draws: read by its bonds alone
 *   it would now state an isomer nobody chose. Left as it is: one whose drawing this Meno reads as none, or as it was read before, and
 *   one that can be arranged one way only;
 * - a step's record of a structure whose key left the arrangement out, or told apart or read what this Meno does not (`arrangementsUntold`
 *   has which), is of the structure as this Meno has it, where the drawing is still the one it was given for: its values, and what the
 *   step said of it, stay. Where the structure was edited since, the key is left, and the record is taken for another structure's, as
 *   before (workflow/entries `recordNow`). So it is where the structure reads as another compound now than that Meno had it: a label
 *   read otherwise (chem/labelsSince), which is marked, or a group under a label found turned over or bound otherwise (chem/groupsSince),
 *   which is put right, and marked only where the file does not tell which it was. A record of a structure whose identity that Meno had
 *   not worked out in full, its key made of the drawing as well (`ofUntold: "cut"`), is likewise of the structure as this Meno has it.
 */
import { identity, identityBefore } from "../../../../lib/chem/identity";
import { groupsAsFiled, type SavedData } from "../../../../lib/fileForms";
import { drawnWith } from "../../../../lib/fileForms/arrangementsUntold";
import { isMetal } from "../../../../lib/layout/perceive";
import { arrangementsMarked } from "../chem/arrangementsMarked";
import { partOf } from "../chem/cleanUp";
import { drawingOf, undrawnHydrogens } from "../chem/drawing";
import { arrangementsDrawn, identityInputOf, labelsDrawnOut } from "../chem/identityOf";
import type { Model, Unsure } from "../store/types";
import { drawingKey, hash, keyText, structureInputOf, structuresOf } from "../workflow/entries";
import { ARRANGED } from "./arrangement";
import { doubtsOf } from "./labelMarks";
import { noting } from "./readNotes";

/** A drawing read: as this Meno has it, and with the groups its labels hold as the file had them. */
type Read = { now: Model; filed: Model };

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);

/** `data` settled, its atoms and bonds read by `read` (utils/copyPaste `readDrawn`); the same data where there is nothing to settle. */
export function arrangementsSettled(data: SavedData, read: (drawn: { atoms: unknown; bonds: unknown }) => Model | null): SavedData {
  if (data.arrangementsUntold !== true) return data;
  // (what does not read is counted as the file itself is read, not here: utils/readNotes)
  const readOf = (atoms: unknown, bonds: unknown) => noting(() => read({ atoms, bonds })).value;
  /** What holds atoms and bonds - the page, or a structure off it - with each centre nobody gave the arrangement of marked, and its drawing read. */
  const settled = (m: Saved): { saved: Saved; model: Read | null } => {
    if (!Array.isArray(m.atoms)) return { saved: m, model: null };
    const untold = new Set(m.atoms.flatMap((a) => (isObject(a) && a.arrangementUntold === true ? [a.id] : [])));
    const plain = untold.size ? m.atoms.map((a: unknown) => (isObject(a) && "arrangementUntold" in a ? (({ arrangementUntold: _u, ...rest }) => rest)(a) : a)) : m.atoms;
    const model = readOf(plain, m.bonds);
    // (the groups its labels hold as the file had them, where they are read otherwise: what its keys were made of)
    const had = plain.some((a: unknown) => isObject(a) && isObject(a.abbrev) && isObject(a.abbrev.since) && "filed" in a.abbrev.since);
    const read = (now: Model | null, atoms: unknown[]): Read | null => now && { now, filed: (had && readOf(groupsAsFiled(atoms), m.bonds)) || now };
    const marks = model && untold.size ? marksFor(model, untold) : null;
    if (!marks?.size) return { saved: { ...m, atoms: plain }, model: read(model, plain) };
    const atoms = plain.map((a: unknown) => (isObject(a) && marks.has(a.id) ? { ...a, unsure: marks.get(a.id) } : a));
    return { saved: { ...m, atoms }, model: read(readOf(atoms, m.bonds), atoms) };
  };
  const record = (r: unknown, model: Read | null, ids: readonly number[]): unknown => {
    if (!isObject(r) || !("ofUntold" in r)) return r;
    const { ofUntold, ...rest } = r;
    return model && typeof rest.of === "string" ? { ...rest, of: keyNow(rest.of, model, ids, ofUntold === "cut") } : rest;
  };
  const { arrangementsUntold: _said, ...rest } = data;
  const page = settled(rest);
  return drawnWith(page.saved, {
    member: (m) => (isObject(m) && "record" in m && Array.isArray(m.structure) ? { ...m, record: record(m.record, page.model, m.structure as number[]) } : m),
    model: (m) => {
      if (!isObject(m)) return m;
      const { saved, model } = settled(m);
      return "record" in saved ? { ...saved, record: record(saved.record, model, model?.now.atoms.map((a) => a.id) ?? []) } : saved;
    },
  });
}

/** The mark "not given" of each atom of `untold` whose drawing in `model` is read now and was not before, and which could be arranged another way: by its id. */
function marksFor(model: Model, untold: ReadonlySet<unknown>): Map<unknown, Unsure> {
  // (each structure by itself: how many ways one can be arranged is asked of what it is)
  return new Map(structuresOf(model).flatMap((ids) => (ids.some((id) => untold.has(id)) ? marksOfOne(partOf(model, new Set(ids)), untold) : [])));
}

function marksOfOne(model: Model, untold: ReadonlySet<unknown>): (readonly [unknown, Unsure])[] {
  // (each label drawn out, as identity reads the structure: the centre and the atoms round it lie where they lay)
  const whole = labelsDrawnOut(model);
  // (a square drawn as the X, or by wedges, was read before: it is as it was drawn)
  const before = new Set(arrangementsDrawn(drawingOf(whole)).filter((x) => x.pairs.length === 2).map((x) => whole.atoms[x.metal].id));
  const now = new Set((identityInputOf(whole).input.arrangements ?? []).map((x) => whole.atoms[x.metal].id));
  const asked = new Set(whole.atoms.map((a) => a.id).filter((id) => untold.has(id) && !before.has(id) && now.has(id)));
  const was = new Map(whole.atoms.map((a) => [a.id, a.unsure]));
  const marked = arrangementsMarked(whole, new Set(whole.atoms.map((a) => a.id).filter((id) => !asked.has(id))));
  return marked.atoms.flatMap((a) => {
    if (!asked.has(a.id) || !a.unsure || a.unsure === was.get(a.id)) return [];
    // (what else was said of the atom stays said, with it)
    const other = was.get(a.id);
    return [[a.id, other && !other.as.startsWith(ARRANGED) ? { said: [...other.said, ...a.unsure.said], as: a.unsure.as } : a.unsure] as const];
  });
}

/**
 * What a step's record says the structure `ids` is (`of`: workflow/entries `drawnHash`), as this Meno says it, where the drawing is still the
 * one it was given for: where `of` is what the form before had - of its labels read as before (`labelsDrawnOut`), with no arrangement at a
 * main-group atom, the donors of a delocalised ligand as drawn, which face of a ring its metal is on left out, and one hydrogen too many at
 * an atom bound by its ring's middle; and the drawing itself with it, where that Meno's search had not finished or a wedge did not read,
 * whichever this one finds. `of` as it is for any other, where a group under a label is another as it is settled or a label is read
 * otherwise, and where a structure of a damaged file cannot be drawn out: the page is read all the same. `cut`: only what a search not
 * finished left in the key is asked, the rest being the same in both.
 */
function keyNow(of: string, { now: model, filed }: Read, ids: readonly number[], cut: boolean): string {
  try {
    const own = new Set(ids);
    const had = partOf(filed, own);
    const key = (text: string) => hash(text).toString(36);
    const was = hydrogensBefore(labelsDrawnOut(had, undefined, true));
    const metals = (was.input.arrangements ?? []).filter((x) => isMetal(was.input.atoms[x.metal].el));
    const { text } = identityBefore({ ...was.input, arrangements: metals });
    const whole = key(text) === of;
    if (whole ? cut : key(`${text}|as drawn|${drawingKey(filed, ids, false)}`) !== of) return of;
    const part = partOf(model, own);
    const now = structureInputOf(part);
    const another = part.atoms.some((a) => doubtsOf(a).includes("read")) || (filed !== model && identity(structureInputOf(had).input).text !== identity(now.input).text);
    return another ? of : key(keyText(identity(now.input), now.unread, () => drawingKey(model, ids)));
  } catch {
    return of;
  }
}

/**
 * A structure as identity read it before (workflow/entries `structureInputOf`, no ring's faces), its labels drawn out: the hydrogens of an
 * atom bound to a metal by the middle of its ring or chain counted as if it were not bound - one more at each such carbon of a ferrocene.
 */
function hydrogensBefore(whole: Model): ReturnType<typeof structureInputOf> {
  const read = structureInputOf(whole, false);
  if (!whole.bonds.some((b) => b.endpoints?.length)) return read;
  const bound = new Set(whole.bonds.flatMap((b) => b.endpoints ?? []));
  const hs = undrawnHydrogens({ ...whole, bonds: whole.bonds.filter((b) => !b.endpoints?.length) });
  return { ...read, input: { ...read.input, atoms: read.input.atoms.map((a, i) => (bound.has(whole.atoms[i].id) ? { ...a, hs: hs.get(whole.atoms[i].id) ?? 0 } : a)) } };
}
