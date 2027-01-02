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
 * not, only a structure whose rings tie two of its atoms, by its graph, or with a label that may close them, is read.
 */
import { handsSaidForAnother, identity, identityUntied, type Identity, type IdentityInput } from "../../../../lib/chem/identity";
import { tiesWithin } from "../../../../lib/chem/perception/stereo/units";
import { TIES_FOLLOWED, type SavedData } from "../../../../lib/fileForms";
import { drawnWith } from "../../../../lib/fileForms/arrangementsUntold";
import { identityInputOf } from "../chem/identityOf";
import { mapAtoms } from "../chem/atomMap";
import { heldTogether, partOf } from "../chem/structuresIn";
import type { ArrowAtomMap, Model } from "../store/types";
import { compoundHash } from "../workflow/compoundOf";
import { drawingKey, hash, keyText, recordInputOf, structuresOf } from "../workflow/entries";
import { signatureOf, signedAs } from "./drawnLink";
import { noting } from "./readNotes";

type Saved = Record<string, unknown>;
const isObject = (v: unknown): v is Saved => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";

/** Whether the rings of a graph, as a file holds it, tie two of its atoms: `ends` a bond's two, by what `key` calls an atom. */
function tied(atoms: readonly unknown[], bonds: readonly unknown[], key: (a: unknown, i: number) => unknown, ends: readonly [string, string]): boolean {
  const at = new Map(atoms.map((a, i) => [key(a, i), i]));
  const between = bonds.flatMap((b) => {
    const [p, q] = isObject(b) ? ends.map((e) => at.get(b[e])) : [];
    return p === undefined || q === undefined || p === q ? [] : [{ a: p, b: q }];
  });
  return tiesWithin({ atoms: atoms.map((a) => ({ el: isObject(a) && isText(a.el) ? a.el : "C" })), bonds: between } as unknown as IdentityInput).length > 0;
}

/**
 * Whether `m`, a drawing as a file holds it, may have a structure whose rings tie two of its atoms: asked of its graph alone, before
 * anything is read. A label stands for its atoms: one on two bonds or more, or bound by more than one of its atoms, or whose atoms are
 * not said, may close a ring, and any other ties two only where its own atoms do.
 */
function mayTie(m: { atoms?: unknown; bonds?: unknown }): boolean {
  const { atoms, bonds } = m;
  if (!Array.isArray(atoms) || !Array.isArray(bonds)) return false;
  const labels = new Map(atoms.flatMap((a) => (isObject(a) && isObject(a.abbrev) ? [[a.id, a.abbrev] as const] : [])));
  if (labels.size) {
    const on = bonds.flatMap((b: unknown) => (isObject(b) ? [b.a, b.b].filter((id) => labels.has(id)) : []));
    if (new Set(on).size < on.length) return true;
    for (const held of labels.values()) {
      if (!Array.isArray(held.atoms) || !Array.isArray(held.bonds) || (Array.isArray(held.attach) && held.attach.length > 1)) return true;
      if (tied(held.atoms, held.bonds, (_, i) => i, ["a1", "a2"])) return true;
    }
  }
  return tied(atoms, bonds, (a) => (isObject(a) ? a.id : undefined), ["a", "b"]);
}

/** Each structure of `page` with such a tie, or a label that may hold one, as a drawing of its own: the page gone through once, however many it holds. */
function tiedIn(page: Model): { part: () => Model; ids: number[] }[] {
  const all = structuresOf(page);
  const at = new Map(all.flatMap((ids, k) => ids.map((id) => [id, k] as const)));
  const atoms: Model["atoms"][] = all.map(() => []);
  const bonds: Model["bonds"][] = all.map(() => []);
  for (const a of page.atoms) atoms[at.get(a.id)!]?.push(a);
  for (const b of page.bonds) bonds[at.get(b.a)!]?.push(b);
  return all.flatMap((ids, k) => (mayTie({ atoms: atoms[k], bonds: bonds[k] }) ? [{ part: () => heldTogether(page, new Set(ids), { atoms: atoms[k], bonds: bonds[k] }), ids }] : []));
}

/** The identities of a structure with such a tie open: those versions to 0.1.39 gave it, and this Meno's. */
type Named = { before: readonly Identity[]; now: Identity };
/** Such a structure: what this Meno calls it in place of each thing those versions did - a record's key, a run's compound, a name's text - asked only where one is kept. */
type Cage = { part: Model; ids: readonly number[]; of: (was: string) => string | undefined; compound: () => readonly (readonly [string, string])[]; text: (was: string) => string | undefined };

/** The identities of `input`, none where no tie of it is open. `asked`: those found already, by the structure as drawn - a run's results are often those on the page. */
function namedOf(input: IdentityInput, asked: Map<string, Named | null>): Named | null {
  const drawn = JSON.stringify(input);
  const had = asked.get(drawn);
  if (had !== undefined) return had;
  const was = identityUntied(input);
  const now = was && identity(input);
  // (a hand that sets nothing was left out of the drawing a record's key was kept by then: the key was the plain cage's or its own, whichever was asked first)
  const plain = now && without(input, handsSaidForAnother(input));
  const wasPlain = plain && identity(plain).text === now.text ? identityUntied(plain) : undefined;
  const named = was && now ? { before: [was, ...(wasPlain ? [wasPlain] : [])], now } : null;
  asked.set(drawn, named);
  return named;
}

/** The structure `drawn`, whole, its keys of then and now; none where no tie of it is open, or a damaged file's cannot be drawn out. */
function cageOf(drawn: () => Model, ids: readonly number[], asked: Map<string, Named | null>): Cage | null {
  try {
    const part = drawn();
    const { input, unread, units } = recordInputOf(part);
    const named = namedOf(input, asked);
    if (!named) return null;
    const { before, now } = named;
    const key = (found: Identity) => hash(keyText(found, unread, () => drawingKey(part, ids)) + units).toString(36);
    const compound = (found: Identity) => compoundHash(part, ids, key(found));
    const said = unread.length ? "? " : "";
    return {
      part,
      ids,
      of: (was) => (before.some((found) => key(found) === was) ? key(now) : undefined),
      compound: () => before.flatMap((found) => [[compound(found), compound(now)]].filter((x): x is [string, string] => !!x[0] && !!x[1])),
      text: (was) => (said + before[0].text === was ? said + now.text : undefined),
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
  const record = (m: Saved, cage: Cage | null | undefined): Saved => (cage && isObject(m.record) && isText(m.record.of) ? { ...m, record: settled(m.record, "of", cage.of(m.record.of)) } : m);

  const page = modelOf(data);
  const asked = new Map<string, Named | null>();
  const cages = page ? tiedIn(page).flatMap(({ part, ids }) => cageOf(part, ids, asked) ?? []) : [];
  const cageAt = new Map(cages.flatMap((c) => c.ids.map((id) => [id as unknown, c] as const)));
  const off = drawnWith(data, {
    member: (m) => (isObject(m) && Array.isArray(m.structure) ? record(m, cageAt.get(m.structure[0])) : m),
    model: (m) => {
      const model = isObject(m) && isObject(m.record) && isText(m.record.of) ? modelOf(m) : null;
      return model ? record(m as Saved, cageOf(() => model, model.atoms.map((a) => a.id), asked)) : m;
    },
  });
  if (!cages.length) return any ? off : data;

  const signed = (o: Saved, key: string, from: readonly unknown[]): Saved => {
    const was = o[key];
    const ids = from.filter((id): id is number => typeof id === "number");
    if (!isText(was) || !ids.some((id) => cageAt.has(id))) return o;
    try {
      // (of one structure alone, asked of it alone: the page may hold thousands)
      const one = cageAt.get(ids[0]);
      return settled(o, key, signatureNow(was, one && ids.every((id) => cageAt.get(id) === one) ? one.part : page!, ids));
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
  let compounds: Map<string, string> | undefined;
  // (worked out for the first step that ran on a compound, and for none where none did)
  const compoundNow = (of: string) => (compounds ??= new Map(cages.flatMap((c) => [...c.compound()]))).get(of);
  const step = (s: unknown): unknown => {
    if (!isObject(s)) return s;
    const names = isObject(s.names) && Array.isArray(s.names.atoms) ? { names: signed(s.names, "as", s.names.atoms) } : {};
    const on = isObject(s.ran) && isObject(s.ran.on) && Array.isArray(s.ran.on.structures) ? s.ran.on : null;
    const structures = (on?.structures as unknown[] | undefined)?.map((said) => {
      const at = isText(said) ? said.indexOf(":") : -1;
      const now = at < 0 ? undefined : compoundNow((said as string).slice(at + 1));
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
    return name && isText(name.of) ? { ...(c as Saved), name: settled(name, "of", cage.text(name.of)) } : c;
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
