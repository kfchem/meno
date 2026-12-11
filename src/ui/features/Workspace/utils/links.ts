import { labelBox, labelSetOf, type Layout, type LayoutOptions, type TextItem } from "../../../../lib/chem/layout2d";
import { pointAt, type PushEndAt, type PushMeasures, type PushShape } from "../../../../lib/chem/pushArrow";
import { boxClear, laidOf, linkShape, writtenH, TIP_BARE_CLEAR, TIP_LABEL_CLEAR, type LinkEndAt, type LinkLaid, type LinkScene } from "../../../../lib/chem/relationArrow";
import { linkArrows, linkHeads, type Relation } from "../../../../lib/chem/relation";
import type { Ref } from "../../../../lib/chem/reference";
import type { HydrogenSaid } from "../../../../lib/chem/hydrogenSaid";
import type { Bond } from "../store/types";

/**
 * Arrows between atoms as the drawing has them (lib/chem/relationArrow), each
 * a relation of the page (lib/chem/relation): each end found among the atoms
 * where they are drawn - on the canvas, as they glide; in a picture, as they
 * are - and the arc laid clear of the drawing, so that the canvas and every
 * picture draw the same arrows.
 */

type P = { x: number; y: number };
type AtomAt = { id: number; x: number; y: number; el: string };
type BondAt = Pick<Bond, "id" | "a" | "b">;

const unit = (a: P): P => {
  const l = Math.hypot(a.x, a.y);
  return l > 1e-12 ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 };
};

/** One arrow between atoms as it is laid: the relation, its arc, its ends (as an electron-pushing arrow's are, for what holds both), and the side its arc stands on. */
export type LinkLaidOut = { push: Relation; shape: PushShape; from: PushEndAt; to: PushEndAt; side: 1 | -1 };

/** An arrow's end as an electron-pushing arrow's handles take one: where it is, and how far it keeps clear. */
const asPushEnd = (e: LinkEndAt): PushEndAt => ({ atom: e.at, clear: e.clear });

/**
 * Each arrow between atoms of the page's relations, laid (lib/chem/relationArrow `linkShape`) - from and to its ends among `atoms` (in
 * the order the layout's labels number them), clear of the bonds and labels and of the arrows laid before it - those whose ends are
 * drawn. `pointer`: an end of one being drawn out, where the pointer is.
 */
export function linkShapes(
  relations: readonly Relation[],
  atoms: readonly AtomAt[],
  bonds: readonly BondAt[],
  drawn: Pick<Layout, "texts">,
  opts: LayoutOptions,
  fontSize: number,
  m: PushMeasures,
  pointer?: { of: number; end: "from" | "to"; at: P },
): LinkLaidOut[] {
  const links = linkArrows(relations);
  if (!links.length) return [];
  const { scene, endAt } = linkSceneOf(atoms, bonds, drawn, opts, fontSize, m.bondLength);
  const free = (at: P): LinkEndAt => ({ id: -1, at, atom: at, clear: () => 0, away: [] });
  const laid: LinkLaid[] = [];
  return links.flatMap((link) => {
    const from = pointer?.of === link.id && pointer.end === "from" ? free(pointer.at) : endAt(link.ends[0]);
    const to = pointer?.of === link.id && pointer.end === "to" ? free(pointer.at) : endAt(link.ends[1]);
    if (!from || !to) return [];
    const one = linkShape(from, to, { ...scene, links: laid }, { m, em: fontSize, heads: linkHeads(link) }, link.shape?.side);
    if (!one) return [];
    laid.push(laidOf(one.shape, [from.at, to.at]));
    return [{ push: link, shape: one.shape, from: asPushEnd(from), to: asPushEnd(to), side: one.side }];
  });
}

/**
 * What an arrow between atoms is laid among, on a drawing: its bonds' lines, its labels' boxes and its atoms (`scene`); and each end
 * as it is drawn (`endAt`) - an atom with a label, its tip `TIP_LABEL_CLEAR` em past its ink; a bare vertex, `TIP_BARE_CLEAR` of a
 * bond from it; the H written in a label, the H letter's own box (R8) - and the ways its bonds leave it.
 */
export function linkSceneOf(
  atoms: readonly AtomAt[],
  bonds: readonly BondAt[],
  drawn: Pick<Layout, "texts">,
  opts: LayoutOptions,
  fontSize: number,
  bondLength: number,
): { scene: LinkScene; endAt: (e: Ref) => LinkEndAt | null } {
  const set = labelSetOf(opts);
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const labelOf = new Map(drawn.texts.filter((t) => t.atom != null).map((t) => [t.atom!, t]));
  const atomAt = (id: number) => {
    const i = index.get(id);
    return i == null ? null : atoms[i];
  };
  const ways = new Map<number, P[]>();
  for (const b of bonds) {
    const p = atomAt(b.a);
    const q = atomAt(b.b);
    if (!p || !q) continue;
    ways.set(b.a, [...(ways.get(b.a) ?? []), unit({ x: q.x - p.x, y: q.y - p.y })]);
    ways.set(b.b, [...(ways.get(b.b) ?? []), unit({ x: p.x - q.x, y: p.y - q.y })]);
  }
  const scene: LinkScene = {
    segments: bonds.flatMap((b) => {
      const p = atomAt(b.a);
      const q = atomAt(b.b);
      return p && q ? [[p, q] as const] : [];
    }),
    boxes: drawn.texts.map((t) => {
      const box = labelBox(t, fontSize, set);
      const on = t.atom != null ? atoms[t.atom] : t.markOf != null ? atoms[t.markOf] : undefined;
      return { min: { x: t.x - box.left, y: t.y - box.bottom }, max: { x: t.x + box.right, y: t.y + box.top }, ...(on ? { at: on } : {}) };
    }),
    atoms,
  };
  const endAt = (e: Ref): LinkEndAt | null => {
    if (!("atom" in e)) return null;
    const a = atomAt(e.atom);
    if (!a) return null;
    const label: TextItem | undefined = labelOf.get(index.get(e.atom)!);
    const own = ways.get(e.atom) ?? [];
    const written = label && e.h ? writtenH(label, fontSize, set) : null;
    if (written) return { id: a.id, at: written.at, atom: a, clear: boxClear(written.box, TIP_LABEL_CLEAR * fontSize), away: [...written.away, ...own] };
    // (an atom other than an H may be reached from a wide gap between its bonds too: R2)
    if (!label) return { id: a.id, at: a, atom: a, clear: () => TIP_BARE_CLEAR * bondLength, away: own, open: true };
    // (a label: its tip past its ink; the side its H's are written on taken, as a bond's is - an arrow to the O of OH comes to the O)
    const box = labelBox(label, fontSize, set);
    const more = 0.3 * fontSize;
    const sides: P[] = [];
    if (box.right > box.left + more) sides.push({ x: 1, y: 0 });
    if (box.left > box.right + more) sides.push({ x: -1, y: 0 });
    if (box.top > box.bottom + more) sides.push({ x: 0, y: 1 });
    if (box.bottom > box.top + more) sides.push({ x: 0, y: -1 });
    return { id: a.id, at: a, atom: a, clear: boxClear(box, TIP_LABEL_CLEAR * fontSize), away: [...own, ...sides], ...(a.el === "H" ? {} : { open: true }) };
  };
  return { scene, endAt };
}

/**
 * What an arrow between atoms drawn to `p` ends on (R8): the atom under the pointer - or, where its label writes an H and the pointer
 * is nearer that H than its symbol, the H's written there - else the atom within 0.35 of a bond of `p`; none, else.
 */
export function linkTargetAt(
  p: P,
  hovered: { atomId: number | null },
  atoms: readonly AtomAt[],
  drawn: Pick<Layout, "texts">,
  opts: LayoutOptions,
  fontSize: number,
  bondLength: number,
): Ref | null {
  let id = hovered.atomId;
  if (id == null) {
    let best: { id: number; d: number } | null = null;
    for (const a of atoms) {
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d < 0.35 * bondLength && (!best || d < best.d)) best = { id: a.id, d };
    }
    id = best?.id ?? null;
  }
  if (id == null) return null;
  const i = atoms.findIndex((a) => a.id === id);
  const label = i >= 0 ? drawn.texts.find((t) => t.atom === i) : undefined;
  const written = label ? writtenH(label, fontSize, labelSetOf(opts)) : null;
  if (written && Math.hypot(p.x - written.at.x, p.y - written.at.y) < Math.hypot(p.x - atoms[i].x, p.y - atoms[i].y)) return { atom: id, h: true };
  return { atom: id };
}

/**
 * Where a hover tip on an arrow between atoms says what it ties: each end as its structure numbers its atoms - in the order a molfile
 * of it numbers them - an H drawn or written by the atom it is on ("H on C3 - C8"), and a drawn H which of the two on its atom it is,
 * where `said` says so (chem/hydrogensSaid: "pro-R H on C2 - C8").
 */
export function linkWords(link: Pick<Relation, "ends">, atoms: readonly AtomAt[], bonds: readonly BondAt[], said?: ReadonlyMap<number, HydrogenSaid>): string {
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  // (each atom's structure: the atoms joined to it, in the drawing's order)
  const parent = atoms.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  const next = new Map<number, number[]>();
  for (const b of bonds) {
    const p = index.get(b.a);
    const q = index.get(b.b);
    if (p == null || q == null) continue;
    parent[root(p)] = root(q);
    next.set(b.a, [...(next.get(b.a) ?? []), b.b]);
    next.set(b.b, [...(next.get(b.b) ?? []), b.a]);
  }
  const numberOf = (i: number) => {
    const r = root(i);
    let n = 0;
    for (let k = 0; k <= i; k++) if (root(k) === r) n++;
    return n;
  };
  const named = (id: number) => {
    const i = index.get(id);
    return i == null ? "?" : `${atoms[i].el}${numberOf(i)}`;
  };
  const say = (e: Ref) => {
    if (!("atom" in e)) return "";
    const i = index.get(e.atom);
    if (i == null) return "";
    if (e.h) return `H on ${named(e.atom)}`;
    const a = atoms[i];
    const on = next.get(a.id) ?? [];
    if (a.el === "H" && on.length === 1) return `${said?.has(a.id) ? `${said.get(a.id)} ` : ""}H on ${named(on[0])}`;
    return named(a.id);
  };
  return `${say(link.ends[0])} - ${say(link.ends[1])}`;
}

/**
 * The drawn H's the arrows between atoms of `relations` end on, by id: each end that names an atom of `atoms` drawn as an H (an end on
 * the H's written in a label is the label's, never one of them) - those whose tips can say which of the two on its atom each is.
 */
export function drawnHydrogenEnds(relations: readonly Relation[], atoms: readonly Pick<AtomAt, "id" | "el">[]): number[] {
  const links = linkArrows(relations);
  if (!links.length) return [];
  const hydrogens = new Set(atoms.filter((a) => a.el === "H").map((a) => a.id));
  const out = new Set<number>();
  for (const link of links) for (const e of link.ends) if ("atom" in e && !e.h && hydrogens.has(e.atom)) out.add(e.atom);
  return [...out].sort((p, q) => p - q);
}

/** The middle of a laid arc, where its tip is said. */
export function linkMiddle(shape: PushShape): P {
  return pointAt(shape, 0.5);
}
