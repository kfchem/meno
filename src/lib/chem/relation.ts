/**
 * A relation: something on a page that ties things of the drawing together, each by a reference (lib/chem/reference, docs/REFERENCES.md).
 * Three kinds: an electron-pushing arrow (`electrons`), from where electrons leave - a lone pair on an atom, or a bond - to where they
 * go - an atom, a bond, or the gap between two atoms where a bond forms; an arrow between atoms (`link`), tying one atom - or the
 * H written in its label - to another, with no meaning of its own: what it says is the chemist's; and an orbital (`orbital`), its lobes
 * drawn on one atom or one bond, or free on the page, which changes nothing of the molecule. Its ends are references - two, an
 * orbital's one, a free orbital's none, which has a place of its own instead (`at`); of the rest, only what the chemist chose is kept
 * (`RelationShape`) - the curve itself is never kept, but laid by Meno's rule each time it is drawn (lib/chem/pushArrow,
 * lib/chem/relationArrow, lib/chem/orbitals).
 *
 * How its ends are kept through an edit, an atom dropped onto another and a copy is the reference's own (`endsSettled`, `refsCopied`).
 * Pure: no DOM, no Tauri, no network.
 */
import { levelOf, type Levelled } from "../doc/level";
import { nearlyKept, type NearlyRead } from "../doc/nearly";
import { ATOM_ORBITALS, BOND_ORBITALS, ORBITAL_LEAST, ORBITAL_MOST, pointed, turnWithin, type OrbitalForm } from "./orbitals";
import type { PushBend } from "./pushArrow";
import { endsSettled, refAtoms, refOfData, refsCopied, sameRef, type Ref, type RefPage } from "./reference";

/**
 * What a relation is: `electrons`, an electron-pushing arrow - a pair of electrons, or one (`RelationShape.half`); `link`, an arrow
 * between two atoms, which says nothing by itself; `orbital`, an orbital's lobes on an atom, on a bond, or free on the page.
 */
export type RelationKind = "electrons" | "link" | "orbital";

/** How an arrow between atoms' heads are drawn: `open`, two short strokes in a V that its line runs into; `filled`, as an electron-pushing arrow's. */
export type LinkHead = "open" | "filled";

/**
 * What of a relation the chemist chose, and Meno keeps. An electron-pushing arrow's: its head half - a fishhook, one electron - or
 * full; where its curve is bent by hand (lib/chem/pushArrow `PushBend`; unset, as Meno bends it); a lone pair's dots left off its tail
 * (`noPair`); and, from an atom with a negative charge, its tail at a lone pair rather than at the charge's mark (`fromPair`). An arrow
 * between atoms': which of its ends have a head (`heads`, its first end's and its second's; unset, both), how they are drawn (`head`;
 * unset, open), its line in dashes (`dash`), and the side of the line from its first end to its second its arc stands on, where the
 * chemist chose one (`side`: 1 its left, -1 its right; unset, as Meno lays it). An orbital's: what it is (`form`, always there); the way
 * its first phase points, in degrees anticlockwise from rightward on the page (`way`: a p's and a hybrid's - an s is round, and a
 * bond's lies along its bond; free on the page, the way a bond's orbital lies along, its first phase on the left of it); its size, times the regular one (`size`; unset, 1); its phases swapped, the one filled now the other
 * (`swapped`); and the colour the other phase is filled with, where it has one (`other`, #rrggbb; unset, open).
 */
export type RelationShape = {
  half?: true;
  bend?: PushBend;
  noPair?: true;
  fromPair?: true;
  heads?: readonly [boolean, boolean];
  head?: LinkHead;
  dash?: true;
  side?: 1 | -1;
  form?: OrbitalForm;
  way?: number;
  size?: number;
  swapped?: true;
  other?: string;
};

/**
 * A relation on the page: its id among the page's relations, its kind, its ends - an electron-pushing arrow's two, where it leaves and
 * where it goes; an orbital's one, what it is on - what the chemist chose of its shape, and the colour it is drawn in where it is given
 * one (#rrggbb; else the bonds' ink) - an orbital's, what its filled phase is filled with (else a grey), its lines the bonds' ink.
 * An orbital on nothing, free on the page, has no end, and its middle's place on the page (`at`); no other relation has a place. An
 * arrow Meno tied for one a file draws keeps what of the file it is near to (`nearly`), said by its mark till it is changed.
 */
export type Relation = Levelled & { id: number; kind: RelationKind; ends: readonly Ref[]; at?: { x: number; y: number }; shape?: RelationShape; color?: string; nearly?: NearlyRead[] };

/** An orbital free on the page: on no atom and no bond, at a place of its own. */
export type FreeOrbital = Relation & { at: { x: number; y: number } };

/** Whether a relation is an orbital free on the page. */
export function isFree(r: Relation): r is FreeOrbital {
  return r.kind === "orbital" && !r.ends.length && !!r.at;
}

/** Whether a reference is one an electron-pushing arrow's end may be: an atom (not the H's written in its label), a bond, or a gap. */
export function electronsEnd(r: Ref): boolean {
  return ("atom" in r && !r.h) || "bond" in r || "gap" in r;
}

/** Whether a relation's ends are as its kind takes them: an orbital's one, an atom (not the H's written in its label) or a bond, or none, free on the page; else two, not the same - an electron-pushing arrow's each an atom, a bond or a gap; an arrow between atoms' each an atom or the H's written in its label, of two atoms. */
export function endsTaken(kind: RelationKind, ends: readonly Ref[]): boolean {
  if (kind === "orbital") return !ends.length || (ends.length === 1 && (("atom" in ends[0] && !ends[0].h) || "bond" in ends[0]));
  if (ends.length !== 2 || sameRef(ends[0], ends[1])) return false;
  if (kind === "electrons") return ends.every(electronsEnd);
  return kind === "link" && "atom" in ends[0] && "atom" in ends[1] && ends[0].atom !== ends[1].atom;
}

/** The atoms a relation's ends stand on, as the page is now - each end's, in order (`refAtoms`): none, of an orbital free on the page - or null where any end names nothing there. */
export function relationAtoms(r: Pick<Relation, "ends">, page: RefPage): number[] | null {
  const out: number[] = [];
  for (const e of r.ends) {
    const ids = refAtoms(e, page);
    if (!ids) return null;
    out.push(...ids);
  }
  return out;
}

/**
 * Relations true of the page `before` an edit, as they stand `after` it (`endsSettled`): each kept with its ends as they now stand - the
 * same object where they are as they were - or gone where an end is gone or two ends now name one thing. `merged`: atoms dropped onto
 * others, each by the id of the atom it became. The same list where none changed.
 */
export function relationsSettled(relations: readonly Relation[], before: RefPage, after: RefPage, merged?: ReadonlyMap<number, number>): readonly Relation[] {
  let changed = false;
  const out = relations.flatMap((r) => {
    const ends = endsSettled(r.ends, before, after, merged);
    // (gone too where its ends are no longer as its kind takes them: an arrow between atoms whose two atoms became one)
    if (!ends || !endsTaken(r.kind, ends)) {
      changed = true;
      return [];
    }
    if (ends.every((e, i) => e === r.ends[i])) return [r];
    changed = true;
    return [{ ...r, ends }];
  });
  return changed ? out : relations;
}

/**
 * Relations carried onto a copy (`refsCopied`; `copied`: each id of an atom or a bond copied, to the copy's): those whose every end is
 * in it, on the copy's ids, numbered from `firstId`; the others left behind. An orbital free on the page is on nothing, and so always
 * goes along: whether it is in what is copied is asked before.
 */
export function relationsCopied(relations: readonly Relation[], copied: ReadonlyMap<number, number>, firstId: number): Relation[] {
  let id = firstId;
  return relations.flatMap((r) => {
    const ends = refsCopied(r.ends, copied);
    return ends ? [{ ...r, id: id++, ends }] : [];
  });
}

/** An orbital's shape as it is kept: only what its form has - a way where it points one, and, free on the page (`free`), where it lies along one - and nothing that is as it is unset - its size to a ten-thousandth. */
export function orbitalShape(s: RelationShape & { form: OrbitalForm }, free = false): RelationShape & { form: OrbitalForm } {
  const { form, way, size, swapped, other } = s;
  return {
    form,
    ...(way != null && (free ? form !== "s" : pointed(form)) ? { way: turnWithin(way) } : {}),
    ...(size != null && Math.abs(size - 1) > 1e-4 ? { size: Math.round(size * 1e4) / 1e4 } : {}),
    ...(swapped ? { swapped: true as const } : {}),
    ...(other ? { other } : {}),
  };
}

/** A colour as Meno keeps one: #rrggbb. */
const isColour = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * A relation as a file holds it, read - or null where it does not read: its id, a kind Meno knows, its ends as that kind takes them
 * (`refOfData`, `endsTaken`), and of its shape and colour only what reads as such (a bend within ten lengths of the line between its
 * ends either way). An orbital with no end is free on the page, and reads only with a place there. Whether its ends are on the drawing
 * the file holds is the reader's to ask (`relationAtoms`).
 */
export function relationRead(v: unknown): Relation | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const r = v as { id?: unknown; kind?: unknown; ends?: unknown; at?: { x?: unknown; y?: unknown } | null; shape?: unknown; color?: unknown; level?: unknown; nearly?: unknown };
  // (its id any number: a page numbers what it opens or takes in again, from its own counter)
  if (!isNum(r.id) || (r.kind !== "electrons" && r.kind !== "link" && r.kind !== "orbital") || !Array.isArray(r.ends)) return null;
  const ends = r.ends.map(refOfData);
  if (ends.some((e) => !e) || !endsTaken(r.kind, ends as Ref[])) return null;
  const at = r.at && isNum(r.at.x) && isNum(r.at.y) ? { x: r.at.x, y: r.at.y } : undefined;
  const free = r.kind === "orbital" && !ends.length;
  if (free && !at) return null;
  const s = (typeof r.shape === "object" && r.shape !== null ? r.shape : {}) as {
    half?: unknown;
    bend?: { along?: unknown; out?: unknown } | null;
    noPair?: unknown;
    fromPair?: unknown;
    heads?: unknown;
    head?: unknown;
    dash?: unknown;
    side?: unknown;
    form?: unknown;
    way?: unknown;
    size?: unknown;
    swapped?: unknown;
    other?: unknown;
  };
  let shape: RelationShape;
  if (r.kind === "electrons") {
    const bend = s.bend && isNum(s.bend.along) && isNum(s.bend.out) && Math.abs(s.bend.along) < 10 && Math.abs(s.bend.out) < 10 ? { along: s.bend.along, out: s.bend.out } : undefined;
    shape = { ...(s.half === true ? { half: true } : {}), ...(bend ? { bend } : {}), ...(s.noPair === true ? { noPair: true } : {}), ...(s.fromPair === true ? { fromPair: true } : {}) };
  } else if (r.kind === "orbital") {
    // (an orbital of a form Meno does not know, or not on what its form is drawn on, is none)
    const forms: readonly OrbitalForm[] = free ? [...ATOM_ORBITALS, ...BOND_ORBITALS] : "bond" in (ends[0] as Ref) ? BOND_ORBITALS : ATOM_ORBITALS;
    const form = forms.find((f) => f === s.form);
    if (!form) return null;
    shape = orbitalShape({
      form,
      ...(isNum(s.way) ? { way: s.way } : {}),
      ...(isNum(s.size) && s.size >= ORBITAL_LEAST && s.size <= ORBITAL_MOST ? { size: s.size } : {}),
      ...(s.swapped === true ? { swapped: true as const } : {}),
      ...(isColour(s.other) ? { other: s.other } : {}),
    }, free);
  } else {
    const heads = Array.isArray(s.heads) && s.heads.length === 2 && s.heads.every((h) => typeof h === "boolean") ? ([s.heads[0], s.heads[1]] as const) : undefined;
    shape = {
      // (both heads, as it is unset, not written)
      ...(heads && !(heads[0] && heads[1]) ? { heads } : {}),
      ...(s.head === "filled" ? { head: "filled" as const } : {}),
      ...(s.dash === true ? { dash: true } : {}),
      ...(s.side === 1 || s.side === -1 ? { side: s.side } : {}),
    };
  }
  // (a level of its own, 0 among them: with none, it lies on its structure's - utils/pageOrder)
  const ownLevel = isNum(r.level) && levelOf(r) === r.level;
  return { id: r.id, kind: r.kind, ends: ends as Ref[], ...(free ? { at } : {}), ...(Object.keys(shape).length ? { shape } : {}), ...(isColour(r.color) ? { color: r.color } : {}), ...(ownLevel ? { level: levelOf(r) } : {}), ...(r.kind === "orbital" ? {} : nearlyKept(r.nearly)) };
}

const kindsKept: Record<RelationKind, WeakMap<readonly Relation[], readonly Relation[]>> = { electrons: new WeakMap(), link: new WeakMap(), orbital: new WeakMap() };

/** A page's relations of one kind: the same list for the same relations - the list itself, where every one is of it. */
function ofKind(relations: readonly Relation[], kind: RelationKind): readonly Relation[] {
  let kept = kindsKept[kind].get(relations);
  if (!kept) {
    kept = relations.every((r) => r.kind === kind) ? relations : relations.filter((r) => r.kind === kind);
    kindsKept[kind].set(relations, kept);
  }
  return kept;
}

/** A page's electron-pushing arrows, of its relations: the same list for the same relations - the list itself, where every one is one. */
export function electronArrows(relations: readonly Relation[]): readonly Relation[] {
  return ofKind(relations, "electrons");
}

/** A page's arrows between atoms, of its relations: the same list for the same relations. */
export function linkArrows(relations: readonly Relation[]): readonly Relation[] {
  return ofKind(relations, "link");
}

/** A page's orbitals, of its relations: the same list for the same relations. */
export function orbitalsOf(relations: readonly Relation[]): readonly Relation[] {
  return ofKind(relations, "orbital");
}

const freeKept = new WeakMap<readonly Relation[], readonly FreeOrbital[]>();
const NO_FREE: readonly FreeOrbital[] = [];

/** A page's orbitals free on it, of its relations: the same list for the same relations. */
export function freeOrbitals(relations: readonly Relation[]): readonly FreeOrbital[] {
  let kept = freeKept.get(relations);
  if (!kept) {
    const free = orbitalsOf(relations).filter(isFree);
    kept = free.length ? free : NO_FREE;
    freeKept.set(relations, kept);
  }
  return kept;
}

const arrowsKept = new WeakMap<readonly Relation[], readonly Relation[]>();

/** A page's arrows, of its relations - electron-pushing arrows and arrows between atoms, in order: the same list for the same relations - the list itself, where every one is one. */
export function arrowsOf(relations: readonly Relation[]): readonly Relation[] {
  let kept = arrowsKept.get(relations);
  if (!kept) {
    kept = relations.some((r) => r.kind === "orbital") ? relations.filter((r) => r.kind !== "orbital") : relations;
    arrowsKept.set(relations, kept);
  }
  return kept;
}

/** Which ends of an arrow between atoms have a head: its first's and its second's - both, unless it says otherwise. */
export function linkHeads(r: Pick<Relation, "shape">): readonly [boolean, boolean] {
  return r.shape?.heads ?? [true, true];
}
