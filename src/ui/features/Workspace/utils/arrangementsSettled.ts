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
 *   not worked out in full, its key made of the drawing as well (`ofUntold: "cut"`), is likewise of the structure as this Meno has it; and
 *   one of a radical, whose key went by the atom the unpaired electron and the charge were drawn on.
 */
import { identity, identityBefore, type IdentityInput } from "../../../../lib/chem/identity";
import { electronsAsFiled, groupsAsFiled, pairsAsFiled, type SavedData } from "../../../../lib/fileForms";
import { drawnWith } from "../../../../lib/fileForms/arrangementsUntold";
import { arrangementsMarked } from "../chem/arrangementsMarked";
import { partOf } from "../chem/structuresIn";
import { drawingOf } from "../chem/drawing";
import { arrangementsDrawn, identityInputOf, labelsDrawnOut, readBefore } from "../chem/identityOf";
import type { Model, Unsure } from "../store/types";
import { drawingKey, hash, keyText, structureInputOf, structuresOf } from "../workflow/entries";
import { ARRANGED } from "./arrangement";
import { doubtsOf } from "./labelMarks";
import { noting } from "./readNotes";

/** A drawing read: as this Meno has it, with the groups its labels hold as the file had them, and - `marked` - with the unpaired electrons Meno had marked on what a metal holds face-on too, and each pair lent to a metal the plain bond it was, where it had: what its keys were made of. */
type Read = { now: Model; filed: Model; marked?: Model | null };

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
    const electrons = plain.some((a: unknown) => isObject(a) && a.electronOfMetal === true);
    const lent = Array.isArray(m.bonds) && m.bonds.some((b) => isObject(b) && b.lentAsFiled === true);
    const read = (now: Model | null, atoms: unknown[]): Read | null => {
      if (!now) return null;
      const then = electrons || lent ? pairsAsFiled(electronsAsFiled(groupsAsFiled(atoms)), m.bonds as unknown[]) : null;
      return { now, filed: (had && readOf(groupsAsFiled(atoms), m.bonds)) || now, ...(then ? { marked: readOf(then.atoms, then.bonds) } : {}) };
    };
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
 * `then` with the four donors of each metal drawn out of a label of `had` across from each other in each other way, or in none: that Meno
 * read the arrangement of XPhos Pd G3 off where it laid the label's donors itself, the phosphorus across from the carbon.
 */
function laidOtherwise(then: IdentityInput, drawn: Model, had: Model): IdentityInput[] {
  const own = new Map(had.atoms.map((a) => [a.id, a.el]));
  return (then.arrangements ?? []).flatMap((x) => {
    const a = drawn.atoms[x.metal];
    if (x.pairs.length !== 2 || own.get(a.id) === a.el) return [];
    const others = then.arrangements!.filter((y) => y !== x);
    const [[p, q], [r, s]] = x.pairs;
    const ways = [[[p, r], [q, s]], [[p, s], [q, r]]] as const;
    return [{ ...then, arrangements: others }, ...ways.map((pairs) => ({ ...then, arrangements: [...others, { metal: x.metal, pairs }] }))];
  });
}

/**
 * What a step's record says the structure `ids` is (`of`: workflow/entries `drawnHash`), as this Meno says it, where the drawing is still the
 * one it was given for: where `of` is what the form before had - of its labels read as before (`labelsDrawnOut`), with no arrangement at a
 * main-group atom, the donors of a delocalised ligand and a ligand bound face-on as drawn, which face of a ring its metal is on left out, and one hydrogen too many at
 * an atom bound by its ring's middle; and the drawing itself with it, where that Meno's search had not finished or a wedge did not read,
 * whichever this one finds. `of` as it is for any other, where a group under a label is another as it is settled or a label is read
 * otherwise, and where a structure of a damaged file cannot be drawn out: the page is read all the same. `cut`: only what a search not
 * finished left in the key is asked, the rest being the same in both but for a structure with an unpaired electron.
 */
function keyNow(of: string, { now: model, filed, marked }: Read, ids: readonly number[], cut: boolean): string {
  try {
    const own = new Set(ids);
    const had = partOf(filed, own);
    const key = (text: string) => hash(text).toString(36);
    // (no ring's faces, no label on a metal as bound: chem/identityOf `structureInputOf`, `readBefore`)
    const drawnThen = labelsDrawnOut(marked ? partOf(marked, own) : had, undefined, true);
    const then = readBefore(structureInputOf(drawnThen, false).input, drawnThen);
    const texts = [then, ...laidOtherwise(then, drawnThen, had)].map((x) => identityBefore(x).text);
    const whole = texts.some((text) => key(text) === of);
    // (an unpaired electron in a pi system was told by the atom it is drawn on: lib/chem/perception/openShell)
    if (whole ? cut && !then.atoms.some((a) => a.radical) : !texts.some((text) => key(`${text}|as drawn|${drawingKey(marked ?? filed, ids, false)}`) === of)) return of;
    const part = partOf(model, own);
    const now = structureInputOf(part);
    const another = part.atoms.some((a) => doubtsOf(a).includes("read")) || (filed !== model && identity(structureInputOf(had).input).text !== identity(now.input).text);
    return another ? of : key(keyText(identity(now.input), now.unread, () => drawingKey(model, ids)));
  } catch {
    return of;
  }
}
