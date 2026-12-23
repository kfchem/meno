/**
 * A reference: the one way a thing on a page is named (docs/REFERENCES.md) - an atom, the H's written in its
 * label, a bond, the gap where a bond forms, a ring and each of its two faces, a group of atoms, a structure,
 * any other thing on the page by its kind and id, and a region of a PDF's page. Plain data, by the ids the page
 * hands out, one counter for its atoms and bonds; a text form for each, written and read here, one text for one
 * thing; and how a reference is kept, moved or let go when the drawing it names is edited, an atom is dropped
 * onto another, or what it names is copied.
 *
 * Pure: no DOM, no Tauri, no network. What a structure is - its parts joined or not - is the page's to say: it
 * is given here (`RefPage.structures`), never worked out.
 */
import type { WrittenH } from "./labelHydrogen";
import { smallestRings, type Edge } from "./perception/rings";

/**
 * A region of a PDF's page: the file, by its SHA-256 (64 hexadecimal digits, small letters); the page, counted
 * from 0 as Meno holds a PDF's pages (its text counts from 1, as a reader does); and a box on it, in points from
 * the page's top left - left, top, right, bottom - as a picture cut out of a PDF keeps one. A value, not an id: it
 * stays true in any workspace.
 */
export type PdfRegion = { pdf: string; page: number; box: readonly [number, number, number, number] };

/**
 * What a reference names, by kind:
 * - `atom`: an atom - a drawn H is an atom; `h`: the H's written in its label (OH, NH2, CH3), not the atom;
 * - `bond`: a bond;
 * - `gap`: the gap between two atoms where a bond forms - its two atoms in either order, the same gap;
 * - `ring`: a ring, its atoms' ids ascending (the key a ring's colour fill goes by);
 * - `face`: one face of a ring, its atoms' ids in order round it from the lowest: the face from which that
 *   order runs anticlockwise. The other face runs the other way. A drawing turned over shows the other face
 *   with no change to the data;
 * - `group`: a group of atoms, their ids ascending;
 * - `structure`: a structure - all its joined parts - by one of its atoms;
 * - `thing`: any other thing on the page by its kind and id, as a conversation's tools name it (`molecule`,
 *   `step`, `pdf`, ...);
 * - a region of a PDF's page (`PdfRegion`).
 */
export type Ref =
  | { atom: number; h?: true }
  | { bond: number }
  | { gap: readonly [number, number] }
  | { ring: readonly number[] }
  | { face: readonly number[] }
  | { group: readonly number[] }
  | { structure: number }
  | { thing: string; id: number }
  | PdfRegion;

/** A reference's text, read: the reference, or why the text names none - in plain words, with the form it takes. */
export type RefRead = { ref: Ref } | { problem: string };

/** A reference's text: `atom:12`, `atom:12/h`, `bond:31`, `gap:12-40`, `ring:3-4-5-6-7-8`, `face:3-8-7-6-5-4`, `group:12-13-14`, `structure:12`, `molecule:3`, `pdf:<SHA-256>/4/72,310,240,420`. */
export function refText(r: Ref): string {
  if ("atom" in r) return `atom:${r.atom}${r.h ? "/h" : ""}`;
  if ("bond" in r) return `bond:${r.bond}`;
  if ("gap" in r) return `gap:${r.gap[0]}-${r.gap[1]}`;
  if ("ring" in r) return `ring:${r.ring.join("-")}`;
  if ("face" in r) return `face:${r.face.join("-")}`;
  if ("group" in r) return `group:${r.group.join("-")}`;
  if ("structure" in r) return `structure:${r.structure}`;
  if ("thing" in r) return `${r.thing}:${r.id}`;
  return `pdf:${r.pdf}/${r.page + 1}/${r.box.join(",")}`;
}

/** Whether two references name the same thing: the same text, but for a gap, whose two atoms may come in either order. */
export function sameRef(a: Ref, b: Ref): boolean {
  const plain = (r: Ref): Ref => ("gap" in r && r.gap[0] > r.gap[1] ? { gap: [r.gap[1], r.gap[0]] } : r);
  return refText(plain(a)) === refText(plain(b));
}

/** A piece of text as a reason quotes it: cut short where it runs on. */
const quoted = (s: string) => `"${s.length > 40 ? `${s.slice(0, 40)}...` : s}"`;

/** An id as written: a whole number from 1, with no sign and no leading zero. */
function idOf(s: string): number | null {
  if (!/^[1-9]\d*$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

/** Ids joined by "-", each read; or the first that is none. */
function idsOf(s: string): { ids: number[] } | { problem: string } {
  const ids: number[] = [];
  for (const piece of s.split("-")) {
    const id = idOf(piece);
    if (id == null) return { problem: `${quoted(piece)} is not an id: an id is a whole number from 1, as 12` };
    ids.push(id);
  }
  return { ids };
}

/** A number as Meno writes one: the shortest text that reads back as it, with no sign before a positive number, as 72 or 310.5. */
function numberOf(s: string): number | null {
  const n = Number(s);
  return s !== "" && Number.isFinite(n) && String(n) === s ? n : null;
}

/** Ids `ids` in order round a ring, from the lowest, the same way round: one face's data. */
function fromLowest(ids: readonly number[]): number[] {
  const k = ids.indexOf(Math.min(...ids));
  return [...ids.slice(k), ...ids.slice(0, k)];
}

const ascending = (ids: readonly number[]) => [...ids].sort((p, q) => p - q);

/**
 * The reference a text names, or why it names none. One text for one thing: ids are whole numbers from 1;
 * a ring's and a group's atoms ascending; a face's from its lowest id; a number as Meno writes it - other
 * texts are refused with the form to write, never read as a guess. A gap's two atoms may come in either order.
 */
export function readRef(text: string): RefRead {
  const no = (problem: string): RefRead => ({ problem });
  if (text === "") return no("there is nothing to read: a reference is written kind:name, as atom:12");
  if (/\s/.test(text)) return no(`${quoted(text)} has a space in it: a reference is written with none, as atom:12`);
  const colon = text.indexOf(":");
  if (colon < 0) return no(`${quoted(text)} names no kind: a reference is written kind:name, as atom:12 or bond:31`);
  const kind = text.slice(0, colon);
  const rest = text.slice(colon + 1);
  const one = (make: (id: number) => Ref): RefRead => {
    const id = idOf(rest);
    return id == null ? no(`${quoted(rest)} is not an id: an id is a whole number from 1, as ${kind}:12`) : { ref: make(id) };
  };
  if (kind === "atom") {
    const slash = rest.indexOf("/");
    if (slash < 0) return one((atom) => ({ atom }));
    if (rest.slice(slash + 1) !== "h") return no(`only the H's written in an atom's label are named after its id, as atom:12/h`);
    const atom = idOf(rest.slice(0, slash));
    return atom == null ? no(`${quoted(rest.slice(0, slash))} is not an id: an id is a whole number from 1, as atom:12/h`) : { ref: { atom, h: true } };
  }
  if (kind === "bond") return one((bond) => ({ bond }));
  if (kind === "structure") return one((structure) => ({ structure }));
  if (kind === "gap" || kind === "ring" || kind === "face" || kind === "group") {
    const read = idsOf(rest);
    if ("problem" in read) return no(read.problem);
    const { ids } = read;
    if (kind === "gap") {
      if (ids.length !== 2) return no(`a gap is named by its two atoms, as gap:12-40`);
      return ids[0] === ids[1] ? no(`a gap lies between two different atoms`) : { ref: { gap: [ids[0], ids[1]] } };
    }
    if (kind !== "group" && ids.length < 3) return no(`a ${kind} has three atoms or more`);
    if (new Set(ids).size !== ids.length) return no(`an atom is named twice in the ${kind}`);
    if (kind === "face") {
      const from = fromLowest(ids);
      return ids[0] === from[0] ? { ref: { face: ids } } : no(`a face is written from its lowest id: face:${from.join("-")}`);
    }
    const sorted = ascending(ids);
    if (sorted.some((id, i) => id !== ids[i])) return no(`a ${kind}'s atoms are written in ascending order: ${kind}:${sorted.join("-")}`);
    return { ref: kind === "ring" ? { ring: ids } : { group: ids } };
  }
  if (kind === "pdf" && rest.includes("/")) return pdfRegionRead(rest);
  // (any other word in small letters is a thing's kind: whether the page has such a thing is the page's to say)
  if (!/^[a-z]+$/.test(kind)) {
    return no(kind === "" ? `a reference begins with its kind, as atom:12` : `${quoted(kind)} is not a kind: a kind is a word in small letters, as atom or molecule`);
  }
  return one((id) => ({ thing: kind, id }));
}

/** A region of a PDF's page as written after `pdf:`: its SHA-256, its page from 1, its box. */
function pdfRegionRead(rest: string): RefRead {
  const no = (problem: string): RefRead => ({ problem });
  const parts = rest.split("/");
  const form = "a region of a PDF's page is written pdf:<SHA-256>/<page>/<left>,<top>,<right>,<bottom>";
  if (parts.length !== 3) return no(form);
  const [pdf, pageText, boxText] = parts;
  if (!/^[0-9a-f]{64}$/.test(pdf)) return no(`a PDF is named by its SHA-256: 64 digits and small letters a to f`);
  const page = idOf(pageText);
  if (page == null) return no(`${quoted(pageText)} is not a page: a PDF's pages are counted from 1`);
  const sides = boxText.split(",");
  if (sides.length !== 4) return no(`a box is written by its left, top, right and bottom, as 72,310,240,420`);
  const box = sides.map(numberOf);
  const bad = box.findIndex((n) => n == null);
  if (bad >= 0) return no(`${quoted(sides[bad])} is not a number as Meno writes one, as 72 or 310.5`);
  const [left, top, right, bottom] = box as number[];
  if (left > right || top > bottom) return no(`a box's left is not past its right, nor its top below its bottom: points are counted from the page's top left`);
  return { ref: { pdf, page: page - 1, box: [left, top, right, bottom] } };
}

/** The keys that say a reference's kind, as its data holds them: one of them, and only one, in each. */
const KIND_KEYS = ["atom", "bond", "gap", "ring", "face", "group", "structure", "thing", "pdf"] as const;

/**
 * A reference as a file holds it - its data, as JSON reads it - or null where it is none: one kind's key, and only one, and what
 * it holds as `readRef` reads its text (ids whole numbers from 1, a ring's atoms ascending, a face's from the lowest, a box's left not
 * past its right). What else an object holds is not read. The data a file holds is the data `Ref` is: nothing is turned to text in it.
 */
export function refOfData(v: unknown): Ref | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const kinds = KIND_KEYS.filter((k) => k in o);
  if (kinds.length !== 1) return null;
  const isId = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x);
  const isIds = (x: unknown): x is number[] => Array.isArray(x) && x.every(isId);
  let given: Ref | null = null;
  const kind = kinds[0];
  if (kind === "atom" && isId(o.atom) && (o.h === undefined || o.h === true)) given = { atom: o.atom, ...(o.h ? { h: true as const } : {}) };
  else if (kind === "bond" && isId(o.bond)) given = { bond: o.bond };
  else if (kind === "structure" && isId(o.structure)) given = { structure: o.structure };
  else if (kind === "gap" && isIds(o.gap) && o.gap.length === 2) given = { gap: [o.gap[0], o.gap[1]] };
  else if (kind === "ring" && isIds(o.ring)) given = { ring: [...o.ring] };
  else if (kind === "face" && isIds(o.face)) given = { face: [...o.face] };
  else if (kind === "group" && isIds(o.group)) given = { group: [...o.group] };
  else if (kind === "thing" && typeof o.thing === "string" && isId(o.id)) given = { thing: o.thing, id: o.id };
  else if (kind === "pdf" && typeof o.pdf === "string" && isId(o.page) && Array.isArray(o.box) && o.box.length === 4 && o.box.every((n) => typeof n === "number" && Number.isFinite(n))) {
    given = { pdf: o.pdf, page: o.page, box: [o.box[0], o.box[1], o.box[2], o.box[3]] };
  }
  if (!given) return null;
  // (what it holds, as its text reads: of the same kind - a thing's kind no other kind's word - and the same text)
  const read = readRef(refText(given));
  if (!("ref" in read) || refText(read.ref) !== refText(given)) return null;
  return KIND_KEYS.find((k) => k in read.ref) === kind ? given : null;
}

// --- on a page ---------------------------------------------------------------------------------------------

/**
 * A page as its references are read on it: its atoms by id and element, its bonds by id and ends - a bond to
 * several atoms at once (`endpoints`, a bond to a ring's pi system) closes no ring - and its structures, each
 * the ids of one structure's atoms as the page reads them, its joined parts one (Workspace utils/joinedParts).
 */
export type RefPage = {
  readonly atoms: readonly { readonly id: number; readonly el: string }[];
  readonly bonds: readonly { readonly id: number; readonly a: number; readonly b: number; readonly endpoints?: readonly number[] }[];
  readonly structures: readonly (readonly number[])[];
  /** The H an atom's label writes (OH, NH2, CO2H), or null: what `atom:12/h` names. Where a page does not say, a reference to it goes with its atom alone. */
  readonly writtenH?: (atom: number) => WrittenH | null;
};

type Read = { atoms: Map<number, string>; bonds: Map<number, RefPage["bonds"][number]>; structureOf: Map<number, readonly number[]> };
const reads = new WeakMap<RefPage, Read>();

/** A page's atoms, bonds and structures by id, worked out once per page object. */
function readOf(page: RefPage): Read {
  let r = reads.get(page);
  if (!r) {
    const structureOf = new Map<number, readonly number[]>();
    for (const s of page.structures) for (const id of s) structureOf.set(id, s);
    r = { atoms: new Map(page.atoms.map((a) => [a.id, a.el])), bonds: new Map(page.bonds.map((b) => [b.id, b])), structureOf };
    reads.set(page, r);
  }
  return r;
}

/**
 * Whether `ids` are a ring of the page: each of them there, and among the bonds between them a ring through
 * them all - one of the smallest rings of those atoms alone (perception/rings), so that a bond put across it,
 * or its closing bond broken, ends it, while each face of a cage stays a ring. The page's ring fills ask the
 * same (Workspace utils/rings `ringThere`).
 */
export function ringStands(ids: readonly number[], page: Pick<RefPage, "atoms" | "bonds">): boolean {
  const want = new Set(ids);
  const atoms = page.atoms.filter((a) => want.has(a.id));
  if (want.size !== ids.length || atoms.length !== want.size) return false;
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const edges = page.bonds.flatMap((b): Edge[] => {
    const i = index.get(b.a);
    const j = index.get(b.b);
    return i != null && j != null && i !== j && !b.endpoints?.length ? [[i, j]] : [];
  });
  return smallestRings(atoms.length, edges).some((r) => r.length === atoms.length);
}

/** Whether a face's atoms are a ring of the page in the face's own order round it. */
function faceStands(ids: readonly number[], page: RefPage): boolean {
  if (!ringStands(ids, page)) return false;
  const bonded = new Set(page.bonds.filter((b) => !b.endpoints?.length).flatMap((b) => [`${b.a}-${b.b}`, `${b.b}-${b.a}`]));
  return ids.every((id, i) => bonded.has(`${id}-${ids[(i + 1) % ids.length]}`));
}

/**
 * The atoms of the drawing a reference stands on, as the page is now: an atom's (its written H's, its own);
 * a bond's two ends; a gap's two atoms; a ring's, a face's or a group's; every atom of a structure. Null where
 * it names nothing on the page - an atom, a bond or one of a group's atoms not there, two atoms no longer a
 * ring, a face's order not the ring's. None for a thing or a region of a PDF: the page's own lists hold those.
 */
export function refAtoms(r: Ref, page: RefPage): number[] | null {
  const { atoms, bonds, structureOf } = readOf(page);
  if ("atom" in r) return atoms.has(r.atom) ? [r.atom] : null;
  if ("bond" in r) {
    const b = bonds.get(r.bond);
    return b ? [b.a, b.b] : null;
  }
  if ("gap" in r) return r.gap[0] !== r.gap[1] && atoms.has(r.gap[0]) && atoms.has(r.gap[1]) ? [...r.gap] : null;
  if ("ring" in r) return ringStands(r.ring, page) ? [...r.ring] : null;
  if ("face" in r) return faceStands(r.face, page) ? [...r.face] : null;
  if ("group" in r) return r.group.length && r.group.every((id) => atoms.has(id)) ? [...r.group] : null;
  if ("structure" in r) return atoms.has(r.structure) ? [...(structureOf.get(r.structure) ?? [r.structure])] : null;
  return [];
}

/**
 * Each reference, true of the page `before` an edit, as it stands on the page `after` it - the same object
 * where nothing about it changed - or null where what it named is gone. `merged`: atoms dropped onto others,
 * each by the id of the atom it became.
 * - Moved, turned, turned over, laid out again: the same ids, the same references. A face turned over is the
 *   same face, now away from the viewer (`facesViewer`).
 * - An atom or bond deleted: a reference to it goes; a gap goes with either atom; a group loses the atom, and
 *   goes when it has none left; a ring or face goes when its atoms are no longer a ring.
 * - The H's written in a label that writes them no more - OH made O at a C=O, or retyped Cl or OCH3: a reference
 *   to them goes; where the same edit drew them out - the H as an atom of its own, or CO2H as its atoms, the H
 *   now written on the new O - it names them there (`RefPage.writtenH`).
 * - A structure's naming atom deleted: the name moves to the lowest id of its atoms left - where the delete cut
 *   it in pieces, of the piece with the most atoms other than H, between pieces as heavy, the one with the
 *   lowest id. Every atom of it deleted: it goes. Two structures bonded into one: each name stays, both now the one.
 * - An atom dropped onto another: what named it names the atom it was dropped on; a gap between the two goes.
 * - Things and regions of a PDF are as they were: the page's own lists keep things.
 */
export function referencesSettled(refs: readonly Ref[], before: RefPage, after: RefPage, merged?: ReadonlyMap<number, number>): (Ref | null)[] {
  const { atoms } = readOf(after);
  const onto = (id: number) => merged?.get(id) ?? id;
  // (where an edit drew out of the label of `atom` the H's it wrote: an H atom new on it - or, written further in the label, on the
  // nearest new atom of the element they were on)
  const drawnOut = (atom: number, was: WrittenH): Ref | null => {
    const { atoms: were } = readOf(before);
    const newOn = (id: number) => after.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : [])).filter((x) => atoms.has(x) && !were.has(x)).sort((x, y) => x - y);
    const drawnH = (id: number): Ref | null => {
      const h = newOn(id).find((x) => atoms.get(x) === "H");
      return h === undefined ? null : { atom: h };
    };
    if (was.bonded) return drawnH(atom);
    const seen = new Set([atom]);
    for (let ring = newOn(atom); ring.length; ring = [...new Set(ring.flatMap(newOn))].filter((x) => !seen.has(x))) {
      for (const id of ring) {
        seen.add(id);
        if (atoms.get(id) !== was.on) continue;
        const h: Ref | null = after.writtenH?.(id)?.bonded ? { atom: id, h: true } : drawnH(id);
        if (h) return h;
      }
    }
    return null;
  };
  // (whether the H's a label writes are those it wrote: on its own atom, whatever that is now - or further in, on the same element)
  const stillWritten = (was: WrittenH, now: WrittenH | null) => now != null && was.bonded === now.bonded && (was.bonded || was.on === now.on);
  const same = (r: Ref, next: Ref | null): Ref | null => (next && refText(next) === refText(r) ? r : next);
  const settled = (r: Ref): Ref | null => {
    if ("atom" in r) {
      const atom = onto(r.atom);
      if (!atoms.has(atom)) return null;
      if (!r.h) return { atom };
      const was = after.writtenH && before.writtenH?.(r.atom);
      return was && !stillWritten(was, after.writtenH!(atom)) ? drawnOut(atom, was) : { atom, h: true };
    }
    if ("bond" in r) return refAtoms(r, after) ? r : null;
    if ("gap" in r) {
      const gap: [number, number] = [onto(r.gap[0]), onto(r.gap[1])];
      return refAtoms({ gap }, after) ? { gap } : null;
    }
    if ("ring" in r || "face" in r) {
      const ids = ("ring" in r ? r.ring : r.face).map(onto);
      if (new Set(ids).size !== ids.length) return null;
      const next: Ref = "ring" in r ? { ring: ascending(ids) } : { face: fromLowest(ids) };
      return refAtoms(next, after) ? next : null;
    }
    if ("group" in r) {
      const group = ascending([...new Set(r.group.map(onto))].filter((id) => atoms.has(id)));
      return group.length ? { group } : null;
    }
    if ("structure" in r) return structureSettled(r.structure, before, after, onto);
    return r;
  };
  return refs.map((r) => same(r, settled(r)));
}

/** A structure named by `id` before an edit, named as it stands after it: see `referencesSettled`. */
function structureSettled(id: number, before: RefPage, after: RefPage, onto: (id: number) => number): Ref | null {
  const now = readOf(after);
  if (now.atoms.has(onto(id))) return { structure: onto(id) };
  const was = readOf(before).structureOf.get(id) ?? [id];
  const left = [...new Set(was.map(onto))].filter((x) => now.atoms.has(x));
  if (!left.length) return null;
  // (what is left, by the piece of the page each atom now lies in)
  const pieces = new Map<readonly number[] | number, number[]>();
  for (const x of left) {
    const piece = now.structureOf.get(x) ?? x;
    pieces.set(piece, [...(pieces.get(piece) ?? []), x]);
  }
  const heavy = (ids: readonly number[]) => ids.filter((x) => now.atoms.get(x) !== "H").length;
  const best = [...pieces.values()].reduce((p, q) => {
    const d = heavy(q) - heavy(p);
    return d > 0 || (d === 0 && Math.min(...q) < Math.min(...p)) ? q : p;
  });
  return { structure: Math.min(...best) };
}

/**
 * A relation's ends, true of the page `before` an edit, as they stand `after` it: all of them, or none - where
 * any end is gone, or where two ends now name the same thing (an atom dropped onto the atom at the other end).
 */
export function endsSettled(ends: readonly Ref[], before: RefPage, after: RefPage, merged?: ReadonlyMap<number, number>): Ref[] | null {
  const settled = referencesSettled(ends, before, after, merged);
  if (settled.some((r) => r == null)) return null;
  const kept = settled as Ref[];
  return kept.some((r, i) => kept.some((s, j) => j > i && sameRef(r, s))) ? null : kept;
}

/**
 * References carried onto a copy of what they name: all of them, each on the copy's ids (`copied`: each id of
 * an atom or bond copied, to the copy's), or none, where any names what the copy does not hold. A structure is
 * carried by its naming atom: where that atom is not copied and others of it are, settle it against what is
 * copied first (`referencesSettled`). A region of a PDF is a value, and goes as it is. A thing is not the
 * drawing's: its own list carries it, not this.
 */
export function refsCopied(refs: readonly Ref[], copied: ReadonlyMap<number, number>): Ref[] | null {
  const out: Ref[] = [];
  const all = (ids: readonly number[]) => (ids.every((id) => copied.has(id)) ? ids.map((id) => copied.get(id)!) : null);
  for (const r of refs) {
    let next: Ref | null = null;
    if ("atom" in r) next = copied.has(r.atom) ? { atom: copied.get(r.atom)!, ...(r.h ? { h: true as const } : {}) } : null;
    else if ("bond" in r) next = copied.has(r.bond) ? { bond: copied.get(r.bond)! } : null;
    else if ("structure" in r) next = copied.has(r.structure) ? { structure: copied.get(r.structure)! } : null;
    else if ("gap" in r) {
      const ids = all(r.gap);
      next = ids ? { gap: [ids[0], ids[1]] } : null;
    } else if ("ring" in r || "face" in r || "group" in r) {
      const ids = all("ring" in r ? r.ring : "face" in r ? r.face : r.group);
      next = !ids ? null : "face" in r ? { face: fromLowest(ids) } : "ring" in r ? { ring: ascending(ids) } : { group: ascending(ids) };
    } else if ("pdf" in r) next = r;
    if (!next) return null;
    out.push(next);
  }
  return out;
}

/**
 * Whether a ring's face is the one toward the viewer as the ring is drawn: its atoms, in its order, run
 * anticlockwise on the page (y up). A drawing turned over is mirrored, and the same face, its data unchanged,
 * is then away. Null where one of its atoms is not there, or the ring as drawn encloses nothing.
 */
export function facesViewer(r: { face: readonly number[] }, atoms: readonly { readonly id: number; readonly x: number; readonly y: number }[]): boolean | null {
  const at = new Map(atoms.map((a) => [a.id, a]));
  const pts = r.face.map((id) => at.get(id));
  if (pts.some((p) => !p)) return null;
  let twice = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    twice += p!.x * q.y - q.x * p!.y;
  });
  return twice === 0 ? null : twice > 0;
}
