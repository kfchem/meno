/**
 * A file or a copy written before a small cage's bridgeheads said each other's hand (lib/chem/perception/stereo/units `tiesWithin`),
 * settled as it is read: each key it keeps of a structure with such a cage - or a small fused bicycle - not wholly drawn is made the one
 * this Meno gives that structure, where it is the one versions to 0.1.39 gave it as it is drawn (lib/chem/identity `identityUntied`). So a
 * step's values, a structure's lasting id, a step's run, a name that follows its structure and a molecule in 3D stay its own. Any other
 * key is left: the structure was edited since, and it is another's, as before. Where a key stands:
 *
 * - `record.of` of a set's members, of what it carries and holds off the page, and of what a run gave (workflow/entries `drawnHash`);
 * - `ran.on.structures` of a step, after the colon (workflow/compoundOf `compoundHash`);
 * - `name.of` of a name that follows its structure (utils/nameKeys `keyOfPart`);
 * - `drawnAs` of a molecule in 3D, on the page, in a set or given by a run, and of an arrow's atom map, and `names.as` of the atoms a step
 *   names (utils/drawnLink `signatureOf`).
 *
 * What this Meno writes says that its keys follow the ties (lib/fileForms `TIES_FOLLOWED`), and nothing of it is looked at. Of what does
 * not, only a structure of two rings or more, or with a label that may hold them, is read.
 */
import { handsSaidForAnother, identity, identityUntied, type IdentityInput } from "../../../../lib/chem/identity";
import { TIES_FOLLOWED, type SavedData } from "../../../../lib/fileForms";
import { drawnWith } from "../../../../lib/fileForms/arrangementsUntold";
import { identityInputOf } from "../chem/identityOf";
import { mapAtoms } from "../chem/atomMap";
import { partOf } from "../chem/structuresIn";
import type { ArrowAtomMap, Model } from "../store/types";
import { compoundHash } from "../workflow/compoundOf";
import { drawingKey, hash, keyText, recordInputOf, structuresOf } from "../workflow/entries";
import { signatureOf, signedAs } from "./drawnLink";
import { noting } from "./readNotes";

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";

/** Whether `m`, a drawing as a file holds it, has a structure of two rings or more, or a label that stands for atoms: asked before anything is read. */
function mayTie(m: Saved): boolean {
  if (!Array.isArray(m.atoms) || !Array.isArray(m.bonds)) return false;
  if (m.atoms.some((a) => isObject(a) && isObject(a.abbrev))) return true;
  const to = new Map<unknown, unknown>();
  const top = (x: unknown): unknown => {
    let at = x;
    while (to.has(at)) at = to.get(at);
    return at;
  };
  const rings = new Map<unknown, number>();
  for (const b of m.bonds) {
    if (!isObject(b) || b.hydrogen === true) continue;
    const [p, q] = [top(b.a), top(b.b)];
    const closed = (rings.get(p) ?? 0) + (p === q ? 1 : (rings.get(q) ?? 0));
    if (p !== q) to.set(q, p);
    if (closed > 1) return true;
    rings.set(p, closed);
  }
  return false;
}

/** What versions to 0.1.39 called a structure with such a tie open, and what this Meno does. */
type Cage = { ids: readonly number[]; of: ReadonlyMap<string, string>; compound: ReadonlyMap<string, string>; text: ReadonlyMap<string, string> };

/** The structure `ids` of `model`, its keys of then and now; none where no tie of it is open, or a damaged file's cannot be drawn out. */
function cageOf(model: Model, ids: readonly number[]): Cage | null {
  try {
    const { input, unread, units } = recordInputOf(partOf(model, new Set(ids)));
    const was = identityUntied(input);
    if (!was) return null;
    const now = identity(input);
    const key = (found: typeof now) => hash(keyText(found, unread, () => drawingKey(model, ids)) + units).toString(36);
    // (a hand that sets nothing was left out of the drawing a record's key was kept by then: the key was the plain cage's or its own, whichever was asked first)
    const plain = without(input, handsSaidForAnother(input));
    const wasPlain = plain && identity(plain).text === now.text ? identityUntied(plain) : undefined;
    const is = key(now);
    const before = [was, ...(wasPlain ? [wasPlain] : [])].map(key);
    const compound = (of: string) => compoundHash(model, ids, of);
    const said = unread.length ? "? " : "";
    return {
      ids,
      of: new Map(before.map((of) => [of, is])),
      compound: new Map(before.flatMap((of) => [[compound(of), compound(is)]].filter((x): x is [string, string] => !!x[0] && !!x[1]))),
      text: new Map([[said + was.text, said + now.text]]),
    };
  } catch {
    return null;
  }
}

/** `input` with no hand at the centres `at`; none where there are none. */
const without = (input: IdentityInput, at: readonly number[]): IdentityInput | null =>
  at.length ? { ...input, atoms: input.atoms.map((a, i) => (at.includes(i) ? (({ tetra: _hand, ...rest }) => rest)(a) : a)) } : null;

/** A hand as a signature says it. */
const HAND = /,c(\d+):-?1(?=,|$)/g;

/** The signature `was` of `ids` as this Meno writes it, where it is theirs but for a bridgehead's hand that sets nothing now (norbornene's); `was` for any other. */
function signatureNow(was: string, model: Model, ids: readonly number[]): string {
  const now = signatureOf(model, ids);
  if (now === was) return was;
  const part = partOf(model, new Set(ids));
  const said = new Set([...now.matchAll(HAND)].map((x) => x[1]));
  const hands = new Set(handsSaidForAnother(identityInputOf(part).input).map((i) => `${part.atoms[i].id}`).filter((id) => !said.has(id)));
  // (a signature with no configuration has no place for them either)
  const bare = was.replace(HAND, (hand, id: string) => (hands.has(id) ? "" : hand)).replace(/,\|$/, "");
  return bare !== was && signedAs(bare, model, ids) ? now : was;
}

/** `data` with each such key as it is now, its atoms and bonds read by `read` (utils/copyPaste `readDrawn`); the same data where it says its keys follow the ties, or has none. */
export function tiesSettled(data: SavedData, read: (drawn: { atoms: unknown; bonds: unknown }) => Model | null): SavedData {
  if (data.tiesFollowed === TIES_FOLLOWED.tiesFollowed) return data;
  const modelOf = (m: Saved) => (mayTie(m) ? noting(() => read({ atoms: m.atoms, bonds: m.bonds })).value : null);
  let any = false;
  /** `o` with the text at `key` as `now` has it. */
  const settled = (o: Saved, key: string, now: string | undefined): Saved => {
    if (now == null || now === o[key]) return o;
    any = true;
    return { ...o, [key]: now };
  };
  const record = (m: Saved, cage: Cage | null | undefined): Saved => (cage && isObject(m.record) && isText(m.record.of) ? { ...m, record: settled(m.record, "of", cage.of.get(m.record.of)) } : m);

  const page = modelOf(data);
  const cages = page ? structuresOf(page).flatMap((ids) => cageOf(page, ids) ?? []) : [];
  const cageAt = new Map(cages.flatMap((c) => c.ids.map((id) => [id as unknown, c] as const)));
  const off = drawnWith(data, {
    member: (m) => (isObject(m) && Array.isArray(m.structure) ? record(m, cageAt.get(m.structure[0])) : m),
    model: (m) => {
      const model = isObject(m) && isObject(m.record) && isText(m.record.of) ? modelOf(m) : null;
      return model ? record(m as Saved, cageOf(model, model.atoms.map((a) => a.id))) : m;
    },
  });
  if (!cages.length) return any ? off : data;

  const signed = (o: Saved, key: string, from: readonly unknown[]): Saved => {
    const was = o[key];
    const ids = from.filter((id): id is number => typeof id === "number");
    if (!isText(was) || !ids.some((id) => cageAt.has(id))) return o;
    try {
      return settled(o, key, signatureNow(was, page!, ids));
    } catch {
      return o;
    }
  };
  /** Each molecule in 3D made from the drawing that `v` holds, however deep, its link as it is now. */
  const linked = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.some(isObject) ? v.map(linked) : v;
    if (!isObject(v)) return v;
    if (Array.isArray(v.drawnFrom)) return signed(v, "drawnAs", v.drawnFrom);
    return Array.isArray(v.atoms) ? v : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, linked(x)]));
  };
  const compounds = new Map(cages.flatMap((c) => [...c.compound]));
  const step = (s: unknown): unknown => {
    if (!isObject(s)) return s;
    const names = isObject(s.names) && Array.isArray(s.names.atoms) ? { names: signed(s.names, "as", s.names.atoms) } : {};
    const on = isObject(s.ran) && isObject(s.ran.on) && Array.isArray(s.ran.on.structures) ? s.ran.on : null;
    const structures = (on?.structures as unknown[] | undefined)?.map((said) => {
      const at = isText(said) ? said.indexOf(":") : -1;
      const now = at < 0 ? undefined : compounds.get((said as string).slice(at + 1));
      if (!now) return said;
      any = true;
      return (said as string).slice(0, at + 1) + now;
    });
    return { ...s, ...names, ...(on ? { ran: { ...(s.ran as Saved), on: { ...on, structures } } } : {}), ...("runs" in s ? { runs: linked(s.runs) } : {}) };
  };
  const each = (o: Saved, key: string, change: (v: unknown) => unknown): Saved => (Array.isArray(o[key]) ? { ...o, [key]: (o[key] as unknown[]).map(change) } : o);
  const workflow = (w: Saved): Saved => each(each(w, "steps", step), "sets", linked);
  let out = workflow(off as Saved);
  if (isObject(out.flow)) out = { ...out, flow: workflow(out.flow) };
  out = each(out, "molecules3d", linked);
  out = each(out, "captions", (c) => {
    const cage = isObject(c) && isObject(c.name) && isObject(c.of) ? cageAt.get(c.of.atom) : undefined;
    const name = cage && ((c as Saved).name as Saved);
    return name && isText(name.of) ? { ...(c as Saved), name: settled(name, "of", cage.text.get(name.of)) } : c;
  });
  out = each(out, "arrows", (a) => {
    if (!isObject(a) || !isObject(a.atomMap)) return a;
    try {
      return { ...a, atomMap: signed(a.atomMap, "drawnAs", [...mapAtoms(a.atomMap as unknown as ArrowAtomMap)]) };
    } catch {
      return a;
    }
  });
  return any ? out : data;
}
