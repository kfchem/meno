/**
 * What a set holds (docs/WORKFLOWS.md, *An input: a set from the selection*): what
 * lies inside its frame - each structure drawn, each molecule in 3D and each
 * picture, whose middle is inside it - in the order they lie; what kind of
 * set that is; and its entries, each a structure with what has been found of
 * it.
 */
import { structuresOf } from "../chem/pieces";
import { structuresTogether } from "../chem/saltsDrawn";
import { copiesMark, copiesThere, COPIES_SAID, symmetryMark } from "./copies";
import { FAILURE_WORDS, RECORD_UNREAD, UNREAD_STATE, type Failure } from "./failures";
import { convergedOf, type Converged } from "./converged";
import { COORDINATION_BOND, type ParsedAtom, type ParsedBond } from "../../../../lib/chem/molecule";
import type { CalcInfo } from "../../../../lib/calc/output";
import { anewSaid, FREQUENCY, geometryKey, propertyIn, type At, type By, type Entry, type EntryAtom, type EntryStatus, type EntryStereo, type Property, type ReadAnew } from "../../../../lib/entry";
import { leftOut, readEach } from "../utils/readNotes";
import { pageIndex, signedAlike, structureText } from "../utils/drawnLink";
import { lowestKnown, lowestOf, type Lowest } from "../utils/lowest";
import type { Identity } from "../../../../lib/chem/identity";
import { structureInputOf } from "../chem/identityOf";
import { unitsSaid } from "../chem/repeatUnits";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import { orderSaid } from "../../../../lib/chem/perception/graph";
import { partOf } from "../chem/cleanUp";
import { facesText, holdsMetal } from "../chem/facesDrawn";
import { stereoKnown } from "./configurations";
import { NUMBERING, OWN_NUMBERING } from "../../../../lib/steps/restraints";
import { speciesOf } from "../../../../lib/io/writers";
import { isSkeleton, ordersUnknown } from "../utils/completeness";
import { chainResidues } from "../../../../lib/chem/residueBonds";
import { groupLetter } from "../../../../lib/nodes/base";
import { aboveText, numberText, resultsRenumbered } from "../../../../lib/calc/results";
import type { Arrow, CompoundSource, DrawnRecord, Member, Model, Molecule3D, PictureItem, Plus, WorkflowSet } from "../store/types";
import { readRef } from "../../../../lib/chem/reference";
import { kindInfo, type SetHolds, type StepKind } from "./kinds";
import { isOxygen } from "../../../../lib/chem/electrons";
import { fragmentsOf } from "../../../../lib/chem/fragments";
import { skeletonWhy } from "../../../../lib/chem/skeleton";
import { PATH_FRAME, REFINED_SAID, STARTED_SAID } from "../../../../lib/calc/paths";

export { structuresOf } from "../chem/pieces";

type Pt = { x: number; y: number };
export type Frame = Pick<WorkflowSet, "x0" | "y0" | "x1" | "y1">;
export type Page = {
  model: Model;
  molecules3d?: readonly Molecule3D[];
  pictures?: readonly Pick<PictureItem, "id" | "x" | "y">[];
  /** The arrows and pluses drawn: what a set around a drawn reaction reads its structures' roles from (workflow/schemeRoles). */
  arrows?: readonly Arrow[];
  pluses?: readonly Plus[];
};

/** Whether `p` is inside a frame. */
export const inside = (b: Frame, p: Pt) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;

/** The middle of a structure's atoms, found in `byId`: the page's atoms by their ids. */
export function middleOfAtoms(byId: ReadonlyMap<number, Pt>, ids: readonly number[]): Pt {
  let x = 0;
  let y = 0;
  for (const id of ids) {
    const a = byId.get(id)!;
    x += a.x;
    y += a.y;
  }
  return { x: x / ids.length, y: y / ids.length };
}

/**
 * The structures drawn, each with its middle - and, a record of a stack of
 * drawings not laid out as a grid, its stack: worked out once for each
 * drawing - a drawing changed is a new one - as every set asks on every
 * edit, of pages of thousands of atoms (the atoms by id made once, not for
 * each structure).
 */
const drawnAt = new WeakMap<Model, { ids: number[]; at: Pt; stack?: number }[]>();
export function drawnIn(model: Model): { ids: number[]; at: Pt; stack?: number }[] {
  let found = drawnAt.get(model);
  if (!found) {
    const byId = new Map(model.atoms.map((a) => [a.id, a]));
    found = structuresOf(model).map((ids) => {
      const stack = byId.get(ids[0])!.stack;
      return { ids, at: middleOfAtoms(byId, ids), ...(stack && !stack.spread ? { stack: stack.id } : {}) };
    });
    drawnAt.set(model, found);
  }
  return found;
}

/** Whether `p` lies before `q`: higher on the page, or - about level, within half a bond's height - to its left. */
const before = (p: Pt, q: Pt) => (Math.abs(p.y - q.y) > 0.9 ? q.y - p.y : p.x - q.x);

/** The structures drawn, by the id of each atom: its structure's place in `drawnIn`'s list. */
const componentAt = new WeakMap<Model, Map<number, number>>();
function componentsByAtom(model: Model): Map<number, number> {
  let found = componentAt.get(model);
  if (!found) {
    found = new Map();
    drawnIn(model).forEach((s, k) => s.ids.forEach((id) => found!.set(id, k)));
    componentAt.set(model, found);
  }
  return found;
}

/**
 * What a set holds: the structures drawn (each its atoms' ids), the
 * molecules in 3D and the pictures (by id) - its members, in their order,
 * where it has them; else what lies inside its frame (`lyingIn`). A member
 * gone from the page is left out; a structure member is the structures
 * drawn now that hold any of its atoms, each with the member's record
 * (`records`, beside the structures: none where it has none) - the ions of
 * a salt it holds one structure (chem/saltsDrawn), and two members that
 * each hold one of them two still, as an older set has them.
 */
export function setMembers(page: Page, set: Frame & { members?: readonly Member[] }): Held {
  const out = membersKept(page, set);
  // (each record as its structure stands now: edited since it was given, its properties are of the one before)
  return { ...out, records: out.records.map((r, i) => recordNow(r, page.model, out.structures[i])) };
}

/** What a set holds, its structures drawn each by its atoms' ids, with their records beside them. */
type Held = { structures: number[][]; records: (DrawnRecord | undefined)[]; molecules: number[]; pictures: number[] };

/** What a set holds (`setMembers`), each structure's record as it was given to it, not asked whether the structure is still the one it is of: no identity is worked out. */
export function membersKept(page: Page, set: Frame & { members?: readonly Member[] }): Held {
  if (!set.members) {
    const lying = lyingTogether(page, set);
    return { ...lying, records: lying.structures.map(() => undefined) };
  }
  const drawn = drawnIn(page.model);
  const byAtom = componentsByAtom(page.model);
  const molecules = new Set((page.molecules3d ?? []).map((m) => m.id));
  const pictures = new Set((page.pictures ?? []).map((p) => p.id));
  const out = { structures: [] as number[][], records: [] as (DrawnRecord | undefined)[], molecules: [] as number[], pictures: [] as number[] };
  // (each structure taken, by its place among them)
  const taken = new Map<number, number>();
  for (const m of set.members) {
    if ("structure" in m) {
      const mine = [...new Set(m.structure.flatMap((id) => byAtom.get(id) ?? []))];
      for (const of of oneOf(page, mine, (k) => drawn[k].ids)) {
        const i = of.map((k) => taken.get(k)).find((at) => at != null);
        const fresh = of.filter((k) => !taken.has(k));
        for (const k of fresh) taken.set(k, i ?? out.structures.length);
        if (i != null) {
          // (two members joined into one structure: what each came from kept, the properties of neither)
          if (m.record) out.records[i] = joined(out.records[i], m.record);
          if (fresh.length) out.structures[i] = [...out.structures[i], ...fresh.flatMap((k) => drawn[k].ids)];
          continue;
        }
        out.structures.push(of.length > 1 ? of.flatMap((k) => drawn[k].ids) : drawn[of[0]].ids);
        out.records.push(m.record);
      }
    } else if ("molecule" in m) {
      if (molecules.has(m.molecule) && !out.molecules.includes(m.molecule)) out.molecules.push(m.molecule);
    } else if (pictures.has(m.picture) && !out.pictures.includes(m.picture)) out.pictures.push(m.picture);
  }
  return out;
}

/** What one member of a set holds, by the places of the page's structures it has atoms of (`mine`): each structure by itself, but the ions of a salt together (chem/saltsDrawn). */
function oneOf(page: Page, mine: readonly number[], idsOf: (k: number) => readonly number[]): number[][] {
  const { one } = structuresTogether(page, mine.map(idsOf), true);
  const with_ = new Map(one.flatMap((g) => g.map((i) => [i, g] as const)));
  return mine.flatMap((k, i) => (!with_.has(i) ? [[k]] : with_.get(i)![0] === i ? [with_.get(i)!.map((j) => mine[j])] : []));
}

/**
 * Where each structure a step numbered lies on the page, with what the step
 * said of it (Enumerate's: its record, `numberedRecord`): the middle of its atoms across, and
 * its lowest atom - where its number is shown under it - for each structure
 * member of the page's sets that has one, with the first of its atoms.
 */
export function numberedOn(page: Page, sets: readonly WorkflowSet[]): { key: string; atom: number; x: number; y: number; record: DrawnRecord }[] {
  const at = new Map(page.model.atoms.map((a) => [a.id, a]));
  return sets.flatMap((set) =>
    (set.members ?? []).flatMap((m) => {
      if (!("structure" in m) || recordNumber(m.record) == null) return [];
      const atoms = m.structure.flatMap((id) => (at.has(id) ? [at.get(id)!] : []));
      if (!atoms.length) return [];
      const xs = atoms.map((a) => a.x);
      return [{ key: `${set.id}:${m.structure[0]}`, atom: atoms[0].id, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: Math.min(...atoms.map((a) => a.y)), record: m.record! }];
    }),
  );
}

/** What `setMembers` found, as members: in its order, structures first - each with its record, where it has one - then molecules, then pictures. */
export function membersOf(found: {
  structures: readonly (readonly number[])[];
  records?: readonly (DrawnRecord | undefined)[];
  molecules: readonly number[];
  pictures: readonly number[];
}): Member[] {
  return [
    ...found.structures.map((ids, i) => structureMember(ids, found.records?.[i])),
    ...found.molecules.map((molecule) => ({ molecule })),
    ...found.pictures.map((picture) => ({ picture })),
  ];
}

/**
 * What a record is of: the structure it was given for, as a short key - so
 * that, edited since, it is known to be another. Its identity (chem
 * `identityOfDrawn`), each label that stands for atoms drawn out
 * (`labelsDrawnOut`): its atoms' elements, charges, masses and unpaired
 * electrons, its bonds, and each configuration as the drawing shows it -
 * not how: not where it lies, which wedges say it, whether an H is drawn,
 * nor whether a group is written by its label. So Clean-up, which draws
 * the same structure afresh, keeps a record's properties; a changed atom,
 * charge, bond, or configuration - its mirror image - does not. Where its
 * wedges cannot be read, the drawing itself is in the key too: any change
 * to it is taken for one. Where its identity is not worked out in full, the
 * key is of what is the same in any order of its atoms (lib/chem/identity
 * `identity`, its `cut`), so Clean-up leaves it as it was then too.
 *
 * Its identity is worked out off the drawing thread (chem/identityOff): not
 * yet answered, and too large to work out here, it is pending - undefined -
 * until the answer lands; a caller that may wait asks first
 * (`drawnHashesAsked`). Undefined too where none came.
 */
export function drawnHash(model: Model, ids: readonly number[]): string | undefined {
  // (worked out once for each structure as drawn: an edit elsewhere on the page leaves its drawing's key, and so this, as it was)
  const drawn = drawingKey(model, ids);
  const had = identities.get(drawn);
  if (had != null || noneCame.has(drawn)) return had;
  // (wedges identity cannot read - crossed, or at an atom of three bonds that keeps no configuration, lib/chem/lonePairCentres: its configuration
  // not in the identity, so the drawing itself is, and any change to it - Clean-up's too - is taken for a change of structure)
  // (a hydrogen bond in it - an enol's own - no bond of the structure, nor of its identity: `structureInputOf`)
  const { input, unread, units } = recordInputOf(partOf(model, new Set(ids)));
  const found = identityKnown(input);
  if (identities.size >= IDENTITIES_KEPT) identities.clear();
  if (noneCame.size >= IDENTITIES_KEPT) noneCame.clear();
  if (found?.late) noneCame.add(drawn);
  if (!found || found.late) return undefined;
  const key = hash(keyText(found, unread, () => drawn) + units).toString(36);
  identities.set(drawn, key);
  return key;
}

/** What a structure's key says (`drawnHash`): its identity; what is known of one not worked out in full, said to be so; or, its wedges not all read (`unread`), its drawing with it. */
export const keyText = (found: Identity, unread: readonly number[], drawing: () => string): string =>
  unread.length ? `${found.text}|as drawn|${drawing()}` : found.complete ? found.text : `${found.cut ?? found.text}|cut`;

/** What a record is of where its structure's identity did not come: the drawing as it is, any change to it another structure. */
const asDrawn = (model: Model, ids: readonly number[]): string => `${DRAWN}${hash(drawingKey(model, ids)).toString(36)}`;
const DRAWN = "drawn:";

/**
 * Whether the structure `ids`, whose identity is not known, is known all the same not to be the one a record is `of`: that was kept by
 * its drawing, and is drawn otherwise; or no identity of this one came, though that one's did, for another drawing.
 */
const knownAnother = (of: string, model: Model, ids: readonly number[]): boolean =>
  of.startsWith(DRAWN) || (noneCame.has(drawingKey(model, ids)) && [...identities.values()].includes(of));

/**
 * `go`, once the identity of each of `models` - the drawings a step gives, each with its record - is known (`drawnHash`,
 * `placedRecord`): at once where each is, or is small enough to work out here; else once the worker has answered, so that the
 * drawing thread never works one out. Where none came, `go` all the same.
 */
export function whenDrawnKnown(models: readonly Model[], go: () => void): void {
  const inputs = models.map((m) => recordInputOf(m).input);
  if (inputs.every((input) => identityKnown(input))) return go();
  void identitiesAsked(inputs).then(go, go);
}

/** Each structure's identity (`drawnHash`) asked of the worker and answered: for a caller that may wait before it reads them. */
export async function drawnHashesAsked(model: Model, structures: readonly (readonly number[])[]): Promise<void> {
  await identitiesAsked(structures.map((ids) => recordInputOf(partOf(model, new Set(ids))).input));
}

// (each ask and each reading of a structure's identity (`drawnHash`) goes through it, so that what is asked is what is read)
export { structureInputOf };

/**
 * What a record's key asks of identity (`drawnHash`): a structure's (`structureInputOf`) - or, where a repeat unit's count is not
 * stated, which is the same as no other, that of the one unit drawn, with what its brackets say (`units`): so that the record stays
 * its structure's through Clean-up and a saved file, and is another's once the brackets say otherwise.
 */
function recordInputOf(part: Model): ReturnType<typeof structureInputOf> & { units: string } {
  const { input, unread } = structureInputOf(part);
  if (!input.unstated) return { input, unread, units: "" };
  const { unstated: _unstated, ...asked } = input;
  return { input: asked, unread, units: `|units:${unitsSaid(part)}` };
}
const identities = new Map<string, string>();
const IDENTITIES_KEPT = 4096;
/** The drawings no identity came for (chem/identityOff `late`). */
const noneCame = new Set<string>();

/** A structure's drawing as one key (`drawnKey`), with what each of its labels holds: what its identity is kept by (`drawnHash`), and worked out at a fraction of its cost. */
export function drawingKey(model: Model, ids: readonly number[], faces = true): string {
  const { byId } = pageIndex(model);
  const labels = ids.flatMap((id) => (byId.get(id)?.abbrev ? [byId.get(id)!] : [])).map((a) => `${a.id}:${JSON.stringify(a.abbrev)}`);
  return `${drawnKey(model, ids, faces)}|${labels.join(";")}`;
}

/** What a record says once the structure it was given for has been edited: its properties and status taken away. */
export const BEFORE_THE_EDIT = "its properties were for the structure before the edit";
/** What a stale record says once a step has worked new values out of the structure as it is: those it had before the edit are gone still. */
export const TAKEN_AT_THE_EDIT = "the properties it had before the edit were taken away; those it has are of it as it is";

/** How the structure a record is of is read otherwise now than as any of its values was worked out (lib/entry `Property.anew`), where one was. */
export const anewOf = (record: DrawnRecord | undefined): ReadAnew | undefined => Object.values(record?.properties ?? {}).find((p) => p.anew)?.anew;

/** What a row says in place of "finished" where a value on it is of a structure read otherwise now: "read otherwise since: as C10H10Fe now, C10H12Fe then". */
export const readSinceSaid = (anew: ReadAnew): string => `read otherwise since: ${anewSaid(anew)}`;

/** A record put on a structure as it is drawn now: of that structure (`of`) - as it was, while its identity is pending. */
export const recordOn = (record: DrawnRecord, model: Model, ids: readonly number[]): DrawnRecord => {
  const of = drawnHash(model, ids);
  return of == null ? record : { ...record, of };
};

/**
 * The record of a structure edited since it was given, or of two joined
 * into one, where `a` is the other's: what each came from kept, and the
 * places a PDF draws each (`sources`), and the properties and status of
 * neither - said so (`stale`). None where nothing is left.
 */
function joined(a: DrawnRecord | undefined, b: DrawnRecord): DrawnRecord | undefined {
  const from = [...new Set([...(a?.from ?? []), ...(b.from ?? [])])];
  const stale = a?.properties || a?.status || b.properties || b.status ? BEFORE_THE_EDIT : (a?.stale ?? b.stale);
  // (and the places a PDF draws each, united: values, never dropped - docs/PDF.md, *A PDF's compounds as a set*)
  const sources = [...(a?.sources ?? []), ...(b.sources ?? []).filter((s) => !a?.sources?.some((t) => t.at === s.at && t.label === s.label && t.named === s.named))];
  const out: DrawnRecord = { ...(from.length ? { from } : {}), ...(stale ? { stale } : {}), ...(sources.length ? { sources } : {}) };
  return Object.keys(out).length ? out : undefined;
}

/** A record as its structure stands now: as it is, where that is the structure it was given for (or it does not say); else its properties and status taken away (`joined`) - and its lasting id, the structure being another. */
export function recordNow(record: DrawnRecord | undefined, model: Model, ids: readonly number[]): DrawnRecord | undefined {
  if (!record?.of) return record;
  const now = drawnHash(model, ids);
  if (record.of === now || record.of === asDrawn(model, ids)) return record;
  // (its identity pending, or none came: kept as it stands - not known to be another is never taken for one)
  return now == null && !knownAnother(record.of, model, ids) ? record : joined(undefined, record);
}

/** How what is made of a structure drawn names it in its lineage (`SetEntry.madeOf`): by its lasting id (`DrawnRecord.id`). */
export const structureLineage = (id: string): string => `structure:${id}`;

/**
 * A lasting id for a structure (`DrawnRecord.id`) given where it is put -
 * `where`, a step's exit or a set, and `at`, its place there or its first
 * atom - as it is drawn (`drawing`: `drawingKey`, or its identity's key):
 * two hashes, wide enough that no two of a workspace's structures share one,
 * and the same each time it is worked out, so that a step run again on what
 * it ran on before gives its structures the ids it gave them then.
 */
export function structureIdAt(where: string, at: number, drawing: string): string {
  const text = `${where}|${at}|${drawing}`;
  return `${hash(text).toString(36)}-${hash(text, 0x01000193).toString(36)}`;
}

/**
 * A set's member's record with its lasting id (`DrawnRecord.id`), as set
 * `set` holds the structure drawn now:
 * - one a step gave - its record says what it is of (`of`) - keeps the id it
 *   has: edited into another, `recordNow` has taken that away with its
 *   properties, and it is given one as the chemist's are;
 * - one the chemist drew - its record says nothing of what it is of - is
 *   given its id afresh each time, from the set, its first atom and its
 *   drawing (`drawingKey`): the same while it is drawn the same, moved or
 *   turned whole, another once it is drawn as another - its identity, which
 *   costs far more, never worked out for it.
 */
export function memberRecord(record: DrawnRecord | undefined, model: Model, ids: readonly number[], set: number): DrawnRecord {
  if (record?.of && record.id) return record;
  return { ...record, id: structureIdAt(`set ${set}`, ids[0], drawingKey(model, ids)) };
}

/**
 * The record of a structure a step gave, as it is put on the page
 * (`recordOn`): of it as drawn there, its lasting id kept where it is still
 * the structure the record was of, else `given`'s for what it is
 * (`structureIdAt`, at the step's exit and its place).
 */
export function placedRecord(record: DrawnRecord, model: Model, ids: readonly number[], given: (now: string) => string): DrawnRecord {
  // (asked before the step puts its structures down - workflow/run `madePut`'s caller - so known here)
  const now = drawnHash(model, ids) ?? asDrawn(model, ids);
  const id = record.id && (!record.of || record.of === now) ? record.id : given(now);
  return { ...record, id, of: now };
}

/** What a record adds to a step's key (flow `inputKey`): all it says, but not what it is of - the structure's own key says that. */
export const recordKey = ({ of: _of, ...r }: DrawnRecord): string => stableJson(r);

/** A structure as a set's member: its atoms' ids, and its record where it has one. */
export function structureMember(ids: readonly number[], record?: DrawnRecord): Member {
  return { structure: [...ids], ...(record ? { record } : {}) };
}

/**
 * Enumerate's record of a structure it made (docs/WORKFLOWS-FOUNDATION.md,
 * *R groups*): its number - its combination's place in the step's order,
 * from 1, kept whether it was made or set aside - and how it was made, in
 * words ("R1 = Me, R2 = OMe"), as its properties; and, where it was set
 * aside, why ("Same as 2"), as its status.
 */
export function numberedRecord(number: number, how: string, why?: string): DrawnRecord {
  return {
    properties: { number: { value: number, unit: "none", status: "computed" }, "made.how": { value: how, unit: "none", status: "computed" } },
    status: why ? { aside: why } : "done",
  };
}

/** A record's number (`numberedRecord`), where it has one. */
export function recordNumber(r: DrawnRecord | undefined): number | undefined {
  const v = r?.properties?.number?.value;
  return typeof v === "number" ? v : undefined;
}

/** The name a record gives its structure - a list pasted gave it, or a file -, where it has one: a value of its own, none a step marked as of another structure. */
export function recordName(r: DrawnRecord | undefined): string | undefined {
  const p = r?.properties?.name;
  return p?.status === "computed" && typeof p.value === "string" && p.value.trim() ? p.value.trim() : undefined;
}

/** How a record says its structure was made (`numberedRecord`), where it says. */
export function recordHow(r: DrawnRecord | undefined): string | undefined {
  const v = r?.properties?.["made.how"]?.value;
  return typeof v === "string" ? v : undefined;
}

/** Why a record's structure was set aside, where it was. */
export function recordWhy(r: DrawnRecord | undefined): string | undefined {
  const s = r?.status;
  return s && typeof s === "object" && "aside" in s ? s.aside : undefined;
}

/**
 * The key of a numbering (lib/steps `NUMBERING`): of the atoms and bonds of
 * what entries are numbered as - Atom map's references, or an entry itself -
 * so that two of one compound number alike, and two of different compounds
 * never do.
 */
export function numberingKey(references: readonly Pick<SetEntry, "atoms" | "bonds">[]): string {
  const graph = references.map((r) => `${r.atoms.map((a) => a.el).join(",")}|${r.bonds.map((b) => `${b.a1}-${b.a2}:${orderSaid(b)}`).join(",")}`).join(" + ");
  return hash(graph).toString(36);
}

/** The numbering an entry is in now (lib/steps `NUMBERING`): the label Atom map wrote on it - or, never mapped, its own, with the key Atom map would give it as its reference. */
export function numberingOf(e: Pick<SetEntry, "atoms" | "bonds" | "properties">): string {
  const n = e.properties?.[NUMBERING];
  return n?.status === "computed" && typeof n.value === "string" ? n.value : `${OWN_NUMBERING} (${numberingKey([e])})`;
}

/** FNV-1a over a string: a short key - for what came into a step, and for the structure a record is of. */
export function hash(text: string, h = 0x811c9dc5): number {
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * What a drawn structure adds to a step's key, as text: what it is - its
 * atoms' elements, charges, masses and radicals, its bonds' orders, wedges
 * and dative bonds (utils/drawnLink `structureText`) - and what its drawing says by where
 * things lie: on which side of each double bond each neighbour is, the
 * other end's taken together (cis or trans), and the order the neighbours
 * go round each atom a wedge starts from. Not where it is drawn: moved
 * whole, turned, or an atom nudged without crossing a line that matters, it
 * is the same; mirrored, its wedged centres are not, nor a ring of unlike groups with its metal on one face (chem/facesDrawn `facesText`).
 * `faces` false: as Meno had it before it read those, for what an older file's keys were made with.
 */
export function drawnKey(model: Model, ids: readonly number[], faces = true): string {
  const key = drawnAs(model, ids);
  if (!faces) return key;
  const known = facesKeyed.get(model) ?? new Map<string, string>();
  facesKeyed.set(model, known);
  const name = ids.join(",");
  let said = known.get(name);
  if (said == null) {
    const { byId } = pageIndex(model);
    known.set(name, (said = holdsMetal(ids.flatMap((id) => byId.get(id) ?? [])) ? facesText(partOf(model, new Set(ids))).sort().join(",") : ""));
  }
  return said ? `${key},${said}` : key;
}
const facesKeyed = new WeakMap<Model, Map<string, string>>();

const drawnKeyed = new WeakMap<Model, Map<string, string>>();
function drawnAs(model: Model, ids: readonly number[]): string {
  const known = drawnKeyed.get(model) ?? new Map<string, string>();
  drawnKeyed.set(model, known);
  const name = ids.join(",");
  const had = known.get(name);
  if (had != null) return had;
  // (through the drawing's index: the structure's own atoms and bonds alone, however many others the page holds)
  const { byId, bondsOf } = pageIndex(model);
  const at = new Map(ids.flatMap((id) => (byId.has(id) ? [[id, byId.get(id)!] as const] : [])));
  const near = new Map<number, number[]>();
  const bonds = [...new Set(ids.flatMap((id) => bondsOf.get(id) ?? []))].filter((b) => at.has(b.a) && at.has(b.b));
  for (const b of bonds) {
    near.set(b.a, [...(near.get(b.a) ?? []), b.b]);
    near.set(b.b, [...(near.get(b.b) ?? []), b.a]);
  }
  const said: string[] = [];
  for (const a of at.values()) if (a.radical) said.push(`r${a.id}:${a.radical}`);
  for (const b of bonds) {
    if (b.dative) said.push(`d${b.a}-${b.b}`);
    if (b.order === 2) {
      // (each neighbour's side of the line through the bond, measured the same way at both ends)
      const p = at.get(b.a)!;
      const q = at.get(b.b)!;
      const side = (id: number) => {
        const n = at.get(id)!;
        return Math.sign((q.x - p.x) * (n.y - p.y) - (q.y - p.y) * (n.x - p.x));
      };
      for (const n of near.get(b.a) ?? []) if (n !== b.b) for (const m of near.get(b.b) ?? []) if (m !== b.a) said.push(`${n}~${m}:${side(n) * side(m)}`);
    }
    if (b.stereo && b.stereo !== "none") {
      // (round the atom it starts from, anticlockwise, from its lowest-numbered neighbour)
      const c = at.get(b.a)!;
      const round = (near.get(b.a) ?? [])
        .map((id) => ({ id, angle: Math.atan2(at.get(id)!.y - c.y, at.get(id)!.x - c.x) }))
        .sort((u, v) => u.angle - v.angle)
        .map((u) => u.id);
      const first = round.indexOf(Math.min(...round));
      said.push(`w${b.a}:${[...round.slice(first), ...round.slice(0, first)].join(">")}`);
    }
  }
  const key = `${structureText(model, ids)}|${said.sort().join(",")}`;
  known.set(name, key);
  return key;
}

const isText = (v: unknown): v is string => typeof v === "string";

/** An entry's status as a file keeps it (lib/entry `EntryStatus`), or none where it is not one. */
function statusIn(v: unknown): EntryStatus | undefined {
  if (v === "done") return v;
  const o = v as { failed?: unknown; aside?: unknown } | null;
  if (isText(o?.failed)) return { failed: o.failed };
  if (isText(o?.aside)) return { aside: o.aside };
  return undefined;
}

/**
 * A structure drawn's record as a file keeps it (`DrawnRecord`), each part
 * read as data: the entries it came from, by id, each that is no text left
 * out; its properties, each as lib/entry reads one (`propertyIn`), each
 * that does not read left out - all counted (utils/readNotes); its status;
 * what it is of, and why its properties were taken away; and the places a
 * PDF draws it, each whose region does not read left out. None where
 * nothing of it reads.
 */
export function readDrawnRecord(v: unknown): DrawnRecord | undefined {
  const r = v as { id?: unknown; from?: unknown; properties?: unknown; status?: unknown; of?: unknown; stale?: unknown; sources?: unknown } | null;
  if (!r || typeof r !== "object") return undefined;
  const from = readEach(r.from, (id) => (isText(id) ? id : null), "madeFrom");
  const properties: Record<string, Property> = {};
  if (r.properties && typeof r.properties === "object" && !Array.isArray(r.properties)) {
    for (const [name, p] of Object.entries(r.properties as Record<string, unknown>)) {
      const read = name ? propertyIn(p) : undefined;
      if (read) properties[name] = read;
      else leftOut("property");
    }
  }
  const status = statusIn(r.status);
  const sources = readEach(r.sources, sourceIn, "source");
  const record: DrawnRecord = {
    ...(isText(r.id) && r.id ? { id: r.id } : {}),
    ...(from.length ? { from } : {}),
    ...(Object.keys(properties).length ? { properties } : {}),
    ...(status ? { status } : {}),
    ...(isText(r.of) ? { of: r.of } : {}),
    ...(isText(r.stale) ? { stale: r.stale } : {}),
    ...(sources.length ? { sources } : {}),
  };
  return Object.keys(record).length ? record : undefined;
}

/** A region of a PDF's page as a reference's text (lib/chem/reference), read: the same text where it is one, else none. */
const regionIn = (v: unknown): string | undefined => {
  const read = isText(v) ? readRef(v) : null;
  return read && "ref" in read && "pdf" in read.ref ? (v as string) : undefined;
};

/** A place a PDF draws a structure, as a file keeps it (`CompoundSource`): its region, which it must have, and what else of it reads; or none. */
function sourceIn(v: unknown): CompoundSource | null {
  const s = v as { at?: unknown; caption?: unknown; label?: unknown; named?: unknown; unsure?: unknown; checked?: unknown; was?: unknown } | null;
  const at = s && typeof s === "object" ? regionIn(s.at) : undefined;
  if (!at) return null;
  const caption = regionIn(s!.caption);
  const named = regionIn(s!.named);
  return {
    at,
    ...(caption ? { caption } : {}),
    ...(isText(s!.label) && s!.label ? { label: s!.label } : {}),
    ...(named ? { named } : {}),
    ...(isText(s!.unsure) && s!.unsure ? { unsure: s!.unsure } : {}),
    ...(s!.checked === true ? { checked: true as const } : {}),
    ...(!s!.label && isText(s!.was) && s!.was ? { was: s!.was } : {}),
  };
}

/** Where each of a page's structures, molecules and pictures is: what a set's gestures read (workflow/model `membersSettled`). */
export function placesOf(page: Page): { structures: { ids: number[]; at: Pt }[]; molecules: Map<number, Pt>; pictures: Map<number, Pt> } {
  return {
    structures: drawnIn(page.model),
    molecules: new Map((page.molecules3d ?? []).map((m) => [m.id, m.at])),
    pictures: new Map((page.pictures ?? []).map((p) => [p.id, { x: p.x, y: p.y }])),
  };
}

export { before as readingOrder };

/**
 * What lies inside a frame: the structures drawn (each its atoms' ids), the molecules in 3D and the pictures (by id) whose middles are inside it, each in the order they lie
 * - but for those whose middles lie in `apart`, where one is given (a conversation's card: its room is never what it sees).
 */
export function lyingIn(page: Page, set: Frame, apart?: Frame): { structures: number[][]; molecules: number[]; pictures: number[] } {
  return lying(page, set, apart, false);
}

/** What lies inside a frame (`lyingIn`) as a set made there holds it: the ions of a salt in it one structure, in the place of their middle (chem/saltsDrawn). An ion whose counter-ion lies outside is one alone. */
export function lyingTogether(page: Page, set: Frame): ReturnType<typeof lyingIn> {
  return lying(page, set, undefined, true);
}

/** Each of these structures, those that are one - a salt's ions - made one, in the place of the first of them. */
function madeOne<T extends { ids: number[]; at: Pt }>(page: Page, all: T[]): T[] {
  const { one } = structuresTogether(page, all.map((s) => s.ids));
  if (!one.length) return all;
  const byId = new Map(page.model.atoms.map((a) => [a.id, a]));
  const first = new Map(one.map((g) => [g[0], g]));
  const rest = new Set(one.flatMap((g) => g.slice(1)));
  return all.flatMap((s, i) => {
    const ids = first.get(i)?.flatMap((k) => all[k].ids);
    return rest.has(i) ? [] : [ids ? { ...s, ids, at: middleOfAtoms(byId, ids) } : s];
  });
}

function lying(page: Page, set: Frame, apart: Frame | undefined, together: boolean): { structures: number[][]; molecules: number[]; pictures: number[] } {
  const within = (p: Pt) => inside(set, p) && !(apart && inside(apart, p));
  // (the records of one stack of drawings stand in one place - their middles all but one: where its first is, in the file's order)
  const first = new Map<number, Pt>();
  const there = drawnIn(page.model).filter((s) => within(s.at));
  const structures = (together ? madeOne(page, there) : there)
    .map((s) => {
      if (s.stack != null && !first.has(s.stack)) first.set(s.stack, s.at);
      return { ids: s.ids, at: s.stack != null ? first.get(s.stack)! : s.at };
    })
    .sort((p, q) => before(p.at, q.at))
    .map((s) => s.ids);
  const molecules = (page.molecules3d ?? [])
    .filter((m) => within(m.at))
    .sort((p, q) => before(p.at, q.at))
    .map((m) => m.id);
  const pictures = (page.pictures ?? [])
    .filter((p) => within(p))
    .sort((p, q) => before(p, q))
    .map((p) => p.id);
  return { structures, molecules, pictures };
}

/**
 * Whether a molecule's frames are one compound's conformers wherever it
 * is: those a conformer search made - Meno's own (*3D structures*), or a
 * workflow's - which say so (`conformerSet`) (the maintainer, 2026-10-08):
 * one conformer found included, a set in which one happened to be found,
 * not another kind of thing (the maintainer, 2026-10-21). A file's many
 * geometries are not.
 */
export const conformersOfOne = (m: Pick<Molecule3D, "conformerSet">) => m.conformerSet === true;

/**
 * What a set holds: what made it says - a Render step's, pictures; made by
 * the chemist, structures, where any is drawn - else a conformer set, where
 * every molecule in it is a conformer search's (`conformersOfOne`): each
 * molecule in it a compound, its frames its conformers - else molecules in
 * 3D. A set mixing the two is molecules in 3D, and no step takes it
 * (`plainAmong`).
 */
/** Whether a set can be read as a table in the column: a table it holds, molecules in 3D - on the page or held off it - or structures drawn (structuresTable). None of pictures, a number or a chart, nor of a set with nothing in it. */
export function readAsTable(page: Page, set: WorkflowSet): boolean {
  return !!set.table || holdsMolecules(page, set) || holdsOf(page, set) === "structures";
}

/** Whether a set holds molecules in 3D, any: on the page, or off it (`WorkflowSet.collection`). */
export function holdsMolecules(page: Page, set: WorkflowSet): boolean {
  if (set.collection) return true;
  const holds = holdsOf(page, set);
  return (holds === "molecules" || holds === "conformers") && setMolecules(page, set).length > 0;
}

export function holdsOf(page: Page, set: WorkflowSet): SetHolds {
  // (a step's exit not run yet holds nothing yet: what it will give is flow's `givesOf`)
  if (set.made?.holds) return set.made.holds;
  // (a table or a number it holds: that, whatever lies in its frame)
  if (set.table) return "table";
  if (set.number) return "number";
  if (set.chart) return "chart";
  const { structures } = setMembers(page, set);
  if (structures.length) return "structures";
  const molecules = setMolecules(page, set);
  return molecules.length && molecules.every(conformersOfOne) ? "conformers" : "molecules";
}

/**
 * A molecule in 3D's name, wherever it is named - a set's rows, its entries,
 * a step's lines: its record's title, where its file gives one (an SD
 * file's record's first line), else the file it came from.
 */
export const nameOf = (m: Partial<Pick<Molecule3D, "title" | "name">>): string | undefined => m.title || m.name || undefined;

/** The name given with the compound frame `f` of a molecule in 3D is of - by a list pasted, or a file - which it carries among its properties from the structure drawn it was made of (`recordName`): what names it where it has no name of its own (`nameOf`). */
export const nameGiven = (m: Pick<Molecule3D, "frames" | "properties">, f = 0): string | undefined =>
  m.properties?.length === framesOf(m) ? recordName({ properties: m.properties[f] }) : undefined;

/**
 * Why a step takes no set of `molecules` mixing conformer sets with other
 * molecules in 3D - neither the others' frames are conformers, nor a
 * conformer set's conformers compounds of their own - naming the others,
 * by their titles or names, else their places; none where it does not mix
 * them.
 */
export function plainAmong(molecules: readonly Pick<Molecule3D, "conformerSet" | "title" | "name">[]): string | null {
  const plain = molecules.flatMap((m, i) => (conformersOfOne(m) ? [] : [nameOf(m) || `molecule ${i + 1}`]));
  if (!plain.length || plain.length === molecules.length) return null;
  const named = plain.length > 3 ? `${plain.slice(0, 3).join(", ")} and ${plain.length - 3} more` : plain.join(", ");
  return `It mixes conformer sets with other molecules in 3D: ${named} ${plain.length === 1 ? "is no conformer set" : "are no conformer sets"}`;
}

/** How many entries a set holds, of what kind of set: a structure each, a frame each of a molecule in 3D - one for a path to its last - or a picture each. */
export function countOf(page: Page, set: WorkflowSet): { holds: SetHolds; entries: number; compounds: number } {
  const holds = holdsOf(page, set);
  const { structures, pictures } = setMembers(page, set);
  if (holds === "pictures") return { holds, entries: pictures.length, compounds: pictures.length };
  // (a table's rows; a number, one; a chart's points, or a diagram's levels)
  if (holds === "table") return { holds, entries: set.table?.rows.length ?? 0, compounds: set.table?.rows.length ?? 0 };
  if (holds === "number") return { holds, entries: set.number ? 1 : 0, compounds: set.number ? 1 : 0 };
  if (holds === "chart") {
    const n = !set.chart ? 0 : set.chart.kind === "diagram" ? set.chart.levels.length : set.chart.points.length;
    return { holds, entries: n, compounds: n };
  }
  const molecules = setMolecules(page, set);
  const frames = molecules.reduce((n, m) => n + entriesIn(m), 0);
  // (a large result set's structures drawn, held off the page, as many as it holds)
  const entries = structures.length + (set.drawnCollection?.length ?? 0) + frames;
  // (a set of molecules every one of which is a conformer search's - a Repeat's *Out*, whose steps inside searched - counted as conformers)
  const conformers = holds === "conformers" || (holds === "molecules" && molecules.length > 0 && molecules.every(conformersOfOne));
  return { holds: conformers ? "conformers" : holds, entries, compounds: conformers ? molecules.length : entries };
}

/** A number as Meno writes one: an energy in kcal/mol as the chips write it ("1.89 kcal/mol"), else with all its digits and its unit. */
export function numberShown(n: { value: number; unit: string }): string {
  if (n.unit === "kcal/mol") return aboveText(n.value);
  return `${numberText(n.value)}${n.unit !== "none" ? ` ${n.unit}` : ""}`;
}

/** A set's count line, as its frame says it: how many of what it holds - and, of structures drawn more than the page shows (look `DRAWN_ON_PAGE`), how many it shows of how many - or that it is empty, not run yet, or not kept. */
export function countSaid(b: Pick<WorkflowSet, "notKept" | "made" | "number" | "chart" | "drawnCollection">, count: ReturnType<typeof countOf>, scheme: readonly string[] = []): string {
  // (a result set the file did not keep: how many it held; one kept out of the file from now on, said so;
  // a step's exit not run yet, so - not empty, which would say it ran and gave nothing - while it holds nothing: one copied
  // with what a run gave it says what it holds, as it shows it)
  return b.notKept && !count.entries
    ? `Not kept · ${b.notKept.count}`
    : !count.entries
    ? b.made && !b.made.holds
      ? "Not run yet"
      : "Empty"
    : count.holds === "table"
      ? plural(count.entries, "row")
    : count.holds === "number" && b.number
      ? numberShown(b.number)
    : count.holds === "chart"
      ? plural(count.entries, b.chart?.kind === "diagram" ? "level" : "point")
    : count.holds === "pictures"
      ? plural(count.entries, "picture")
      : count.holds === "structures"
        ? // (more than the page shows - look DRAWN_ON_PAGE - how many it shows of how many it holds)
          b.drawnCollection?.length && count.entries > b.drawnCollection.length
          ? `${(count.entries - b.drawnCollection.length).toLocaleString("en-US")} of ${plural(count.entries, "structure")} shown`
          : // (and what a drawn reaction in its frame says of them: schemeRoles)
            [plural(count.entries, "structure"), ...scheme].join(" \u00b7 ")
        : count.holds === "molecules"
          ? plural(count.compounds, "compound")
          : // (a conformer set: as its exit's chip and its step's line say it - "1,800 conformers of 3 compounds")
            `${plural(count.entries, "conformer", "conformers", true)} of ${plural(count.compounds, "compound")}`;
}

const plural = (n: number, one: string, many = `${one}s`, grouped = false) => `${grouped ? n.toLocaleString("en-US") : n} ${n === 1 ? one : many}`;

/** How many frames a molecule in 3D has: its own geometry, and the rest. */
export const framesOf = (m: Pick<Molecule3D, "frames">) => 1 + (m.frames?.length ?? 0);

/** How many entries a molecule in 3D is: a frame each - but one, its last, where its frames are a path to it; and those it converged on, of an opened optimisation or scan. */
export const entriesIn = (m: Pick<Molecule3D, "frames" | "path" | "entryFrames">) => (m.path ? 1 : (m.entryFrames?.length ?? framesOf(m)));

/**
 * The most entries a result set lays out on the page (docs/WORKFLOWS-FOUNDATION.md,
 * *What a set shows*: up to 50, on the page): one with more holds them
 * itself (`WorkflowSet.collection`), summed up in its frame.
 */
export const LARGE_SET = 50;

/** A collection's molecules as steps take them, each given an id of its own within the set - not one of the page's, which they are not on - kept while the collection is the same. */
const asMolecules = new WeakMap<readonly Omit<Molecule3D, "id" | "at">[], Molecule3D[]>();

/** The molecules in 3D a set holds, in order: its collection's, where it holds one (each its id from -1 down, within the set), else those of the page among its members. */
export function setMolecules(page: Page, set: Frame & Pick<WorkflowSet, "members" | "collection">): Molecule3D[] {
  if (set.collection) {
    let ms = asMolecules.get(set.collection);
    if (!ms) {
      ms = set.collection.map((m, k) => ({ ...m, id: -(k + 1), at: { x: 0, y: 0 } }));
      asMolecules.set(set.collection, ms);
    }
    return ms;
  }
  const byId = new Map((page.molecules3d ?? []).map((m) => [m.id, m]));
  return setMembers(page, set).molecules.map((id) => byId.get(id)!);
}

/**
 * One entry of a set of structures drawn, as Meno's own steps take it and
 * give it (docs/WORKFLOWS-FOUNDATION.md, *Enumerate*): its place among the
 * set's, from 0, and the structure as it is drawn - its atoms and bonds,
 * where they lie on the page, its wedges, labels and all - in 2D - and
 * its record, where it has one (`DrawnRecord`: what a step gave it). Never
 * made 3D here: a step after it does that, as everywhere else.
 */
export type DrawnEntry = { place: number; drawn: Model; record?: DrawnRecord };
/** The structures drawn that come into a step, as its entries: each as it is drawn, with its record where it has one, in the set's order. */
export function drawnEntries(model: Model, structures: readonly (readonly number[])[], records: readonly (DrawnRecord | undefined)[] = []): DrawnEntry[] {
  return structures.map((ids, place) => ({ place, drawn: partOf(model, new Set(ids)), ...(records[place] ? { record: records[place] } : {}) }));
}

/** One entry of a set of molecules in 3D, as a step takes it: its compound by its place among the set's, its number among that compound's conformers, its atoms and bonds, its geometry, its energy. */
export type SetEntry = {
  compound: number;
  number: number;
  atoms: readonly ParsedAtom[];
  bonds: readonly ParsedBond[];
  /** Its atoms' x, y and z in turn, in ångströms. */
  xyz: readonly number[];
  /** In hartrees, where it has one. */
  energy?: number;
  /** The lowest its energy above is told from (utils/lowest): its compound's, of those the step was given and of those split from them before. */
  zero?: Lowest;
  /**
   * Its charge and spin multiplicity, where the calculation it was read
   * from said them: the state it was in, which a step given it keeps -
   * an output's atoms carry no charges of their own.
   */
  charge?: number;
  multiplicity?: number;
  /** How many forms of it it stands for: 2 with its mirror image counted in - or those a conformer search found alike, its rotamers, where it said (`countsFrom`): its Boltzmann weight counts each. */
  degeneracy?: number;
  /** Its degeneracy is its search's own count, which stands as it is: its symmetry is in it (./forms). */
  countsFrom?: "search";
  /** In how many ways its geometry lies on itself, turned alone - its rotational symmetry number - as Meno found it (./forms), or that it cannot be told; none, where it has not been asked for yet. */
  symmetryNumber?: number;
  /**
   * Where its mirror image was counted in (Duplicates, its degeneracy
   * counting both): the atoms the mirror image swaps - its atom i plays the
   * part of atom `mirror[i]` in its mirror image. An average by atom over its
   * conformers takes the mirror image's values so; one that cannot refuses.
   */
  mirror?: number[];
  /** Which stereoisomer it is, from its own geometry, where that has been asked (workflow/configurations). */
  stereo?: EntryStereo;
  /** Why a program step could not do it, where one could not (workflow/failures): an entry of a step's Failed exit. */
  failed?: Failure;
  /** That a run ended converged at its geometry, and how (workflow/converged): of that geometry alone - a record of another counts for none (`convergedOf`). */
  converged?: Converged;
  /** The imaginary frequencies its calculation judged it has, in cm-1 (lib/calc/output `CalcInfo.imaginary`): a mark that it is no minimum. */
  imaginary?: number[];
  /** Its molecule's marks of which frames failed, or are no minimum, did not read (`Molecule3D.marksUnread`): whether it is a minimum is not known. */
  marksUnread?: true;
  name?: string;
  /** Its properties by name, as its molecule's frame has them (`Molecule3D.properties`) - a model's, a descriptor's - each with its unit and what worked it out. */
  properties?: Record<string, Property>;
  /** Its hydrogens not there, and not said to be whole without any (lib/chem/skeleton): given no charge or spin, and no calculation run on it. */
  skeleton?: true;
  /** Its bonds' orders, where its molecule's file gave none (Molecule3D `bondOrders`); and whether the chemist said it is whole without hydrogens: kept by what a step gives back. */
  bondOrders?: Molecule3D["bondOrders"];
  wholeWithoutH?: true;
  /** It is one of only a part of its compound's conformers that came from a search (`Molecule3D.partOf`): what a step makes of it is a part too. */
  partOf?: true;
  /** It is a conformer of a structure of several parts, each searched alone (`Molecule3D.partsAlone`): never weighed as one compound's (`PARTS_ALONE_REFUSED`). */
  partsAlone?: true;
  /** Copies of one conformer are among its compound's (`Molecule3D.mayHoldCopies`): never weighed (`notWeighed`) until *Remove duplicates* has been over them. "ask": whether they are is not measured yet. */
  mayHoldCopies?: true | "ask";
  /**
   * What the calculation it was read from says - the program, the method
   * its energy is of - and what its molecule keeps besides (`keptOf`): the
   * drawing it was made from, its stereo labels, how it was made and what
   * its energies are from. A step that works on entries alone, changing
   * none of them, gives them back with these as they were; a program that
   * works them out anew gives its own.
   */
  calc?: CalcInfo;
  keep?: Kept;
  /** The end it is paired with, where it is the start of a pair a step of two inputs works out (workflow/pairs: Path search's). */
  end?: SetEntry;
  /** Its sides, where it is a guess an *Optimise to a saddle point* step pairs with a reactant side and a product side (workflow/pairs `sideUnlike`). */
  sides?: { reactant: SetEntry; product: SetEntry };
  /** How it was paired with its end, in words (workflow/pairs): "in order, by place: start a #2 with end b #2", "each with each", "matched on pc". */
  paired?: string;
  /**
   * The entries it was made from, by id: its lineage, which its entry
   * record gives as its own (`entryOfSet`, lib/entry `Entry.from`). A
   * *Conformers* step gives each conformer its structure drawn's
   * (`DrawnRecord.from`), the one structure in 3D; its molecule keeps it
   * (`Molecule3D.madeOf`). Not `from`.
   */
  madeOf?: string[];
  /** The molecule in 3D it is a frame of, by id - not its lineage (`madeOf`); which frame, and whether it is that molecule's last. */
  from?: number;
  frame?: number;
  last?: boolean;
};

/**
 * The entries a step that needs whole molecules refuses, by their places:
 * the skeletons among them, each to its Failed exit, kind "refused", with
 * why - the rest run (lib/chem/skeleton `skeletonWhy`).
 */
export function skeletonEntries(kind: StepKind, entries: readonly SetEntry[]): number[] {
  return kindInfo(kind).whole ? entries.flatMap((e, i) => (e.skeleton ? [i] : [])) : [];
}

/**
 * Why a step of `kind` is not run on `entries`, where its plugin needs whole
 * molecules (KindInfo `whole`) and some came in as skeletons - their
 * hydrogens not there (lib/chem/skeleton): counted by molecule, and said
 * before anything is sent. None, where it may run.
 */
export function skeletonsRefused(kind: StepKind, entries: readonly SetEntry[]): string | null {
  if (!kindInfo(kind).whole) return null;
  const skeletons = new Set(entries.flatMap((e, i) => (e.skeleton ? [e.from ?? `#${i}`] : [])));
  return skeletons.size ? skeletonWhy(skeletons.size) : null;
}

/**
 * Why a step of `kind`, whose program is told a multiplicity (KindInfo `whole`), is not run on an entry none was given, or null: one with O2
 * in it. Its atoms' electrons count as a singlet's, all paired, and oxygen in its ground state is a triplet: never set in silence. Conformers of O2 alone are looked for as they come: it has one shape in
 * either state.
 */
export function spinUnsaidWhy(kind: StepKind, e: Pick<SetEntry, "atoms" | "bonds" | "charge" | "multiplicity" | "skeleton">): string | null {
  if (!kindInfo(kind).whole || e.skeleton || (Number.isInteger(e.multiplicity) && e.multiplicity! > 0) || (kind === "conformers" && e.atoms.length === 2)) return null;
  // (given a charge, two O alone are superoxide or another ion, not O2)
  if (e.charge && e.atoms.length === 2) return null;
  return fragmentsOf(e.atoms.length, e.bonds).some((of) => isOxygen(of.map((i) => e.atoms[i]))) ? "O2 has two unpaired electrons, which O=O does not say. Give its multiplicity with a Species step: 3 for its ground state, 1 for singlet oxygen" : null;
}

/**
 * Why a molecule's bond orders are not to be counted on, for values worked
 * out of every bond it has (kinds `givesValues`): they are not known, as its
 * own mark says it (utils/completeness `ordersUnknown`) - its file gave none
 * and none have been found; for a PDB entry, a ligand's, or its chains', which
 * no plugin finds and are given from the dictionary or with their hydrogens,
 * whatever was found of its ligands - or some were estimated from where its
 * atoms stand, which is a guess. None, where they are known: its file's,
 * found from its shape, given from a SMILES or from the dictionary.
 */
export function ordersNotKnownWhy(m: Molecule3D): string | null {
  if (ordersUnknown(m, false)) return "its bond orders are not known";
  if (m.biopolymer && ordersUnknown(m, chainResidues({ atoms: m.atoms, biopolymer: m.biopolymer }).length > 0)) return "the bond orders of its chains are not known";
  const estimated = m.bondOrders === "estimated" || Object.values(m.ligandOrders ?? {}).includes("estimated");
  return estimated ? "its bond orders are estimated from where its atoms stand" : null;
}

/**
 * Why a step that works values out of whole molecules (kinds `givesValues`)
 * works none out of this one: its bond orders are not to be counted on
 * (`ordersNotKnownWhy`), or its hydrogens, or some of them, are not in its
 * file (lib/chem/skeleton) - or both, said together, so that the chemist
 * mends both at once. Such an entry is set aside by name before anything is
 * sent, never counted as the molecule it is not, and the rest are worked out.
 */
export function notDescribedWhy(m: Molecule3D): string | null {
  const orders = ordersNotKnownWhy(m);
  const hydrogens = isSkeleton(m) ? "its hydrogens are not in its file" : null;
  return orders && hydrogens ? `${orders} and ${hydrogens}` : (orders ?? hydrogens);
}

/** What an entry's molecule knew of its bonds' orders and its hydrogens, as a molecule a step gives back keeps it: "Bond orders unknown" stays said over it. */
export function keptKnown(e: Pick<SetEntry, "bondOrders" | "wholeWithoutH">): Pick<Molecule3D, "bondOrders" | "wholeWithoutH"> {
  return { ...(e.bondOrders ? { bondOrders: e.bondOrders } : {}), ...(e.wholeWithoutH ? { wholeWithoutH: true as const } : {}) };
}

/** A molecule's frame `f`: its atoms' x, y and z in turn. */
export function frameXyz(m: Pick<Molecule3D, "atoms" | "frames">, f: number): number[] {
  return f === 0 ? m.atoms.flatMap((a) => [a.x, a.y, a.z]) : (m.frames?.[f - 1] ?? []);
}

/**
 * The entries of molecules in 3D, as a set of `set`. In a compound set
 * each frame of each molecule is a compound of its own - a file of many
 * geometries is many compounds, not conformers because they are many
 * (docs/WORKFLOWS.md, *Compound sets and conformer sets*); in a conformer
 * set each molecule is a compound, its frames its conformers.
 */
/** What a molecule in 3D keeps besides its atoms, bonds and places that an entry of it carries (`SetEntry.keep`). */
export type Kept = Pick<Molecule3D, "drawnFrom" | "drawnAs" | "stereo" | "made" | "centres">;

/**
 * What a molecule keeps besides its atoms, bonds and places: the drawing it
 * was made from, its stereo labels, how it was made, and its bonds to ring
 * centres (eta) - its atoms in the same order, as its entries keep them.
 */
export function keptOf(m: Kept): Kept {
  return {
    drawnFrom: m.drawnFrom,
    drawnAs: m.drawnAs,
    ...(m.stereo ? { stereo: m.stereo } : {}),
    ...(m.made ? { made: m.made } : {}),
    ...(m.centres?.length ? { centres: m.centres } : {}),
  };
}

/**
 * What an entry keeps of its calculation, its atoms renumbered (`order`:
 * the atom each place now has): what the calculation was - the readers,
 * program, version, method, basis, solvation, charge and spin, its
 * imaginary frequencies - and the atoms it held, as numbered now; so that
 * its energy is still one of that calculation, alike with its compound's
 * others not renumbered (`unlikeMade`). Its results as numbered now, but
 * those that cannot be (lib/calc/results `resultsRenumbered`); not the
 * output and the wavefunction it was read from, which number its atoms as
 * they were. `leftBehind`: whether any of it was left so.
 */
export function calcRenumbered(c: CalcInfo, order: readonly number[]): { calc: CalcInfo; leftBehind: boolean } {
  const now = new Array<number>(order.length);
  order.forEach((j, at) => (now[j] = at));
  const { results, source, wavefunction, held, ...level } = c;
  const r = results?.length ? resultsRenumbered(results, order) : { results: [], dropped: 0 };
  return {
    calc: { ...level, ...(r.results.length ? { results: r.results } : {}), ...(held ? { held: held.map((a) => now[a]) } : {}) },
    leftBehind: r.dropped > 0 || !!source || !!wavefunction,
  };
}

/**
 * What an entry keeps besides (`Kept`), its atoms renumbered (`order`: the
 * atom each place now has; `now`, each atom's new place) and its bonds with
 * them (`bondNow`: each bond's new place, -1 where it has none): how it was
 * made and what its drawing was, as they were; the drawing's atom each of
 * its atoms is, its CIP labels and which are chosen and shown, and its bonds
 * to ring centres, as numbered now - its compound's others alike with it
 * still (`unlikeMade`, `keptAlike`).
 */
export function keptRenumbered(k: Kept, order: readonly number[], now: readonly number[], bondNow: readonly number[]): Kept {
  const atoms = (as: readonly number[]) => as.map((a) => now[a]);
  const bonds = (bs: readonly number[]) => bs.map((b) => bondNow[b] ?? -1).filter((b) => b >= 0);
  const st = k.stereo;
  return {
    drawnFrom: k.drawnFrom?.length === order.length ? order.map((j) => k.drawnFrom![j]) : undefined,
    drawnAs: k.drawnAs,
    ...(st
      ? {
          stereo: {
            atoms: Object.fromEntries(Object.entries(st.atoms).map(([a, l]) => [now[Number(a)], l])),
            bonds: Object.fromEntries(Object.entries(st.bonds).flatMap(([b, l]) => ((bondNow[Number(b)] ?? -1) >= 0 ? [[bondNow[Number(b)], l]] : []))),
            ...(st.chosen ? { chosen: { atoms: atoms(st.chosen.atoms), bonds: bonds(st.chosen.bonds) } } : {}),
            ...(st.shown ? { shown: { atoms: atoms(st.shown.atoms), bonds: bonds(st.shown.bonds) } } : {}),
            ...(st.said
              ? {
                  said: {
                    atoms: Object.fromEntries(Object.entries(st.said.atoms).map(([a, w]) => [now[Number(a)], w])),
                    bonds: Object.fromEntries(Object.entries(st.said.bonds).flatMap(([b, w]) => ((bondNow[Number(b)] ?? -1) >= 0 ? [[bondNow[Number(b)], w]] : []))),
                  },
                }
              : {}),
          },
        }
      : {}),
    ...(k.made ? { made: k.made } : {}),
    ...(k.centres?.length ? { centres: k.centres.map((c) => ({ metal: now[c.metal], atoms: atoms(c.atoms) })) } : {}),
  };
}

/** `v` as JSON with every object's keys in order: two values equal as data give the one text. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** What a calculation was, without what is each entry's own: its results, its output, its job among several, its wavefunction, the readers that could not read it. The atoms it held in whatever order they are listed. */
export function calcLevel(c: CalcInfo | undefined): string {
  if (!c) return "";
  const { results: _results, source: _source, job: _job, wavefunction: _wavefunction, unread: _unread, ...level } = c;
  return stableJson(level.held ? { ...level, held: [...level.held].sort((a, b) => a - b) } : level);
}

/** A calculation, or a way of making, in a few words: its program, method and basis, or what its energies are from. */
export function madeWords(e: SetEntry): string {
  const c = e.calc;
  return c ? [c.program, c.method, c.basis].filter(Boolean).join(" ") || "a calculation" : e.keep?.made?.energies ?? "no calculation";
}

/** An entry's stereo labels, centre by centre and bond by bond - not which are shown - or "" where it has none. */
function labelsOf(e: SetEntry): string {
  const st = e.keep?.stereo;
  if (!st || (!Object.keys(st.atoms ?? {}).length && !Object.keys(st.bonds ?? {}).length)) return "";
  return stableJson({ atoms: st.atoms, bonds: st.bonds });
}

/**
 * Why entries cannot stand as conformers of one compound, or null where they
 * can: they must come from the one calculation - its program, version,
 * method, basis, charge and multiplicity, read by the same readers - with
 * their energies from the one source, for those to stand in one list and
 * what made them to be said once; and be of the one configuration as their
 * stereo labels give it, a compound being one stereoisomer.
 */
export function unlikeMade(g: readonly SetEntry[]): string | null {
  const kind = howUnlike(g);
  if (kind === "calculations") return `its entries come from different calculations (${[...new Set(g.map(madeWords))].join("; ")})`;
  if (kind === "sources") return `its entries' energies come from different sources (${[...new Set(g.map(madeWords))].join("; ")})`;
  if (kind === "labels") return "its entries' stereo labels differ: they may be different stereoisomers";
  return null;
}

/** Which way entries are unlike (`unlikeMade`), the first found: their calculations, their energies' sources, their stereo labels - or none. */
export function howUnlike(g: readonly SetEntry[]): "calculations" | "sources" | "labels" | null {
  const one = (f: (e: SetEntry) => string) => new Set(g.map(f)).size <= 1;
  if (!one((e) => calcLevel(e.calc))) return "calculations";
  if (!one((e) => e.keep?.made?.energies ?? "")) return "sources";
  if (!one(labelsOf)) return "labels";
  return null;
}

/** What entries all keep alike (`SetEntry.keep`), part by part: a part one of them keeps otherwise - the drawing it was made from, how it was made - is kept by none. */
export function keptAlike(g: readonly SetEntry[]): Kept {
  const out: Record<string, unknown> = {};
  // (which atoms are bonded to a ring's centre, or have their labels shown, is no list in an order: an entry renumbered has them in another)
  const sorted = (as: readonly number[]) => [...as].sort((a, b) => a - b);
  const listed = (k: Kept | undefined, part: keyof Kept): unknown => {
    if (part === "centres") return k?.centres?.map((c) => ({ metal: c.metal, atoms: sorted(c.atoms) })).sort((a, b) => a.metal - b.metal || a.atoms[0] - b.atoms[0]);
    const st = part === "stereo" ? k?.stereo : undefined;
    if (!st) return k?.[part];
    const set = (l: { atoms: readonly number[]; bonds: readonly number[] } | undefined) => l && { atoms: sorted(l.atoms), bonds: sorted(l.bonds) };
    return { ...st, chosen: set(st.chosen), shown: set(st.shown) };
  };
  for (const k of ["drawnFrom", "drawnAs", "stereo", "made", "centres"] as const) {
    const first = g[0]?.keep?.[k];
    // (signed whole or as before Meno said more: utils/drawnLink)
    if (k === "drawnAs") {
      const signed = signedAlike(g.map((e) => e.keep?.drawnAs));
      if (signed !== undefined) out[k] = signed;
    } else if (first !== undefined && g.every((e) => stableJson(listed(e.keep, k)) === stableJson(listed(g[0].keep, k)))) out[k] = first;
  }
  return out as Kept;
}

/** One frame's marks: why it failed, the imaginary frequencies it was judged to have, and whether its marks did not read - as an entry, or a molecule's frame, has them. */
export type FrameMarks = { failed?: Failure | null; imaginary?: number[] | null; marksUnread?: true };

/**
 * The marks of a molecule made of these frames, in order (one each): why
 * each failed and its imaginary frequencies, a list each where any frame
 * has one; and that its marks did not read, where any frame's did. What
 * every place that makes a molecule of some frames or entries - a step's
 * results, rows of a set's table - gives it, so that no frame that is no
 * minimum, or not known to be one, comes out looking like one.
 */
export function marksOf(frames: readonly FrameMarks[]): Pick<Molecule3D, "failed" | "imaginary" | "marksUnread"> {
  return {
    ...(frames.some((f) => f.failed) ? { failed: frames.map((f) => f.failed ?? null) } : {}),
    // (each frame's as its calculation judged it - none, [], as well as some - null where none judged it)
    ...(frames.some((f) => Array.isArray(f.imaginary)) ? { imaginary: frames.map((f) => (Array.isArray(f.imaginary) ? f.imaginary : null)) } : {}),
    ...(frames.some((f) => f.marksUnread) ? { marksUnread: true as const } : {}),
  };
}

/** A molecule's own marks of frame `f` of `n` (`FrameMarks`). */
export const frameMarks = (m: Pick<Molecule3D, "failed" | "imaginary" | "marksUnread">, f: number, n: number): FrameMarks => ({
  ...(m.failed?.length === n && m.failed[f] ? { failed: m.failed[f] } : {}),
  ...(m.imaginary?.length === n && Array.isArray(m.imaginary[f]) ? { imaginary: m.imaginary[f]! } : {}),
  ...(m.marksUnread ? { marksUnread: true as const } : {}),
});

/** What is said of an entry whose file's marks of failed frames did not read (`SetEntry.marksUnread`). */
export const MARKS_UNREAD = `whether it finished, and so whether it is a minimum, is not known: ${RECORD_UNREAD}`;

export { PATH_FRAME, REFINED_SAID, STARTED_SAID };

/** The one frame of a molecule its frames say is `what`; none where none is, or more than one. */
function frameSaid(m: Pick<Molecule3D, "calc">, what: string): number | null {
  const said = m.calc?.results?.find((r) => r.id === PATH_FRAME && r.on === "frames");
  if (!said || said.on !== "frames") return null;
  const k = said.values.indexOf(what);
  return k >= 0 && said.values.lastIndexOf(what) === k ? k : null;
}

/** Of a path search's molecule, the frame that is the point it refined, as its frames say; none for any other molecule. */
export const refinedFrame = (m: Pick<Molecule3D, "calc">): number | null => frameSaid(m, REFINED_SAID);

/** Of a reaction path's molecule, the frame it started from, as its frames say; none for any other molecule. */
export const startedFrame = (m: Pick<Molecule3D, "calc">): number | null => frameSaid(m, STARTED_SAID);

/** The frame of `n` a molecule's calculation is of: its last - or, a path search's, the point it refined, a reaction path's, the point it started from, its path going on past it. */
export const calcFrame = (m: Molecule3D, n: number): number => refinedFrame(m) ?? startedFrame(m) ?? n - 1;

/**
 * A molecule's calculation as frame `f` of its `n` carries it alone, where
 * it is the frame the calculation is of: whole, but what it says of each
 * frame (a path search's `PATH_FRAME`) that frame's alone - so that a
 * molecule of that one frame holds it as one of one frame, read back as
 * such, and its frames still say which it is.
 */
const calcOfFrame = (calc: CalcInfo, f: number, n: number): CalcInfo =>
  n > 1 && calc.results?.some((r) => r.on === "frames") ? { ...calc, results: calc.results.map((r) => (r.on === "frames" ? { ...r, values: [r.values[f] ?? null] } : r)) } : calc;

/** The imaginary frequencies frame `f` of `n` was judged to have: a conformer's own, else - the frame its calculation is of - its calculation's. */
const imaginaryAt = (m: Molecule3D, f: number, n: number): number[] | undefined =>
  (m.imaginary?.length === n ? m.imaginary[f] : f === calcFrame(m, n) ? m.calc?.imaginary : undefined) ?? undefined;

export function setEntries(molecules: readonly Molecule3D[], holds: "molecules" | "conformers", frames?: (m: Molecule3D) => readonly number[]): SetEntry[] {
  const out: SetEntry[] = [];
  molecules.forEach((m, i) => {
    const n = framesOf(m);
    const energies = m.energies?.length === n ? m.energies : undefined;
    // (the state its calculation was in, where one said it)
    const state = {
      ...(Number.isInteger(m.calc?.charge) ? { charge: m.calc!.charge! } : {}),
      ...(Number.isInteger(m.calc?.multiplicity) && m.calc!.multiplicity! > 0 ? { multiplicity: m.calc!.multiplicity! } : {}),
    };
    const degeneracies = m.degeneracies?.length === n ? m.degeneracies : undefined;
    const symmetry = symmetryMark(m);
    const properties = m.properties?.length === n ? m.properties : undefined;
    // (a skeleton, its hydrogens not there: each frame of it one; and what it knows of its orders, kept with it)
    const whole = {
      ...(isSkeleton(m) ? { skeleton: true as const } : {}),
      ...(m.bondOrders ? { bondOrders: m.bondOrders } : {}),
      ...(m.wholeWithoutH ? { wholeWithoutH: true as const } : {}),
    };
    const keep = keptOf(m);
    const lowest = holds === "conformers" ? lowestKnown(m) : undefined;
    // (what its calculation read is of one geometry - its last: an earlier frame carries the calculation without it)
    const copies = copiesMark(m);
    const calcBefore = m.calc ? (({ results: _r, imaginary: _i, ...rest }) => rest)(m.calc) : undefined;
    // (those asked for - Take frames' - else a path's last frame alone; an opened optimisation or scan, the frames it converged on)
    const taken = frames ? frames(m) : m.path ? [n - 1] : (m.entryFrames ?? Array.from({ length: n }, (_, k) => k));
    for (const f of taken) {
      const xyz = frameXyz(m, f);
      const stereo = stereoKnown({ atoms: m.atoms, bonds: m.bonds, xyz });
      out.push({
        compound: holds === "conformers" ? i : out.length,
        number: holds === "conformers" ? (m.numbers?.[f] ?? f + 1) : 1,
        atoms: m.atoms,
        bonds: m.bonds,
        xyz,
        ...(stereo ? { stereo } : {}),
        // (an energy that is no number - NaN, or infinite - is none)
        ...(energies && Number.isFinite(energies[f]) ? { energy: energies[f] } : {}),
        ...(energies && lowest ? { zero: lowest } : {}),
        ...state,
        ...(degeneracies ? { degeneracy: degeneracies[f] } : {}),
        ...(m.countsFrom ? { countsFrom: m.countsFrom } : {}),
        ...(symmetry?.length === n ? { symmetryNumber: symmetry[f] } : {}),
        ...whole,
        ...(m.mirrors?.length === n && m.mirrors[f] ? { mirror: m.mirrors[f]! } : {}),
        // (its frame's own name, where it has one: an XYZ file's comment line's)
        ...(m.frameNames?.[f] || nameOf(m) ? { name: m.frameNames?.[f] || nameOf(m) } : {}),
        ...(properties && Object.keys(properties[f]).length ? { properties: properties[f] } : {}),
        ...(m.partOf ? { partOf: true as const } : {}),
        ...(m.partsAlone ? { partsAlone: true as const } : {}),
        ...(copies ? { mayHoldCopies: copies } : {}),
        ...(m.calc ? { calc: f === calcFrame(m, n) ? calcOfFrame(m.calc, f, n) : calcBefore } : {}),
        ...(m.failed?.[f] ? { failed: m.failed[f]! } : {}),
        ...(m.converged?.length === n && m.converged[f] ? { converged: m.converged[f]! } : {}),
        // (a conformer's own, frame by frame; a single geometry's, its calculation's - of its last geometry)
        ...(imaginaryAt(m, f, n) ? { imaginary: imaginaryAt(m, f, n) } : {}),
        ...(m.marksUnread ? { marksUnread: true as const } : {}),
        ...(m.madeOf?.length ? { madeOf: [...m.madeOf] } : {}),
        keep,
        from: m.id,
        frame: f,
        last: f === n - 1,
      });
    }
  });
  return holds === "conformers" ? toldTogether(out) : out;
}

/**
 * Entries of conformer sets beside one another, those of one compound told
 * from the lowest of them all (docs/WORKFLOWS.md, *One lowest*): sets made
 * of one structure drawn, of one stereoisomer, by one calculation - two
 * branches' of a workflow, come into one step. Which of another set's
 * conformers that is, its number does not say: only its energy goes on.
 */
export function toldTogether(entries: SetEntry[]): SetEntry[] {
  const firsts = new Map<number, SetEntry>();
  for (const e of entries) if (!firsts.has(e.compound)) firsts.set(e.compound, e);
  const drawn = new Map<string, SetEntry[]>();
  for (const e of firsts.values()) {
    if (!e.zero?.by || !e.keep?.drawnFrom || !e.keep.drawnAs) continue;
    const key = [e.keep.drawnFrom.join(), e.atoms.map((a) => a.el).join()].join("|");
    drawn.set(key, [...(drawn.get(key) ?? []), e]);
  }
  const from = new Map<number, Lowest>();
  for (const g of drawn.values()) {
    for (const e of g) {
      const alike = g.filter((o) => o === e || (signedAlike([o.keep?.drawnAs, e.keep?.drawnAs]) !== undefined && !howUnlike([o, e])));
      const lowest = lowestOf(alike.map((o) => o.zero), e.zero!.by)!;
      if (lowest.energy < e.zero!.energy) from.set(e.compound, { energy: lowest.energy, by: lowest.by });
    }
  }
  return from.size ? entries.map((e) => (from.has(e.compound) ? { ...e, zero: from.get(e.compound)! } : e)) : entries;
}

/** A compound's letter, by its place among a set's: a to z, then aa, ab... (lib/nodes `groupLetter`, one rule for both). */
export const compoundLetter = groupLetter;

/**
 * The thermochemistry an entry's calculation read, that become its
 * properties (docs/WORKFLOWS-FOUNDATION.md, *The entry*): the total free
 * energy, the total enthalpy, the zero-point energy alone (not E + ZPE), and
 * the correction to the free energy (G - E) - each in hartrees, by the
 * reading's id, the one name every plugin that reads them gives them
 * (agreed with Populations, which reads `thermo.free-energy`).
 */
export const THERMO_PROPERTIES = ["thermo.free-energy", "thermo.enthalpy", "thermo.zpve", "thermo.g-correction"] as const;

/**
 * What an entry's calculation was, for its properties (lib/entry `By`): the
 * plugin that read it, the program, method and basis - and, for a thermal
 * quantity, the treatment of its vibrations and the symmetry it took (its
 * point group, its rotational symmetry number), as the program said them.
 */
function byOf(calc: SetEntry["calc"], thermal?: Pick<By, "treatment" | "pointGroup" | "symmetryNumber">): By | undefined {
  if (!calc) return undefined;
  const plugin = calc.readers[0]?.split(" ")[0];
  const by: By = {
    ...(plugin ? { plugin } : {}),
    ...(calc.program ? { program: calc.program } : {}),
    ...(calc.method ? { method: calc.method } : {}),
    ...(calc.basis ? { basis: calc.basis } : {}),
    ...(thermal?.treatment ? { treatment: thermal.treatment } : {}),
    ...(thermal?.pointGroup ? { pointGroup: thermal.pointGroup } : {}),
    ...(thermal?.symmetryNumber != null ? { symmetryNumber: thermal.symmetryNumber } : {}),
  };
  return Object.keys(by).length ? by : undefined;
}

/** A reading of the molecule's as its calculation gave it: its value, where it is a number or a text. */
function readingOf(calc: SetEntry["calc"], id: string): number | string | undefined {
  const r = calc?.results?.find((x) => x.on === "molecule" && x.id === id);
  return r && r.on === "molecule" && (typeof r.value === "number" || typeof r.value === "string") ? r.value : undefined;
}

/**
 * Its calculation's thermochemistry as properties (THERMO_PROPERTIES), each
 * worked out where the program said: the geometry, the temperature and
 * pressure it said it used, never a step's asking, and the solvation as
 * it said it ("none", the gas phase stated; unsaid, not stated). Only an
 * energy in hartrees is taken.
 */
function thermoOf(e: Pick<SetEntry, "calc">, geometry: string): Partial<Record<(typeof THERMO_PROPERTIES)[number], Property>> {
  const calc = e.calc;
  if (!calc?.results?.length) return {};
  const kelvin = readingOf(calc, "thermo.temperature");
  const atm = readingOf(calc, "thermo.pressure");
  const treatment = readingOf(calc, "thermo.treatment");
  const pointGroup = readingOf(calc, "thermo.point-group");
  const sigma = readingOf(calc, "thermo.symmetry-number");
  const at: At = {
    geometry,
    ...(typeof kelvin === "number" ? { kelvin } : {}),
    ...(typeof atm === "number" ? { atm } : {}),
    ...(calc.solvation ? { solvent: calc.solvation } : {}),
  };
  // (each carries the symmetry it was worked out with, as the program printed it: a G with its own sigma, wherever it goes)
  const by = byOf(calc, {
    ...(typeof treatment === "string" ? { treatment } : {}),
    ...(typeof pointGroup === "string" ? { pointGroup } : {}),
    ...(typeof sigma === "number" && Number.isInteger(sigma) && sigma >= 1 ? { symmetryNumber: sigma } : {}),
  });
  const out: Partial<Record<(typeof THERMO_PROPERTIES)[number], Property>> = {};
  for (const id of THERMO_PROPERTIES) {
    const r = calc.results.find((x) => x.on === "molecule" && x.id === id);
    if (!r || r.on !== "molecule" || typeof r.value !== "number" || !Number.isFinite(r.value) || r.quantity !== "energy") continue;
    out[id] = { value: r.value, unit: "Eh", at, ...(by ? { by } : {}), status: "computed" };
  }
  return out;
}

/**
 * Its calculation's vibrations as properties (lib/entry `FREQUENCY`): the
 * table `vibrations`, each row a vibration's frequency in cm-1 (an imaginary
 * one negative), read from the list whose column is a wavenumber - and the
 * property `modes`, in the same order, where every row gives its atoms'
 * displacements. What else the list has stays among its readings: the
 * entry's columns take only units Meno's table has.
 */
function vibrationsOf(e: SetEntry, at: At): { vibrations?: Property; modes?: Property } {
  const list = e.calc?.results?.find((x) => x.on === "list" && x.id === "vibrations");
  if (!list || list.on !== "list") return {};
  const k = list.columns.findIndex((c) => c.quantity === "wavenumber");
  if (k < 0) return {};
  const freqs = list.rows.map((r) => r.cells[k]);
  if (!freqs.length || !freqs.every((f): f is number => typeof f === "number" && Number.isFinite(f))) return {};
  const by = byOf(e.calc);
  const n = 3 * e.atoms.length;
  const moves = list.rows.map((r) => r.move);
  const modes = moves.every((m): m is number[] => Array.isArray(m) && m.length === n && m.every(Number.isFinite)) ? moves : undefined;
  return {
    vibrations: { value: { table: { columns: [FREQUENCY], rows: freqs.map((f) => [f]) } }, unit: "none", at, ...(by ? { by } : {}), status: "computed" },
    ...(modes ? { modes: { value: { modes }, unit: "none" as const, at, ...(by ? { by } : {}), status: "computed" as const } } : {}),
  };
}

/**
 * The names of what an entry's calculation read that it carries as its own
 * properties where its calculation's readings are not kept with it: a
 * conformer of a conformer set, whose molecule keeps one calculation, not
 * its frames' each (run `moleculesOf`, `calcProperties`).
 */
export const CALC_CARRIED: readonly string[] = [...THERMO_PROPERTIES, "vibrations"];

/**
 * What an entry's calculation read, as properties of its own: its
 * thermochemistry (`thermoOf`) and its vibrations' frequencies
 * (`vibrationsOf`, without the modes' displacements, which are large), at
 * its geometry - what a conformer carries, frame by frame, where its
 * molecule cannot keep each conformer's calculation (run `moleculesOf`).
 */
export function calcProperties(e: SetEntry): Record<string, Property> {
  const at: At = { geometry: geometryKey(e.xyz), ...(e.calc?.solvation ? { solvent: e.calc.solvation } : {}) };
  const { vibrations } = vibrationsOf(e, at);
  return { ...thermoOf(e, at.geometry), ...(vibrations ? { vibrations } : {}) };
}

/** An entry without what it carries of a calculation (`CALC_CARRIED`): of a geometry it is no longer at, or one a new calculation reads again. */
export function withoutCarried(e: SetEntry): SetEntry {
  if (!e.properties || !CALC_CARRIED.some((k) => k in e.properties!)) return e;
  const { properties, ...rest } = e;
  const left = Object.fromEntries(Object.entries(properties).filter(([k]) => !CALC_CARRIED.includes(k)));
  return Object.keys(left).length ? { ...rest, properties: left } : rest;
}

/**
 * An entry's free energy G: its calculation's (`thermoOf`), else one it
 * carries (`calcProperties`) - only one of its geometry, worked out, a
 * finite number in hartrees. None where it has none.
 */
export function freeEnergyOf(e: SetEntry): Property | undefined {
  const geometry = geometryKey(e.xyz);
  const p = thermoOf(e, geometry)["thermo.free-energy"] ?? e.properties?.["thermo.free-energy"];
  if (!p || p.status !== "computed" || p.unit !== "Eh" || typeof p.value !== "number" || !Number.isFinite(p.value)) return undefined;
  return p.at?.geometry == null || p.at.geometry === geometry ? p : undefined;
}

/**
 * An entry's imaginary frequencies (cm-1): as its calculation judged them,
 * where it judged some; else, where its vibrations were worked out - its
 * calculation's, or those it carries (`calcProperties`) - those the table
 * lists as negative, none where it lists none: a table with one never reads
 * as none; else none, where its calculation judged none with no table read
 * beside it; "not computed" where none was worked out or judged.
 */
export function imaginaryOf(e: Pick<SetEntry, "imaginary" | "calc" | "properties">): number[] | "not computed" {
  if (e.imaginary?.length) return [...e.imaginary];
  const list = e.calc?.results?.find((x) => x.on === "list" && x.id === "vibrations");
  if (list && list.on === "list") {
    const k = list.columns.findIndex((c) => c.quantity === "wavenumber");
    return k < 0 ? [] : list.rows.map((r) => r.cells[k]).filter((f): f is number => typeof f === "number" && f < 0);
  }
  const table = e.properties?.vibrations?.value;
  // (none read: its calculation's verdict of none, where it gave one)
  if (!e.properties?.vibrations) return Array.isArray(e.imaginary) ? [] : "not computed";
  const rows = typeof table === "object" && table && "table" in table ? table.table.rows : [];
  return rows.map((r) => r[0]).filter((f): f is number => typeof f === "number" && f < 0);
}

/** The names Meno gives what it has found of an entry (`menoProperties`), each a field of a step's entry - its compound, its energy, its vibrations, its state - never one of its own properties. */
const MENO_NAMES = ["group", "number", "energy", ...THERMO_PROPERTIES, "vibrations", "modes", "degeneracy", "mirror", "imaginary", "imaginary.first", "imaginary.second", "name", "state", "failure", "converged"] as const;
export const MENO_OWN: ReadonlySet<string> = new Set(MENO_NAMES);

/** What Meno has found of an entry, as properties by its own names (`MENO_NAMES`, which its type holds it to): its compound as its group, its number, its energy (in hartrees, at its geometry - in the solvation its calculation said - by what worked it out), its calculation's thermochemistry and vibrations, its degeneracy, its mirror image's atoms where one was counted in, how many imaginary frequencies it has and the two largest, its name, its state, and why it failed, where it did. */
function menoProperties(e: SetEntry): Partial<Record<(typeof MENO_NAMES)[number], Property>> {
  const at: At = { geometry: geometryKey(e.xyz), ...(e.calc?.solvation ? { solvent: e.calc.solvation } : {}) };
  const by = byOf(e.calc);
  // (what its energy is, where no calculation says: what made it says - "E(MP2)" its notes named, a force field - so that energies
  //  from two sources, or one from a calculation and one not, are never one column, set against one another: a diagram's levels, a window)
  const energyBy = by ?? (e.keep?.made?.energies ? { method: e.keep.made.energies } : undefined);
  return {
    group: { value: compoundLetter(e.compound), unit: "none", status: "computed" },
    number: { value: e.number, unit: "none", status: "computed" },
    ...(e.energy != null ? { energy: { value: e.energy, unit: "Eh" as const, at, ...(energyBy ? { by: energyBy } : {}), status: "computed" as const } } : {}),
    ...thermoOf(e, at.geometry),
    ...vibrationsOf(e, at),
    ...(e.degeneracy != null ? { degeneracy: { value: e.degeneracy, unit: "none" as const, status: "computed" as const } } : {}),
    ...(e.mirror ? { mirror: { value: { list: [...e.mirror], per: "atom" as const }, unit: "none" as const, status: "computed" as const } } : {}),
    ...imaginaryProperties(e, at),
    ...(e.name ? { name: { value: e.name, unit: "none" as const, status: "computed" as const } } : {}),
    // (whether it is a result to stand on: finished - converged, not failed, its marks read - or why not, in a step's line's words)
    state: { value: entryState(e), unit: "none", status: "computed" },
    // (why it failed, where it did, in its program's own words: for a Filter to send each kind of failure its own way - Runs again)
    ...(e.failed ? { failure: { value: e.failed.why, unit: "none" as const, status: "computed" as const } } : {}),
    // (where a run ended converged at its geometry, how: "optimisation", "saddle point optimisation", "highest point refined" - none where none did)
    ...convergedProperty(e),
  };
}

/** That a run ended converged at an entry's geometry, as a property (workflow/converged): how, at that geometry; none where none did. */
function convergedProperty(e: SetEntry): Partial<Record<"converged", Property>> {
  const c = convergedOf(e);
  return c ? { converged: { value: c.how, unit: "none", at: { geometry: c.geometry }, status: "computed" } } : {};
}

/**
 * An entry's imaginary frequencies as properties, for a chemist to select on
 * with Filter ("imaginary = 1", "imaginary.second < 50 cm-1"): how many its
 * calculation judged it has - 0 where its vibrations were worked out and
 * none is, none at all where they were not (`imaginaryOf`) - and the largest
 * and the next, each as its size in cm-1 (120.5 for 120.5i), where it has
 * them. Meno judges nothing by them: whether one is a minimum, or a saddle
 * point, is the chemist's to say.
 */
function imaginaryProperties(e: Pick<SetEntry, "imaginary" | "calc" | "properties">, at: At): Partial<Record<"imaginary" | "imaginary.first" | "imaginary.second", Property>> {
  const found = imaginaryOf(e);
  if (found === "not computed") return {};
  const sizes = found.map(Math.abs).sort((p, q) => q - p);
  const of = (value: number, unit: "none" | "cm-1"): Property => ({ value, unit, at, status: "computed" });
  return {
    imaginary: of(sizes.length, "none"),
    ...(sizes.length > 0 ? { "imaginary.first": of(sizes[0], "cm-1") } : {}),
    ...(sizes.length > 1 ? { "imaginary.second": of(sizes[1], "cm-1") } : {}),
  };
}

/**
 * What was found of frame `f` of a molecule a set holds, beyond what its
 * table's own columns say - its energy, name and number (workflow/setTable):
 * its properties as its entry record has them (`entryOfSet`) - its own, a
 * model's or a step's, and what it carries of its calculation - with its
 * calculation's thermochemistry and how many imaginary frequencies it has.
 * Read off the molecule itself, no entry made of it: a set's table opens
 * on every entry at once. `key` is its geometry's (lib/entry
 * `geometryKey`), asked for only where one of them is of a geometry.
 */
export function foundOf(m: Molecule3D, f: number, key: () => string): Record<string, Property> {
  const n = framesOf(m);
  const properties = m.properties?.length === n ? m.properties[f] : undefined;
  const calc = m.calc && f === calcFrame(m, n) ? m.calc : undefined;
  const e = { calc, properties, imaginary: imaginaryAt(m, f, n) };
  const at = (): At => ({ geometry: key(), ...(calc?.solvation ? { solvent: calc.solvation } : {}) });
  return {
    ...Object.fromEntries(Object.entries(properties ?? {}).filter(([k]) => !MENO_OWN.has(k) || CALC_CARRIED.includes(k))),
    ...(calc?.results?.some((r) => (THERMO_PROPERTIES as readonly string[]).includes(r.id)) ? thermoOf(e, key()) : {}),
    ...(imaginaryOf(e) === "not computed" ? {} : imaginaryProperties(e, at())),
  };
}

/** How a value of the structure one was made from is named on it (stepRuns `madeRecord`): `made_from.nll`, that one's NLL - never its own. */
export const MADE_FROM = "made_from.";

/**
 * The values of the structure one was made from, as that one's (`made_from.nll`): its own, and what it carried of
 * one it was made from in turn, as it is - one level, still of the structure it was made from, at a remove - its
 * own over them; never which of how many it was (`made`).
 */
export function madeFrom(record: DrawnRecord | undefined): [string, Property][] {
  const had = Object.entries(record?.properties ?? {});
  return [
    ...had.filter(([name]) => name.startsWith(MADE_FROM)),
    ...had.filter(([name]) => !name.startsWith(MADE_FROM) && name !== "made").map(([name, p]): [string, Property] => [`${MADE_FROM}${name}`, p]),
  ];
}

/**
 * A structure drawn as an entry record (lib/entry) reads it - by Filter,
 * and as a table of structures (flow `structuresAsTable`) - by `id`: its
 * record's properties, what it was made from and its status, its drawing
 * no part of it (no structure, no geometry); and Meno's `state` of it:
 * "failed: <why>" where its record says it failed; that it is read
 * otherwise since, where a value it holds is of another reading of it
 * (`anewOf`); else finished (one an earlier step set aside - the same as
 * another - is no failure).
 */
export function drawnAsEntry(e: DrawnEntry, id: string): Entry {
  const status = e.record?.status;
  const anew = anewOf(e.record);
  const state = typeof status === "object" && "failed" in status ? `failed: ${status.failed}` : anew ? readSinceSaid(anew) : FINISHED;
  return {
    id,
    from: e.record?.from ?? [],
    structure: { atoms: [], bonds: [] },
    geometry: { kind: "none" },
    species: null,
    properties: { ...e.record?.properties, state: { value: state, unit: "none", status: "computed" } },
    status: status ?? "done",
  };
}

/** What a step's entry is, as Filter's `state` reads it (docs/WORKFLOWS.md, *Filter*): "finished"; else why not - its failure in a step's line's words ("not converged", "refused"), or "marks not read". */
export const FINISHED = "finished";
/**
 * The condition that keeps only the entries that are results to stand on, as a Filter is given it (`entryState`):
 * here, beside `FINISHED`, so that it is made once that is - never, across an import cycle, before it ("state = undefined").
 */
export const STATE_FINISHED = `state = ${FINISHED}`;
export function entryState(e: Pick<SetEntry, "failed" | "marksUnread">): string {
  if (e.failed) return FAILURE_WORDS[e.failed.kind] ?? e.failed.kind;
  return e.marksUnread ? UNREAD_STATE : FINISHED;
}

/** The properties an entry carries of its own under names Meno gives its own (`menoProperties`), which its entry record reads as Meno's: none, mostly. */
export function shadowedIn(e: SetEntry): string[] {
  if (!e.properties) return [];
  const own = menoProperties(e);
  return Object.keys(e.properties).filter((k) => k in own || ALWAYS_MENO.includes(k));
}

/** Meno's names an entry's own property never stands under, where Meno has none to give: that a run converged is a run's record alone (workflow/converged), never a value an entry carries. */
const ALWAYS_MENO: readonly string[] = ["converged"];

/**
 * A step's entry's structure in its numbering and its species by Meno's one rule, as its entry record holds them
 * (`entryOfSet`): what its constitution and its charge and spin are read from, with none of what was found of it.
 */
export function recordOfSet(e: SetEntry): Pick<Entry, "structure" | "species"> {
  const atoms: EntryAtom[] = e.atoms.map((a) => ({
    el: a.el,
    ...(a.isotope ? { isotope: a.isotope } : {}),
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.radical ? { radical: a.radical } : {}),
  }));
  const written = { atoms: atoms.map((a, i) => ({ ...a, x: e.xyz[3 * i], y: e.xyz[3 * i + 1], z: e.xyz[3 * i + 2] })), bonds: [], ...(e.skeleton ? { skeleton: true } : {}) };
  return {
    // (a coordination bond - the CTfile's type, as a molecule in 3D holds it - as the record marks one: single, so marked)
    structure: { atoms, bonds: e.bonds.map((b) => (b.order === COORDINATION_BOND ? { a1: b.a1, a2: b.a2, order: 1 as const, coordination: true as const } : { a1: b.a1, a2: b.a2, order: b.order as 1 | 2 | 3, ...(b.quadruple ? { quadruple: true as const } : {}) })) },
    species: speciesOf(written, e),
  };
}

/**
 * A step's entry read as Meno's entry record (lib/entry, PR 1 of
 * docs/WORKFLOWS-FOUNDATION.md), by `id`: its structure in its numbering,
 * its geometry, its species by Meno's one rule, and what has been found of
 * it as properties - its energy (in hartrees, at its geometry, by what
 * worked it out), its calculation's thermochemistry and vibrations, its
 * degeneracy, its compound as its group, its number, its name - and as
 * its lineage the entries it was made from (`madeOf`), else the molecule
 * it was a frame of.
 */
export function entryOfSet(e: SetEntry, id: string): Entry {
  const { structure, species } = recordOfSet(e);
  // (its own properties - a model's, a descriptor's - as they came; Meno's names after them, its own: `shadowedIn` names those it gave under them)
  const properties: Record<string, Property> = { ...Object.fromEntries(Object.entries(e.properties ?? {}).filter(([k]) => !ALWAYS_MENO.includes(k))), ...menoProperties(e) };
  return {
    id,
    from: e.madeOf?.length ? [...e.madeOf] : e.from != null ? [`molecule:${e.from}${e.frame != null ? `#${e.frame}` : ""}`] : [],
    structure,
    geometry: { kind: "3d", xyz: [...e.xyz] },
    species,
    properties,
    ...(e.stereo ? { stereo: e.stereo } : {}),
    // (its file's marks of which frames failed did not read: not done, as far as is known)
    status: e.failed ? { failed: e.failed.why } : e.marksUnread ? { failed: MARKS_UNREAD } : "done",
  };
}

/**
 * An entry record as a step's entry again (`entryOfSet`, the other way),
 * where a step of Meno's has made it: its structure, its places, its charge
 * and spin, and its own properties - each as the step left it (lib/steps
 * restructure: a value of a geometry naming it, a label, a value of a
 * structure marked where it is another's). Where it was made from a step's
 * entry (`was`) and is that entry still - the same atoms and bonds, places
 * and charge and spin, only its properties changed (a Tag's) - all that
 * entry held is kept. Where any of them changed, what was worked out at the
 * old ones goes - its calculation, its energy, its marks of failed or not
 * a minimum, its degeneracy, mirror image and stereo - never carried onto
 * another structure or geometry; the molecule it is a frame of (`from`,
 * `frame`) stays, and so does what that entry was made from (`madeOf`), as
 * a program step's entry keeps it: its lineage, at a remove. None where it
 * has no single 3D geometry: a step's entry is one frame in 3D.
 */
export function setEntryOfEntry(e: Entry, place: { compound: number; number: number }, was?: SetEntry): SetEntry | null {
  if (e.geometry.kind !== "3d") return null;
  const xyz = e.geometry.xyz;
  if (xyz.length !== 3 * e.structure.atoms.length) return null;
  const atoms: ParsedAtom[] = e.structure.atoms.map((a, i) => ({
    el: a.el,
    ...(a.isotope ? { isotope: a.isotope } : {}),
    ...(a.charge ? { charge: a.charge } : {}),
    ...(a.radical ? { radical: a.radical } : {}),
    x: xyz[3 * i],
    y: xyz[3 * i + 1],
    z: xyz[3 * i + 2],
  }));
  const bonds: ParsedBond[] = e.structure.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.coordination ? COORDINATION_BOND : b.order, ...(b.quadruple ? { quadruple: true as const } : {}) }));
  const own = Object.fromEntries(Object.entries(e.properties).filter(([k]) => !MENO_OWN.has(k)));
  // (its name where it stands - not one a step marked as of another structure)
  const name = e.properties.name?.status === "computed" ? e.properties.name.value : undefined;
  const made: SetEntry = {
    compound: place.compound,
    number: place.number,
    atoms,
    bonds,
    xyz: [...xyz],
    // (its charge and spin where given - by a calculation, or a Species step - not where its atoms alone say them: a step's entry holds what was given, as one read from an output does)
    ...(e.species?.from.charge === "given" ? { charge: e.species.charge } : {}),
    ...(e.species?.from.multiplicity === "given" ? { multiplicity: e.species.multiplicity } : {}),
    ...(e.species ? {} : { skeleton: true as const }),
    ...(typeof name === "string" ? { name } : was?.name ? { name: was.name } : {}),
    ...(Object.keys(own).length ? { properties: own } : {}),
    ...(was?.from != null ? { from: was.from } : {}),
    ...(was?.frame != null ? { frame: was.frame } : {}),
    ...(was?.last != null ? { last: was.last } : {}),
    ...(was?.madeOf?.length ? { madeOf: [...was.madeOf] } : {}),
  };
  if (!was || !sameAs(was, made)) return made;
  // (that entry still: all it held, its properties as the step left them - and its charge and spin given, where the step gave the ones it had)
  const { properties: _, ...held } = was;
  // (what it carries of its calculation - a conformer's free energy, its vibrations - of that geometry still: kept, as its calculation is)
  const carried = Object.fromEntries(CALC_CARRIED.flatMap((k) => (was.properties?.[k] ? [[k, was.properties[k]]] : [])));
  const properties = { ...own, ...carried };
  return {
    ...held,
    compound: place.compound,
    number: place.number,
    ...(made.charge != null ? { charge: made.charge } : {}),
    ...(made.multiplicity != null ? { multiplicity: made.multiplicity } : {}),
    ...(Object.keys(properties).length ? { properties } : {}),
    ...(made.name ? { name: made.name } : {}),
  };
}

/** A step's entry's charge and spin as in use - given, or as its atoms say them (`speciesOf`) - or none, a skeleton's. */
function speciesNow(e: SetEntry): string {
  const s = entryOfSet(e, "").species;
  return s ? `${s.charge}|${s.multiplicity}` : "none";
}

/** Whether two step's entries are one: the same atoms, in order, the same bonds, places, and charge and spin in use - one given that its atoms say already is the same. */
function sameAs(a: SetEntry, b: SetEntry): boolean {
  const atom = (x: ParsedAtom) => `${x.el}|${x.isotope ?? ""}|${x.charge ?? 0}|${x.radical ?? ""}`;
  const bond = (x: ParsedBond) => `${Math.min(x.a1, x.a2)}-${Math.max(x.a1, x.a2)}:${orderSaid(x)}`;
  return (
    a.atoms.length === b.atoms.length &&
    a.atoms.every((x, i) => atom(x) === atom(b.atoms[i])) &&
    a.bonds.map(bond).sort().join() === b.bonds.map(bond).sort().join() &&
    geometryKey(a.xyz) === geometryKey(b.xyz) &&
    speciesNow(a) === speciesNow(b)
  );
}

/**
 * A set's collection's hash (docs/WORKFLOWS-FOUNDATION.md, *Sets and
 * collections*): of its members, in order - each structure's atoms and
 * bonds, each molecule's atoms and every frame's places (lib/entry
 * `geometryKey`), each picture's image - so that what a set holds is told
 * apart by it, and the same again by the same. FNV-1a, twice over, 64 bits
 * as hex.
 */
export function collectionHash(page: Page & { pictures?: readonly Pick<PictureItem, "id" | "x" | "y" | "sha256">[] }, set: Frame & Pick<WorkflowSet, "members" | "collection" | "drawnCollection">): string {
  const { structures, pictures } = setMembers(page, set);
  const atoms = new Map(page.model.atoms.map((a) => [a.id, a]));
  const shown = new Map((page.pictures ?? []).map((p) => [p.id, p as Partial<Pick<PictureItem, "sha256">>]));
  const parts: string[] = [];
  for (const ids of structures) {
    const inIt = new Set(ids);
    const els = ids.map((id) => `${atoms.get(id)!.el}${atoms.get(id)!.charge ?? ""}`).join(",");
    const bonds = page.model.bonds.filter((b) => inIt.has(b.a) && inIt.has(b.b)).map((b) => `${ids.indexOf(b.a)}-${ids.indexOf(b.b)}:${orderSaid(b)}`).join(",");
    parts.push(`s|${els}|${bonds}`);
  }
  // (a large result set's, held off the page: each by its own atoms' order, as those on it are by theirs)
  for (const m of set.drawnCollection ?? []) {
    const at = new Map(m.atoms.map((a, i) => [a.id, i]));
    parts.push(`s|${m.atoms.map((a) => `${a.el}${a.charge ?? ""}`).join(",")}|${m.bonds.map((b) => `${at.get(b.a)}-${at.get(b.b)}:${orderSaid(b)}`).join(",")}`);
  }
  for (const m of setMolecules(page, set)) {
    const frames = Array.from({ length: framesOf(m) }, (_, f) => geometryKey(frameXyz(m, f))).join(",");
    parts.push(`m|${m.atoms.map((a) => a.el).join(",")}|${frames}`);
  }
  for (const id of pictures) parts.push(`p|${shown.get(id)?.sha256 ?? id}`);
  const text = parts.join("\n");
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/** What a set holds itself, on no page (`collection`), said - "118 molecules", "400 conformers" - for what goes with it when it is deleted; none where it holds none. */
/** Whether a set holds what is on no page - a large set's molecules in 3D (`collection`), structures drawn it does not show (`drawnCollection`) - which go with it: deleting it asks first. */
export const holdsOwn = (set: Pick<WorkflowSet, "collection" | "drawnCollection"> | undefined): boolean => !!(set?.collection?.length || set?.drawnCollection?.length);

export function heldOwn(page: Page, set: WorkflowSet): string | undefined {
  // (structures drawn it holds off the page - those it does not show: they go with it; those it shows are the page's)
  if (set.drawnCollection?.length) return `${set.drawnCollection.length.toLocaleString("en-US")} ${set.drawnCollection.length === 1 ? "structure" : "structures"}`;
  if (!set.collection?.length) return undefined;
  const { holds, entries } = countOf(page, set);
  const noun = holds === "conformers" ? "conformer" : "molecule";
  return `${entries.toLocaleString("en-US")} ${entries === 1 ? noun : `${noun}s`}`;
}

/** Why a step that weighs a set's frames as one compound's conformers - Populations, Ensemble - refuses those of a structure of several parts, each searched alone (`SetEntry.partsAlone`): one part varied at a time, the rest at their lowest, its shares would be of nothing. */
export const PARTS_ALONE_REFUSED = "A structure of several parts, each searched alone: each part's conformers are its own, and no shares of the whole are given";

/** Why entries are not weighed as one compound's conformers - by Populations, by Ensemble: each part of theirs searched alone, or copies of one conformer among them (workflow/copies) - measured here, where the page has not yet. None where they are. */
export const notWeighed = (entries: readonly SetEntry[]): string | null => (entries.some((e) => e.partsAlone) ? PARTS_ALONE_REFUSED : copiesThere(entries) ? COPIES_SAID : null);

/** Entries that were weighed (`notWeighed`): no copy among them, so none marked. */
export const weighedOnce = (entries: readonly SetEntry[]): SetEntry[] =>
  entries.map((e) => {
    if (!e.mayHoldCopies) return e;
    const { mayHoldCopies: _asked, ...once } = e;
    return once;
  });
