import { marksOf, stylesOf, untied, wordsSet, type WordsStyle } from "../../../../lib/chem/captions";
import { namedIn, numberRuns, type Named } from "../../../../lib/chem/compoundMentions";
import { labelSetOf, type Atom as LAtom, type Bond as LBond, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { chemistry } from "../../../../lib/chem/molecule";
import { DEFAULT_STYLE_CHOICE, styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import type { Atom, Bond, Caption, CaptionOf, Molecule3D } from "../store/types";
import { CHIP } from "../pageGl/chips";
import { FRAMES_CHIP_GAP } from "./molecule3d";
import { PAGE_PX } from "./pageScale";

/**
 * Words that belong to a structure (docs/EDITOR-2D.md, *Text*): a caption
 * whose `of` names a drawing's atom or a molecule in 3D keeps its place
 * against its structure's box - moved, turned, drawn on, deleted with it -
 * as an edit leaves the page. Free words are never tied by being near.
 */

type Page = {
  model: { atoms: readonly Atom[]; bonds: readonly Bond[] };
  /** The workspace's drawing style: how far its structures reach as drawn. */
  style?: StyleChoice;
  captions?: Caption[];
  molecules3d?: readonly Mol[];
};

type Mol = Pick<Molecule3D, "id" | "at"> & Partial<Pick<Molecule3D, "atoms" | "frames" | "conformerSet" | "chipHidden">>;

/**
 * How far below a molecule in 3D its frames chip reaches, on the page: the
 * gap it hangs at and its height shut, one line (pageGl/liveChip
 * `chipHeights`), in page px made page units - so as large as the page
 * draws it at any zoom. None where it has no chip always there: a single
 * geometry's is seen only while it is pointed at, and one hidden not at all.
 * Part of the molecule as drawn: its words stand below it.
 */
export function framesChipRoom(m: Mol): number {
  if (m.chipHidden) return 0;
  const n = m.atoms?.length ?? 0;
  const many = !!m.conformerSet || (m.frames ?? []).some((f) => f.length === 3 * n);
  return many ? (FRAMES_CHIP_GAP + 2 * CHIP.border + 2 * CHIP.pad + CHIP.line) * PAGE_PX : 0;
}


type Pt = { x: number; y: number };

/** The atoms of the structure the atom `id` is in, by id: those joined to it by bonds. */
export function structureOf(bonds: readonly Bond[], id: number, by?: Map<number, number[]>): Set<number> {
  const next = by ?? neighbours(bonds);
  const seen = new Set([id]);
  const todo = [id];
  while (todo.length)
    for (const n of next.get(todo.pop()!) ?? [])
      if (!seen.has(n)) {
        seen.add(n);
        todo.push(n);
      }
  return seen;
}

export function neighbours(bonds: readonly Bond[]): Map<number, number[]> {
  const by = new Map<number, number[]>();
  for (const b of bonds) {
    by.set(b.a, [...(by.get(b.a) ?? []), b.b]);
    by.set(b.b, [...(by.get(b.b) ?? []), b.a]);
  }
  return by;
}

/** A box on the page: its left, bottom, right and top. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * How far the structure of the atoms `ids` reaches as it is drawn in
 * `style` - its atoms and their labels: the box text is put under as it is
 * added, and kept its place against as the structure changes.
 */
export function drawnStructureBox(model: Page["model"], ids: ReadonlySet<number>, style: StyleChoice = DEFAULT_STYLE_CHOICE): Box | null {
  const atoms = model.atoms.filter((a) => ids.has(a.id));
  if (!atoms.length) return null;
  const index = new Map<number, number>();
  const la: LAtom[] = atoms.map((a, i) => {
    index.set(a.id, i);
    return { id: a.id, x: a.x, y: a.y, el: a.el, ...chemistry(a), ...(a.chargeAt ? { chargeAt: a.chargeAt } : {}), ...(a.labelSide ? { labelSide: a.labelSide } : {}), ...(a.numberText ? { numberText: a.numberText } : {}) };
  });
  const lb: LBond[] = layoutBonds(model.bonds.filter((b) => index.has(b.a) && index.has(b.b)), index);
  const r = layoutByStructure(la, lb, editorLayoutOptions(styleOf(style)), 1, structureLayouts()).bounds;
  return { x0: r.min.x, y0: r.min.y, x1: r.max.x, y1: r.max.y };
}

/**
 * Where words whose middle is `at` and half-size `half` go as their
 * structure's box goes from `was` to `now`: kept at the side of the box they
 * stand outside of by the most (below where they are as far below as to any
 * other side) - as far from that side, and as far along it from its middle -
 * or, their middle inside the box, as far from its middle.
 */
export function keptAgainstBox(was: Box, now: Box, at: Pt, half: { w: number; h: number }): Pt {
  const mid = { x: (now.x0 + now.x1) / 2 - (was.x0 + was.x1) / 2, y: (now.y0 + now.y1) / 2 - (was.y0 + was.y1) / 2 };
  const d = { inside: mid, below: { x: mid.x, y: now.y0 - was.y0 }, above: { x: mid.x, y: now.y1 - was.y1 }, left: { x: now.x0 - was.x0, y: mid.y }, right: { x: now.x1 - was.x1, y: mid.y } }[sideOf(was, at, half)];
  return { x: at.x + d.x, y: at.y + d.y };
}

type Side = "inside" | "below" | "above" | "left" | "right";

/** The side of `box` words whose middle is `at` and half-size `half` stand outside of by the most - below where as far as to any other - or inside, their middle in it. */
function sideOf(box: Box, at: Pt, half: { w: number; h: number }): Side {
  if (at.x >= box.x0 && at.x <= box.x1 && at.y >= box.y0 && at.y <= box.y1) return "inside";
  const out: [Side, number][] = [
    ["below", box.y0 - (at.y + half.h)],
    ["above", at.y - half.h - box.y1],
    ["left", box.x0 - (at.x + half.w)],
    ["right", at.x - half.w - box.x1],
  ];
  // (the first of the most: below before above, left and right)
  return out.reduce((best, o) => (o[1] > best[1] ? o : best))[0];
}

/** Words that belong to a drawing's structure as they are opened to be written anew: its drawn box, their middle and half-size then. */
export type WordsOpened = { box: Box; at: Pt; half: { w: number; h: number } };

/** `c` as it is opened to be written anew, where it belongs to a drawing's structure (none where it does not: free words keep their middle). */
export function tiedOpened(page: Page, c: Caption, opts: LayoutOptions): WordsOpened | null {
  if (!c.of || !("atom" in c.of) || !page.model.atoms.some((a) => a.id === (c.of as { atom: number }).atom)) return null;
  const box = drawnStructureBox(page.model, structureOf(page.model.bonds, c.of.atom), page.style);
  if (!box) return null;
  const w = wordsSet(c, opts, labelSetOf(opts));
  return { box, at: { x: c.x, y: c.y }, half: { w: w.halfW, h: w.halfH } };
}

/**
 * Where words opened as `o` stand, written anew to half-size `half`: their
 * side of the structure's box kept, and the gap to it - the edge nearest it
 * staying where it was - and their place along it; inside the box, their
 * middle.
 */
export function writtenPlace(o: WordsOpened, half: { w: number; h: number }): Pt {
  const { at } = o;
  switch (sideOf(o.box, at, o.half)) {
    case "below":
      return { x: at.x, y: at.y + o.half.h - half.h };
    case "above":
      return { x: at.x, y: at.y - o.half.h + half.h };
    case "left":
      return { x: at.x + o.half.w - half.w, y: at.y };
    case "right":
      return { x: at.x - o.half.w + half.w, y: at.y };
    default:
      return at;
  }
}

/**
 * `next` with each caption that belongs to a structure where the edit from
 * `before` left its structure: kept its place against its structure's drawn
 * box (`keptAgainstBox`) as the structure was moved, turned, turned over,
 * drawn on or relabelled - whatever the edit did to the words with it (a
 * selection turned carries them round): only words moved while their
 * structure stays as it was (moved alone) stay where they are put; tied
 * to another atom of its structure where the one it named is gone; deleted
 * with its structure. Where every atom its structure had is gone and the
 * edit tied it to one drawn in their place - a phenyl with the label CO2Et,
 * which a Clean-up writes as an ethyl with OBz - it is that structure's,
 * its place kept against the new box.
 */
export function tiedCaptionsSettled<T extends Page>(next: T, before: Page | undefined): T {
  if (!next.captions?.some((c) => c.of)) return next;
  if (before && next.model === before.model && next.molecules3d === before.molecules3d && next.captions === before.captions) return next;
  const atomsNow = new Map(next.model.atoms.map((a) => [a.id, a]));
  const atomsWere = new Map((before?.model.atoms ?? []).map((a) => [a.id, a]));
  const molsNow = new Map((next.molecules3d ?? []).map((m) => [m.id, m]));
  const molsWere = new Map((before?.molecules3d ?? []).map((m) => [m.id, m]));
  const wordsWere = new Map((before?.captions ?? []).map((c) => [c.id, c]));
  let byWas: Map<number, number[]> | undefined;
  let byNow: Map<number, number[]> | undefined;
  let changed = false;
  const out: Caption[] = [];
  for (const c of next.captions) {
    if (!c.of) {
      out.push(c);
      continue;
    }
    const was = wordsWere.get(c.id);
    // (not moved by the edit itself)
    const still = !!was && was.of && was.x === c.x && was.y === c.y;
    if ("molecule" in c.of) {
      const m = molsNow.get(c.of.molecule);
      if (!m) {
        changed = true;
        continue;
      }
      const w = still ? molsWere.get(c.of.molecule) : undefined;
      // (its chip come or gone - conformers made or taken away: words below the molecule as much lower or higher, the other sides as they are)
      // (hidden or shown again, no words move)
      const drop = w && c.y < w.at.y && !w.chipHidden && !m.chipHidden ? framesChipRoom(w) - framesChipRoom(m) : 0;
      if (w && (w.at.x !== m.at.x || w.at.y !== m.at.y || drop !== 0)) {
        changed = true;
        out.push({ ...c, x: c.x + m.at.x - w.at.x, y: c.y + m.at.y - w.at.y + drop });
      } else out.push(c);
      continue;
    }
    const anchor = c.of.atom;
    const there = atomsNow.get(anchor);
    // (the atom it named before the edit: another than now only where the edit tied it to an atom it drew, the first gone)
    const wasAt = was?.of && "atom" in was.of && there && !atomsWere.has(anchor) && atomsWere.has(was.of.atom) && !atomsNow.has(was.of.atom) ? was.of.atom : anchor;
    if (!was?.of || !before || !atomsWere.has(wasAt)) {
      // (new words: kept where they are - free if the atom they name is not drawn)
      if (there) out.push(c);
      else {
        changed = true;
        const { of: _of, number: _number, name: _name, ...free } = c;
        out.push(free);
      }
      continue;
    }
    // (the drawing as it was: the words where they are - moved alone, or not at all)
    if (next.model === before.model) {
      out.push(c);
      continue;
    }
    byWas ??= neighbours(before.model.bonds);
    const wasIds = structureOf(before.model.bonds, wasAt, byWas);
    const kin = [...wasIds].filter((id) => atomsNow.has(id));
    // (its structure gone: the words with it)
    if (!kin.length && !there) {
      changed = true;
      continue;
    }
    // (the atom it named gone: the nearest of its structure left)
    const held = there ? anchor : kin.reduce((best, id) => (dist(atomsWere.get(id)!, atomsWere.get(anchor)!) < dist(atomsWere.get(best)!, atomsWere.get(anchor)!) ? id : best), kin[0]);
    byNow ??= neighbours(next.model.bonds);
    const nowIds = structureOf(next.model.bonds, held, byNow);
    // (its structure as it was: words the edit moved were moved by the chemist - alone - and stay where put)
    const reshaped = nowIds.size !== wasIds.size || [...nowIds].some((id) => atomsNow.get(id) !== atomsWere.get(id));
    if (!reshaped) {
      out.push(c);
      continue;
    }
    // (its structure changed - by the edit, whatever it was: words carried with a selection turned, turned over, aligned or laid out
    //  too - seated against its whole box from where they were, at every frame of a gesture; with its structure only moved, moved as much)
    const at = placeKept(was, before, next, wasIds, nowIds, atomsWere, atomsNow);
    if (at.x === c.x && at.y === c.y && held === anchor) {
      out.push(c);
      continue;
    }
    changed = true;
    out.push({ ...c, x: at.x, y: at.y, of: { atom: held } });
  }
  return changed ? { ...next, captions: out } : next;
}

/**
 * `next` - `before` with what a cut took gone - with the words that would go with their structure, though the cut did not take them, left
 * where they stand, free: of a structure cut in part whose rest goes too, a methanol's O, the number is not on the clipboard.
 */
export function wordsNotCutFreed<T extends Page>(next: T, before: Page): T {
  const settled = tiedCaptionsSettled(next, before).captions;
  if (!next.captions || settled?.length === next.captions.length) return next;
  const kept = new Set(settled?.map((c) => c.id));
  return { ...next, captions: next.captions.map((c) => (kept.has(c.id) ? c : (({ of: _of, number: _number, name: _name, ...free }) => free)(c))) };
}

/** Where the words `c` go as their structure goes from the atoms `wasIds` of `before` to the atoms `nowIds` of `next`. */
function placeKept(c: Caption, before: Page, next: Page, wasIds: ReadonlySet<number>, nowIds: ReadonlySet<number>, atomsWere: ReadonlyMap<number, Atom>, atomsNow: ReadonlyMap<number, Atom>): Pt {
  // (the same atoms, drawn alike, each moved the same way - a move: the words with them, by just as much)
  if (wasIds.size === nowIds.size && next.model.bonds === before.model.bonds && [...nowIds].every((id) => wasIds.has(id))) {
    let d: Pt | null = null;
    let alike = true;
    for (const id of nowIds) {
      const a = atomsWere.get(id)!;
      const b = atomsNow.get(id)!;
      if (a === b) {
        if (d && Math.hypot(d.x, d.y) > 1e-9) alike = false;
        d ??= { x: 0, y: 0 };
        continue;
      }
      const { x: _x, y: _y, ...rest } = a;
      const { x: _bx, y: _by, ...restNow } = b;
      if (JSON.stringify(rest) !== JSON.stringify(restNow)) alike = false;
      const e = { x: b.x - a.x, y: b.y - a.y };
      if (d && Math.hypot(d.x - e.x, d.y - e.y) > 1e-9) alike = false;
      d ??= e;
      if (!alike) break;
    }
    if (alike && d) return { x: c.x + d.x, y: c.y + d.y };
  }
  const style = next.style ?? before.style;
  const wasBox = drawnStructureBox(before.model, wasIds, style);
  const nowBox = drawnStructureBox(next.model, nowIds, style);
  if (!wasBox || !nowBox) return c;
  const opts = editorLayoutOptions(styleOf(style ?? DEFAULT_STYLE_CHOICE));
  const w = wordsSet(c, opts, labelSetOf(opts));
  return keptAgainstBox(wasBox, nowBox, c, { w: w.halfW, h: w.halfH });
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The caption that belongs to the structure the atom `id` is in - or the molecule in 3D - if there is one: its name, which Meno writes (./nameFollows), is none. */
export function tiedCaptionOf(page: Page, of: CaptionOf): Caption | undefined {
  if ("molecule" in of) return page.captions?.find((c) => c.of && "molecule" in c.of && c.of.molecule === of.molecule);
  const atoms = structureOf(page.model.bonds, of.atom);
  return page.captions?.find((c) => c.of && "atom" in c.of && !c.name && atoms.has(c.of.atom));
}

/** All the words that belong to the drawing's structure the atom `atom` is in. */
export function tiedCaptionsOf(page: { captions?: readonly Caption[]; model: { bonds: readonly Bond[] } }, atom: number): Caption[] {
  const tied = (page.captions ?? []).filter((c) => c.of && "atom" in c.of);
  if (!tied.length) return [];
  const atoms = structureOf(page.model.bonds, atom);
  return tied.filter((c) => atoms.has((c.of as { atom: number }).atom));
}

/** The words of `page` that belong to a structure of its drawing of which nothing is left in `next`. */
export function tiedGone(page: Page, next: Page["model"]): Caption[] {
  const left = new Set(next.atoms.map((a) => a.id));
  const by = neighbours(page.model.bonds);
  const drawn = new Set(page.model.atoms.map((a) => a.id));
  return (page.captions ?? []).filter((c) => c.of && "atom" in c.of && drawn.has(c.of.atom) && ![...structureOf(page.model.bonds, c.of.atom, by)].some((id) => left.has(id)));
}

/** The captions among `captions` that belong to a structure all of whose atoms are among `ids`. */
export function tiedAmong(page: Page, ids: ReadonlySet<number>): Caption[] {
  const tied = (page.captions ?? []).filter((c) => c.of && "atom" in c.of && ids.has(c.of.atom));
  if (!tied.length) return [];
  const by = neighbours(page.model.bonds);
  return tied.filter((c) => [...structureOf(page.model.bonds, (c.of as { atom: number }).atom, by)].every((a) => ids.has(a)));
}

/**
 * `c` as the pasted things are numbered: what it belongs to - a drawing's atom by `atom`, a molecule in 3D by `molecule` - free where that
 * did not come along, and then no compound's number nor name; and the compounds its letters are tied to (utils/mentions), the copies' - letters as
 * they read where a compound did not come.
 */
export function tieRenumbered(words: Caption, atom: (id: number) => number | undefined, molecule: (id: number) => number | undefined): Caption {
  const c = mentionsRenumbered(words, atom);
  if (!c.of) return c;
  const to = "atom" in c.of ? atom(c.of.atom) : molecule(c.of.molecule);
  const { of, number, name, ...free } = c;
  // (a compound's number goes on being its number on the pasted structure, and a name its name; free, words only)
  return to == null ? free : { ...free, of: "atom" in of ? { atom: to } : { molecule: to }, ...(number && "atom" in of ? { number } : {}), ...(name && "atom" in of ? { name } : {}) };
}

/** Whether any of the words' letters are a compound's number, tied to it. */
export const hasMentions = (c: Caption): boolean => !!c.marks?.some((m) => m.of != null);

/** The atoms the words' letters name compounds by: those tied, and those that read as one's number and were left (`WordsStyle.maybe`). */
export const atomsNamed = (c: Caption): number[] => (c.marks ?? []).flatMap((m) => m.of ?? (typeof m.maybe === "number" ? m.maybe : []));
/** Whether any of the words' letters name a compound so. */
export const namesAtoms = (c: Caption): boolean => !!c.marks?.some((m) => m.of != null || typeof m.maybe === "number");

/** Letters set as `styles` in `text` with the compounds they name named by the atoms `atom` gives: letters only where it gives none - for all of those read together (3a-c) where it gives none for one - or kept as lost where it says so. */
export function namedBy(text: string, styles: readonly (WordsStyle | undefined)[], atom: (id: number) => number | "lost" | undefined): (WordsStyle | undefined)[] {
  const named = namedIn(text, styles);
  const gone = (m: Named) => m.of !== "lost" && atom(m.of) == null;
  const apart = numberRuns(text, named).flatMap((run) => (run.some((i) => gone(named[i])) ? run.map((i) => named[i]) : []));
  return styles.map((s, at) => {
    if (apart.some((m) => at >= m.from && at < m.to)) return untied(s);
    const id = s?.of ?? s?.maybe;
    if (typeof id !== "number") return s;
    const to = atom(id)!;
    return to === "lost" ? { ...untied(s), maybe: to } : s?.of != null ? { ...s, of: to } : { ...s, maybe: to };
  });
}

/** `c` with the compounds its letters name named by the atoms `atom` gives (`namedBy`). */
export function mentionsRenumbered(c: Caption, atom: (id: number) => number | "lost" | undefined): Caption {
  if (!namesAtoms(c)) return c;
  const { marks: _was, ...rest } = c;
  const marks = marksOf(namedBy(c.text, stylesOf(c.text.length, c.marks), atom));
  return { ...rest, ...(marks.length ? { marks } : {}) };
}
