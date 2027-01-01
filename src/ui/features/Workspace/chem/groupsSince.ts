/**
 * What a file of an earlier form leaves unsaid of the groups its labels hold (lib/fileForms/groupsBoundAsDrawn `GroupSince`), settled as it is
 * opened or pasted: a group the file shows to have been turned over is laid so; and where it does not tell, and the structure would be
 * another one the other way, the label is marked for the chemist to check (utils/labelMarks). So is a label with no group under it that is
 * read otherwise now than the Meno that saved it read it (./labelsSince). None of it is saved but the mark.
 * Pure: no store.
 */
import { groupReads, type GroupSince } from "../../../../lib/fileForms";
import { constitutionKey, identity } from "../../../../lib/chem/identity";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import type { AbbreviationStructure } from "../../../../lib/chem/molecule";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import type { Atom, Model } from "../store/types";
import { labelSaid, labelsAs, type LabelDoubt } from "../utils/labelMarks";
import { readMarks } from "../utils/readMarks";
import { alikeIn } from "./alikeGroups";
import { heldDrawnOut, heldTurnedAcross } from "./heldGroup";
import { identityInputOf, labelsDrawnOut } from "./identityOf";
import { labelsReadOtherwise } from "./labelsSince";
import { stereoOf } from "./stereoOf";

type Saved = AbbreviationStructure & { since?: GroupSince };
/** An atom as an earlier form's file has it: one that may be a label with no group under it says so (lib/fileForms/groupsBoundAsDrawn). */
type Since = Atom & { labelSince?: true };

/**
 * `model`, read from a file, with what such a file leaves unsaid of its groups settled, each structure on its own. `model` itself where
 * nothing is. A group that does not read - a damaged file's - stays as it is, and its label is compared as one atom: the others are settled.
 * A structure that cannot be settled stays as it was read, and `unsettled` is told of it: nothing here keeps a file from opening.
 */
export function groupsSettled<M extends Pick<Model, "atoms" | "bonds">>(model: M, unsettled?: () => void): M {
  const since = new Map(model.atoms.flatMap((a): [number, GroupSince][] => {
    const s = (a.abbrev as Saved | undefined)?.since;
    return s && groupReads(a.abbrev) ? [[a.id, s]] : [];
  }));
  const typed = new Set(model.atoms.flatMap((a) => ((a as Since).labelSince ? [a.id] : [])));
  if (!since.size && !typed.size) return model;
  const unread = new Map(model.atoms.flatMap((a) => (a.abbrev && !groupReads(a.abbrev) ? [[a.id, a.abbrev] as const] : [])));
  const bare = model.atoms.map((saved): Atom => {
    const { labelSince: _asked, ...rest } = saved as Since;
    const a = typed.has(saved.id) ? rest : saved;
    if (unread.has(a.id)) return { ...a, abbrev: undefined };
    if (!since.has(a.id)) return a;
    const { since: _said, ...abbrev } = a.abbrev as Saved;
    return { ...a, abbrev };
  });
  const whole = (atoms: Atom[]) => (unread.size ? atoms.map((a) => (unread.has(a.id) ? { ...a, abbrev: unread.get(a.id) } : a)) : atoms);
  const now = new Map<number, Atom>();
  const doubts = new Map<number, ReadonlySet<LabelDoubt>>();
  for (const part of since.size ? partsOf({ atoms: bare, bonds: model.bonds }) : []) {
    if (!part.atoms.some((a) => since.has(a.id))) continue;
    try {
      const settled = settledOf(part, since);
      for (const a of settled.part.atoms) now.set(a.id, a);
      for (const [id, d] of settled.doubts) doubts.set(id, d);
    } catch {
      unsettled?.();
    }
  }
  const lies = { atoms: bare.map((a) => now.get(a.id) ?? a), bonds: model.bonds };
  const readOtherwise = labelsReadOtherwise(lies);
  for (const a of lies.atoms) {
    if (!typed.has(a.id)) continue;
    try {
      if (readOtherwise(a)) doubts.set(a.id, new Set(["read"]));
    } catch {
      unsettled?.();
    }
  }
  if (!doubts.size) return { ...model, atoms: whole(lies.atoms) };
  // (what else was said of such a label, and still stands, after it on the same ring)
  const said = readMarks(lies).atoms;
  const as = labelsAs(lies);
  const marked = lies.atoms.map((a) => {
    if (!doubts.has(a.id)) return a;
    const mark = { said: labelSaid(doubts.get(a.id)!), as: as(a) };
    return { ...a, unsure: said.has(a.id) ? { ...mark, said: [...mark.said, ...a.unsure!.said] } : mark };
  });
  return { ...model, atoms: whole(marked) };
}

/** Each structure of a drawing, with its bonds: the drawing gone through once, however many it holds. */
function partsOf({ atoms, bonds }: Model): Model[] {
  const parts = structuresOf(atoms, bonds).map((places): Model => ({ atoms: places.map((i) => atoms[i]), bonds: [] }));
  const of = new Map(parts.flatMap((p) => p.atoms.map((a) => [a.id, p] as const)));
  for (const b of bonds) if (of.has(b.b)) of.get(b.a)?.bonds.push(b);
  return parts;
}

/** `part`, one structure, its groups lying as the file tells, and what of each label among `since` it leaves in doubt. */
function settledOf(filed: Model, since: ReadonlyMap<number, GroupSince>): { part: Model; doubts: Map<number, Set<LabelDoubt>> } {
  const labels = filed.atoms.flatMap((a): [number, GroupSince][] => (since.has(a.id) ? [[a.id, since.get(a.id)!]] : []));
  const saying = (...over: GroupSince["over"][]) => new Set(labels.flatMap(([id, s]) => (over.includes(s.over) ? [id] : [])));
  const part = heldTurnedAcross(filed, saying("turned", "with"));
  const doubts = new Map<number, Set<LabelDoubt>>();
  const doubt = (id: number, d: LabelDoubt) => doubts.set(id, (doubts.get(id) ?? new Set()).add(d));
  let read: Said | null = null;
  const now = () => (read ??= saidBy(part));
  const asFiled = new Map(filed.atoms.map((a) => [a.id, a.abbrev]));
  for (const [id, s] of labels) {
    if (s.unsaid) doubt(id, "ways");
    if (s.laid) for (const d of statedAtWays(asFiled.get(id)!)) doubt(id, d);
    if (s.ways) for (const d of readOtherwise(part, now(), id, asFiled.get(id)!, s.ways)) doubt(id, d);
  }
  const asked = saying("unknown", "with");
  if (asked.size && !turnsUnseen(part, asked)) for (const [id, d] of turnedOtherwise(part, now(), asked)) doubt(id, d);
  return { part, doubts };
}

/**
 * What the drawing of a group states at the atoms it is left by - R or S by a wedge, E or Z by a double bond with more at both ends, in no
 * ring of the group's - which its bonds out, laid out anew since, may no more say.
 */
function statedAtWays({ bonds, attach }: AbbreviationStructure): LabelDoubt[] {
  const at = bonds.filter((b) => attach.includes(b.a1) || attach.includes(b.a2));
  const sided = (b: (typeof bonds)[number]) => {
    const others = bonds.filter((o) => o !== b);
    const more = (k: number) => attach.includes(k) || others.some((o) => o.a1 === k || o.a2 === k);
    const reached = new Set([b.a1]);
    for (const k of reached) for (const o of others) if (o.a1 === k || o.a2 === k) reached.add(o.a1 === k ? o.a2 : o.a1);
    return b.order === 2 && more(b.a1) && more(b.a2) && !reached.has(b.a2);
  };
  return [...(at.some(sided) ? (["ez"] as const) : []), ...(at.some((b) => b.stereo && b.stereo !== "none") ? (["rs"] as const) : [])];
}

/**
 * Whether the labels `asked` of the structure `part` are the same compound turned over or not, by a look alone: each on one plain single
 * bond, about which its group turns, in a structure with no wedge, no heavy or hashed line and no depth - most of a page's labels.
 */
function turnsUnseen(part: Model, asked: ReadonlySet<number>): boolean {
  const plain = (b: { stereo?: string; display?: string }) => (!b.stereo || b.stereo === "none") && !b.display;
  const flat = (a: { z?: number; stereoCentre?: boolean }) => !a.z && !a.stereoCentre;
  if (!part.bonds.every(plain) || !part.atoms.every((a) => flat(a) && (!a.abbrev || (a.abbrev.bonds.every(plain) && a.abbrev.atoms.every(flat))))) return false;
  const out = part.bonds.flatMap((b) => [b.a, b.b].filter((id) => asked.has(id)).map((id) => [id, b.order] as const));
  return out.length === asked.size && out.every(([, order]) => order === 1);
}

/** What of `part`, which is `now`, is otherwise with the group under the label `id`, `filed` in the file, read in any of `ways`: which atoms its bonds are at, or, those the same, a configuration. */
function readOtherwise(part: Model, now: Said, id: number, filed: AbbreviationStructure, ways: NonNullable<GroupSince["ways"]>): Set<LabelDoubt> {
  const doubts = new Set<LabelDoubt>();
  for (const { over, ...way } of ways) {
    const read = { ...part, atoms: part.atoms.map((a) => (a.id === id ? { ...a, abbrev: { ...filed, ...way } } : a)) };
    const other = saidBy(over ? heldTurnedAcross(read, new Set([id])) : read);
    if (other.whole === now.whole) continue;
    for (const d of other.bonds !== now.bonds ? (["ways"] as const) : configurationsAt(part, id, now, other)) doubts.add(d);
  }
  return doubts;
}

/** Which configurations of `part`, which is `now`, the label `id` is asked of, `other` being it otherwise: E or Z, R or S - or, where neither says so alone, each hanging on another across a ring, E or Z with a double bond out of the label, else R or S. */
function configurationsAt(part: Model, id: number, now: Said, other: Said): LabelDoubt[] {
  const said: LabelDoubt[] = [...(other.sides !== now.sides ? (["ez"] as const) : []), ...(other.centres !== now.centres ? (["rs"] as const) : [])];
  return said.length ? said : [part.bonds.some((b) => b.order === 2 && (b.a === id || b.b === id)) ? "ez" : "rs"];
}

/** What a structure is: with every configuration, and whether it states them all, with the E and Z alone, with the centres' alone, and with none. */
type Said = { readonly whole: string; readonly sides: string; readonly centres: string; readonly bonds: string };

/** What `part` is, its groups drawn out, each worked out where it is first asked. */
function saidBy(part: Model): Said {
  const { input } = identityInputOf(labelsDrawnOut(part));
  const text = (of: typeof input) => (({ text: t, complete }) => `${t} ${complete}`)(identity(of));
  let [whole, sides, centres, bonds]: (string | null)[] = [null, null, null, null];
  return {
    get whole() {
      return (whole ??= text(input));
    },
    get sides() {
      return (sides ??= text({ ...input, axes: undefined, atoms: input.atoms.map(({ tetra: _tetra, ...a }) => a) }));
    },
    get centres() {
      return (centres ??= text({ ...input, axes: undefined, cumulated: undefined, bonds: input.bonds.map(({ stereo: _sides, ...b }) => b) }));
    },
    get bonds() {
      return (bonds ??= constitutionKey(input));
    },
  };
}

/**
 * The labels among `asked` at which `part`, a structure, which is `now`, is another compound with all of them turned over, each with what it
 * is of: one alone, by what the structure says; of several, those at the atoms that say another configuration than they did, and, where one
 * hangs on another across a ring and no atom alone does, each that is another compound turned over on its own.
 */
function turnedOtherwise(part: Model, now: Said, asked: ReadonlySet<number>): [number, LabelDoubt][] {
  const over = heldTurnedAcross(part, asked);
  const all = saidBy(over);
  if (all.whole === now.whole) return [];
  const each = (id: number, other: Said) => configurationsAt(part, id, now, other).map((d): [number, LabelDoubt] => [id, d]);
  if (asked.size === 1) return each([...asked][0], all);
  const found = differingAt(part, over, asked);
  const told = new Set(found.map(([id]) => id));
  for (const id of asked) {
    if (told.has(id)) continue;
    const alone = saidBy(heldTurnedAcross(part, new Set([id])));
    if (alone.whole !== now.whole) found.push(...each(id, alone));
  }
  // (none alone: all of them)
  return found.length ? found : [...asked].flatMap((id) => each(id, all));
}

/** The labels among `asked` whose atoms, or those they are bonded to, say another configuration in `over` than in `part`, by what each is of. */
function differingAt(part: Model, over: Model, asked: ReadonlySet<number>): [number, LabelDoubt][] {
  const own = new Set(part.atoms.map((a) => a.id));
  const [was, now] = [part, over].map((m) => heldDrawnOut(m, own));
  const alike = alikeIn(was.model);
  const others = compared(stereoOf(was.model), stereoOf(now.model), new Map(), { was: alike, now: alike }, "configuration changed");
  const label = new Map([...was.groups].flatMap(([id, g]) => g.atoms.map((k): [number, number] => [k, id])));
  return others.flatMap((d): [number, LabelDoubt][] => {
    const at: readonly number[] = d.kind === "centre" ? [d.at] : d.at;
    // (a double bond with an end in a group to be checked: that group's label alone - one beside the other end turns about its own bond,
    //  and puts nothing on another side)
    const within = [...new Set(at.flatMap((x) => (asked.has(label.get(x) ?? -1) ? [label.get(x)!] : [])))];
    if (d.kind === "double" && within.length) return within.map((id) => [id, "ez"]);
    // (in a group, that group's label; at an atom beside labels, theirs)
    const its = at.flatMap((x) => (label.has(x) ? [label.get(x)!] : was.model.bonds.flatMap((b) => (b.a === x ? [b.b] : b.b === x ? [b.a] : [])).flatMap((y) => (label.has(y) ? [label.get(y)!] : []))));
    return [...new Set(its)].filter((id) => asked.has(id)).map((id) => [id, d.kind === "double" ? "ez" : "rs"]);
  });
}
