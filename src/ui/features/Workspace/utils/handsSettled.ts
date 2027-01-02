/**
 * A file saved before Meno read from a drawing's wedges how the donors of a centre of five or six stand (chem/shapesOfDrawing), settled as it
 * is read: a step's record of a structure that states it - the wedge octahedron of an [Co(en)3]3+ - was given for the same drawing without
 * that word, so its key (workflow/entries `drawnHash`) is made the one the structure has now, and what the step said of it stays: that Meno
 * took such wedges for ones it could not read, so its key had the drawing itself in it. Which
 * file is one is told by the drawing itself, with no number: a centre whose donors Meno has read keeps them (`config`'s `about`), and one
 * in such a file keeps none. A structure edited since the record was given has neither key, and is taken for another, as before.
 */
import { identity, identityUntied } from "../../../../lib/chem/identity";
import type { SavedData } from "../../../../lib/fileForms";
import { drawnWith } from "../../../../lib/fileForms/arrangementsUntold";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { partOf } from "../chem/structuresIn";
import type { Model } from "../store/types";
import { drawingKey, hash, keyText, structureInputOf } from "../workflow/entries";
import { noting } from "./readNotes";

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);

/** Whether `m`, a drawing as a file holds it, has an atom with a wedge narrow at it and five or six bonds, or a label that holds a wedge: asked before anything is read. */
function mayState(m: Saved): boolean {
  if (!Array.isArray(m.atoms) || !Array.isArray(m.bonds)) return false;
  const count = new Map<unknown, number>();
  for (const b of m.bonds) if (isObject(b) && ofTheStructure({ hydrogen: b.hydrogen === true })) for (const x of [b.a, b.b]) count.set(x, (count.get(x) ?? 0) + 1);
  if (m.atoms.some((a) => isObject(a) && isObject(a.abbrev) && /"stereo":"(up|down)"/.test(JSON.stringify(a.abbrev)))) return true;
  return m.bonds.some((b) => isObject(b) && (b.stereo === "up" || b.stereo === "down") && [5, 6].includes(count.get(b.narrow ?? b.a) ?? 0));
}

/** `data` with the key of each such record as it is now, its atoms and bonds read by `read` (utils/copyPaste `readDrawn`); the same data where there is none. */
export function handsSettled(data: SavedData, read: (drawn: { atoms: unknown; bonds: unknown }) => Model | null): SavedData {
  const modelOf = (m: Saved) => (mayState(m) ? noting(() => read({ atoms: m.atoms, bonds: m.bonds })).value : null);
  let any = false;
  const record = (r: unknown, model: Model | null, ids: readonly number[]): unknown => {
    if (!model || !isObject(r) || typeof r.of !== "string") return r;
    const of = keyNow(r.of, model, ids);
    if (of === r.of) return r;
    any = true;
    return { ...r, of };
  };
  let page: Model | null | undefined;
  const settled = drawnWith(data, {
    member: (m) => (isObject(m) && "record" in m && Array.isArray(m.structure) ? { ...m, record: record(m.record, (page ??= modelOf(data)), m.structure as number[]) } : m),
    model: (m) => {
      if (!isObject(m) || !("record" in m)) return m;
      const model = modelOf(m);
      return { ...m, record: record(m.record, model, model?.atoms.map((a) => a.id) ?? []) };
    },
  });
  return any ? settled : data;
}

/** `of`, or - where it is the key the structure `ids` of `model` had with how its donors stand left out, and it keeps none of them - the key it has now. */
function keyNow(of: string, model: Model, ids: readonly number[]): string {
  try {
    const part = partOf(model, new Set(ids));
    if (part.atoms.some((a) => a.config && a.config !== "open" && "about" in a.config)) return of;
    const { input, unread } = structureInputOf(part);
    if (!input.shaped?.length || input.unstated) return of;
    const drawing = () => drawingKey(model, ids);
    const { shaped: _shaped, ...before } = input;
    // (or as it was written while a small cage's bridgeheads did not say each other's hand: lib/chem/identity `identityUntied`)
    const was = (x: { text: string } | undefined) => !!x && hash(`${x.text}|as drawn|${drawing()}`).toString(36) === of;
    return was(identity(before)) || was(identityUntied(before)) ? hash(keyText(identity(input), unread, drawing)).toString(36) : of;
  } catch {
    // (a structure of a damaged file that cannot be drawn out: its record is left as the file has it, and the page is read)
    return of;
  }
}
