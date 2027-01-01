/**
 * The values a file of version 0.1.37 keeps, worked out by a plugin from a structure drawn that this Meno reads otherwise (chem/readSince):
 * each says so (lib/entry `Property.anew`), as the file is read and before anything else of it is. The value stands as it was, for the
 * chemist to see; its row says that it is not one to stand on (workflow/entries `readAnewOf`), and a step that takes it in has another
 * thing coming in than it ran on. Asked of the structures on the page, of those a large set holds off it, and of those of a step's
 * earlier runs, and of a copy's alike (docs/FILE-IO.md, *Files saved by earlier builds*).
 */
import { electronsAsFiled, groupsAsFiled, pairsAsFiled, type SavedData } from "../../../../lib/fileForms";
import { drawnWith } from "../../../../lib/fileForms/arrangementsUntold";
import { partOf } from "../chem/structuresIn";
import type { ReadAnew } from "../../../../lib/entry";
import { mayBeReadAnew, readAnew } from "../chem/readSince";
import type { Model } from "../store/types";
import { MADE_FROM } from "../workflow/entries";
import { noting } from "./readNotes";

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);

/** Of a file of that version, how each structure a set holds off the page is read otherwise now, null where it is not: a list for each set with any, by its id (workflow/flow `keysOfEarlierForm`). */
export type HeldAnew = ReadonlyMap<number, readonly (ReadAnew | null)[]>;

/** `data`, its values so marked, its atoms and bonds read by `read` (utils/copyPaste `readDrawn`); and, where it says that it may hold some, what its sets hold off the page that is read otherwise. The same data where it does not. */
export function valuesReadAnew(data: SavedData, read: (drawn: { atoms: unknown; bonds: unknown }) => Model | null): { data: SavedData; held?: HeldAnew } {
  if (data.valuesToRead !== true) return { data };
  const { valuesToRead: _said, ...rest } = data;
  // (what does not read is counted as the file itself is read, not here: utils/readNotes)
  const readOf = (atoms: unknown, bonds: unknown) => noting(() => read({ atoms, bonds })).value;
  /** A drawing as it is read now, and as the file had it. */
  const drawing = ({ atoms, bonds }: Saved): { now: Model; then: Model } | null => {
    if (!Array.isArray(atoms) || !Array.isArray(bonds) || !mayBeReadAnew(atoms.filter(isObject))) return null;
    const filed = pairsAsFiled(electronsAsFiled(groupsAsFiled(atoms)), bonds);
    const [now, then] = [readOf(atoms, bonds), readOf(filed.atoms, filed.bonds)];
    return now && then ? { now, then } : null;
  };
  // (the page's read once, and only where a value of one of its structures is to be asked of)
  let page: ReturnType<typeof drawing> | undefined;
  // (a structure held off the page once, for its values and for the steps it comes into)
  const own = new Map<Saved, ReadAnew | null>();
  const ofDrawing = (m: Saved): ReadAnew | null => {
    if (!own.has(m)) {
      const it = drawing(m);
      own.set(m, it && readAnew(it.now, it.then));
    }
    return own.get(m)!;
  };
  const marked = (record: unknown, read: () => ReadAnew | null): unknown => {
    if (!isObject(record) || !isObject(record.properties)) return record;
    const given = Object.entries(record.properties);
    const worked = new Set(given.filter(([name, p]) => !name.startsWith(MADE_FROM) && workedOut(p, record.properties as Saved)).map(([name]) => name));
    const anew = worked.size ? read() : null;
    return anew ? { ...record, properties: Object.fromEntries(given.map(([name, p]) => [name, worked.has(name) ? { ...(p as Saved), anew } : p])) } : record;
  };
  const onPage = (ids: readonly number[]): ReadAnew | null => {
    if (page === undefined) page = drawing(rest);
    return page && readAnew(partOf(page.now, new Set(ids)), partOf(page.then, new Set(ids)));
  };
  const sets = [rest.sets, (rest.flow as Saved | undefined)?.sets].flatMap((l) => (Array.isArray(l) ? l.filter(isObject) : []));
  return {
    data: drawnWith(rest, {
      member: (m) => (isObject(m) && "record" in m && Array.isArray(m.structure) ? { ...m, record: marked(m.record, () => onPage(m.structure as number[])) } : m),
      model: (m) => (isObject(m) && "record" in m ? { ...m, record: marked(m.record, () => ofDrawing(m)) } : m),
    }),
    held: new Map(
      sets.flatMap((s): [number, (ReadAnew | null)[]][] => {
        const held = Array.isArray(s.drawnCollection) ? s.drawnCollection.map((m) => (isObject(m) ? ofDrawing(m) : null)) : [];
        return typeof s.id === "number" && held.some(Boolean) ? [[s.id, held]] : [];
      }),
    ),
  };
}

/**
 * Whether `p` is a value a plugin worked out of the structure as it was handed it: not a label, nor one of the structure it was made from
 * (`MADE_FROM`, by its name), nor one given with the SMILES the structure was drawn from, which is of that SMILES.
 */
function workedOut(p: unknown, all: Saved): boolean {
  if (!isObject(p) || p.status !== "computed" || p.label === true || !isObject(p.by) || typeof p.by.plugin !== "string" || p.by.plugin === "meno") return false;
  const made = [all.smiles, all.made].flatMap((x) => (isObject(x) && isObject(x.by) ? [JSON.stringify(x.by)] : []));
  return !made.includes(JSON.stringify(p.by));
}
