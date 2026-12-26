import type { EditorState } from "../store/types";
import { freeSelected } from "./orbitals";

/**
 * Which menu a right-click gives (docs/EDITOR-2D.md, *What a right-click gives*): the thing's own (`thing`), selected alone;
 * its kind's, acting on every one of them selected (`kind`: three atoms, two bonds, two arrows); atoms and bonds selected
 * together, less than whole structures, theirs together (`parts`); whole structures' (`structure`), their words with them;
 * the selection's (`selection`), on the page beside a selection of one kind or of atoms and bonds; or, the selection holding
 * things of other kinds together, the menu it gave before (`mixed`).
 */
export type MenuOf = "thing" | "kind" | "parts" | "structure" | "selection" | "mixed";

/**
 * What a right-click menu acts on, said in its first line (docs/EDITOR-2D.md, *Selecting*): the thing right-clicked
 * ("This atom") and the selection it is in, counted by kind ("3 atoms, 2 bonds") - and whether the selection holds more
 * than that one thing. A thing right-clicked is selected by it, so the selection always holds it.
 */
export type MenuScope = {
  /** Which menu it is (`MenuOf`). */
  menu: MenuOf;
  thing: string;
  count: string;
  more: boolean;
  /** How many of the right-clicked kind are selected, said: "3 atoms" - what its own items reach, where they reach the selection. */
  ofKind: string;
  /**
   * The atoms and bonds selected are whole structures - every atom and bond of each, with more than the one thing selected -
   * so that what is set on one atom or bond is not what the menu is for.
   */
  whole: boolean;
};

/** Each kind's name, one and many, as a menu's first line says it. */
const NAMES = {
  atom: ["atom", "atoms"],
  bond: ["bond", "bonds"],
  molecule3d: ["molecule", "molecules"],
  arrow: ["arrow", "arrows"],
  plus: ["plus sign", "plus signs"],
  caption: ["text", "texts"],
  text: ["text", "texts"],
  ink: ["writing", "pieces of writing"],
  cycle: ["catalytic cycle", "catalytic cycles"],
  shape: ["shape", "shapes"],
  orbital: ["orbital", "orbitals"],
  picture: ["picture", "pictures"],
  pdf: ["PDF", "PDFs"],
  slide: ["slide", "slides"],
  printFrame: ["print frame", "print frames"],
  set: ["set", "sets"],
  step: ["step", "steps"],
  conversation: ["conversation", "conversations"],
} as const;
export type ScopedKind = keyof typeof NAMES;

type Held = Pick<EditorState, "sel" | "sel3d" | "selArrows" | "selPluses" | "selCaptions" | "selTexts" | "selInks" | "selCycles" | "selShapes" | "selPictures" | "selPdfs" | "selSlides" | "selFlow" | "model"> &
  Partial<Pick<EditorState, "captions" | "selConversations" | "selPdfPage" | "slides" | "shapes" | "relations" | "selPushes">>;

/** How many of the slides selected are print frames (slides with a paper: presenting/printFrames), where the slides are known. */
const framesSelected = (st: Held): number => (st.slides ? st.slides.filter((s) => s.paper && st.selSlides.has(s.id)).length : 0);

/** How many of each kind are selected, in the order a first line says them. */
function counts(st: Held): [ScopedKind, number][] {
  const all: [ScopedKind, number][] = [
    ["atom", st.sel.atoms.size],
    ["bond", st.sel.bonds.size],
    ["molecule3d", st.sel3d.size],
    ["arrow", st.selArrows.size],
    ["plus", st.selPluses.size],
    ["caption", st.selCaptions.size],
    ["text", st.selTexts.size],
    ["ink", st.selInks.size],
    ["cycle", st.selCycles.size],
    ["shape", st.selShapes.size],
    // (those free on the page: one on an atom goes with it, as the arrows on the atoms do)
    ["orbital", st.relations && st.selPushes ? freeSelected({ relations: st.relations, selPushes: st.selPushes }).length : 0],
    ["picture", st.selPictures.size],
    // (a page of one spread, selected: its PDF, as Copy and Cut take it)
    ["pdf", st.selPdfs.size + (st.selPdfPage ? 1 : 0)],
    // (print frames named as what they are: slides with a paper)
    ["slide", st.selSlides.size - framesSelected(st)],
    ["printFrame", framesSelected(st)],
    ["set", st.selFlow.sets.size],
    ["step", st.selFlow.steps.size],
    ["conversation", st.selConversations?.size ?? 0],
  ];
  return all.filter(([, n]) => n > 0);
}

/**
 * The atom a selection of one atom alone, or of one bond - alone, or with its two atoms - is of (the bond's first): null for any other
 * selection. Turn over takes such a selection's whole structure (docs/EDITOR-2D.md, *Turn over*).
 */
export function oneAtomOrBond(st: Held): number | null {
  const kinds = counts(st).map(([k]) => k).join();
  const { atoms, bonds } = st.sel;
  if (kinds === "atom" && atoms.size === 1) return [...atoms][0];
  if (bonds.size !== 1 || !(kinds === "bond" || (kinds === "atom,bond" && atoms.size === 2))) return null;
  const b = st.model.bonds.find((x) => bonds.has(x.id));
  return b && [...atoms].every((a) => a === b.a || a === b.b) ? b.a : null;
}

/** Whether the atoms and bonds selected are each structure whole - every atom of it and every bond between them - and some are. */
export function wholeStructures(st: Pick<Held, "sel" | "model">): boolean {
  const { atoms, bonds } = st.sel;
  if (!atoms.size) return false;
  const next = new Map<number, number[]>();
  for (const b of st.model.bonds) {
    (next.get(b.a) ?? next.set(b.a, []).get(b.a)!).push(b.b);
    (next.get(b.b) ?? next.set(b.b, []).get(b.b)!).push(b.a);
  }
  const seen = new Set<number>();
  for (const start of atoms) {
    if (seen.has(start)) continue;
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const a = stack.pop()!;
      if (!atoms.has(a)) return false;
      for (const n of next.get(a) ?? []) {
        if (!seen.has(n)) {
          seen.add(n);
          stack.push(n);
        }
      }
    }
  }
  return st.model.bonds.every((b) => !atoms.has(b.a) || bonds.has(b.id));
}

/**
 * How many structures the selection holds whole, and nothing else but words belonging to one of them (utils/tiedCaptions) - as a
 * long press, or a box round them, selects them: 0 where it holds anything else, or part of a structure.
 */
export function structuresSelected(st: Held): number {
  const held = counts(st);
  if (!held.some(([k]) => k === "atom") || held.some(([k]) => k !== "atom" && k !== "bond" && k !== "caption")) return 0;
  if (!wholeStructures(st)) return 0;
  const words = new Map((st.captions ?? []).map((c) => [c.id, c]));
  for (const id of st.selCaptions) {
    const of = words.get(id)?.of;
    if (!of || !("atom" in of) || !st.sel.atoms.has(of.atom)) return 0;
  }
  // (each structure counted once: the atoms reached from one along the bonds)
  const next = new Map<number, number[]>();
  for (const b of st.model.bonds) {
    (next.get(b.a) ?? next.set(b.a, []).get(b.a)!).push(b.b);
    (next.get(b.b) ?? next.set(b.b, []).get(b.b)!).push(b.a);
  }
  const seen = new Set<number>();
  let n = 0;
  for (const start of st.sel.atoms) {
    if (seen.has(start)) continue;
    n++;
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      for (const x of next.get(stack.pop()!) ?? []) {
        if (!seen.has(x)) {
          seen.add(x);
          stack.push(x);
        }
      }
    }
  }
  return n;
}

/** The first line of whole structures' menu: "This structure", "3 structures". */
const structuresSaid = (n: number) => (n === 1 ? "This structure" : `${n} structures`);

/** The kinds whose menu, several of them selected, is the one thing's, acting on all of them: "3 atoms", "2 bonds", "2 arrows". */
const OWN_FOR_SEVERAL: readonly ScopedKind[] = ["atom", "bond", "arrow", "plus", "caption", "shape", "cycle"];

/** The selection holds atoms and bonds and nothing else. */
const atomsAndBonds = (held: [ScopedKind, number][]) => held.length === 2 && held.some(([k]) => k === "atom") && held.some(([k]) => k === "bond");

/** The menu's scope, right-clicked on `kind` `id` with the selection `st` holds. */
export function menuScope(st: Held, given: ScopedKind, id: number): MenuScope {
  // (a slide with a paper is a print frame, and named so)
  const kind: ScopedKind = given === "slide" && st.slides?.some((s) => s.id === id && s.paper) ? "printFrame" : given;
  // (words that are a compound's number - Number compounds writes them - said to be one: "This number", "2 numbers")
  const words = kind === "caption" && st.captions ? new Map(st.captions.map((c) => [c.id, c])) : null;
  const numbers = !!words?.get(id)?.number && [...st.selCaptions].every((c) => words!.get(c)?.number);
  // (shapes that are brackets, and no others: "These brackets", "2 pairs of brackets")
  const brackets = kind === "shape" && !!st.shapes?.some((s) => s.id === id && s.kind === "brackets") && st.shapes.every((s) => s.kind === "brackets" || !st.selShapes.has(s.id));
  const name = (k: ScopedKind, n: number): string =>
    k === "caption" && numbers ? (n === 1 ? "number" : "numbers") : k === "shape" && brackets ? (n === 1 ? "pair of brackets" : "pairs of brackets") : NAMES[k][n === 1 ? 0 : 1];
  const thing = brackets ? BRACKETS_SAID : `This ${name(kind, 1)}`;
  const held = counts(st);
  // (the selection is the one thing: it alone - a bond selected alone, its atoms not with it; a bond with its two atoms is "2 atoms, 1 bond")
  const alone = held.length === 1 && held[0][0] === kind && held[0][1] === 1 && (kind !== "bond" || st.sel.bonds.has(id));
  const said = (k: ScopedKind, n: number) => `${n} ${name(k, n)}`;
  const ofKind = said(kind, held.find(([k]) => k === kind)?.[1] ?? 1);
  if (alone) return { menu: "thing", thing, count: thing, more: false, ofKind, whole: false };
  const count = held.map(([k, n]) => said(k, n)).join(", ");
  const whole = (kind === "atom" || kind === "bond") && wholeStructures(st);
  // (an atom or a bond of whole structures, selected: their menu - "This structure", "3 structures")
  const structures = kind === "atom" || kind === "bond" ? structuresSelected(st) : 0;
  if (structures) return { menu: "structure", thing: structuresSaid(1), count: structuresSaid(structures), more: true, ofKind, whole };
  // (several of one kind - three atoms, two bonds, two arrows - and nothing else: the one thing's menu, acting on them all; atoms
  //  and bonds together, on one of them: theirs together)
  const menu: MenuOf =
    held.length === 1 && held[0][0] === kind && OWN_FOR_SEVERAL.includes(kind) ? "kind" : (kind === "atom" || kind === "bond") && atomsAndBonds(held) ? "parts" : "mixed";
  return { menu, thing, count: count || thing, more: true, ofKind, whole };
}

/**
 * The scope of the menu on the page beside a selection (docs/EDITOR-2D.md, *What a right-click gives*): whole structures', as
 * on one of them; the selection's, where it is of one kind or of atoms and bonds; the menu it gave before, where it is of other
 * kinds together. Null with none.
 */
export function pageScope(st: Held): MenuScope | null {
  const all = selectionCount(st);
  if (!all) return null;
  const structures = structuresSelected(st);
  if (structures) return { menu: "structure", thing: structuresSaid(1), count: structuresSaid(structures), more: true, ofKind: "", whole: true };
  // (more than one thing: "Slide around these"; one, "this")
  const held = counts(st);
  const more = held.reduce((n, [, k]) => n + k, 0) > 1;
  return { menu: held.length === 1 || atomsAndBonds(held) ? "selection" : "mixed", thing: all, count: all, more, ofKind: "", whole: false };
}

/**
 * The first line of the menu of a molecule in 3D right-clicked on an atom or a bond (PartMenu `parts3d`): the atoms and bonds
 * selected in it, said as the drawing's are - "This atom", "This bond", "2 atoms, 1 bond". The molecule's own rows in that
 * menu act on it alone, so nothing is said of it.
 */
export function partsScope(chosen: { atoms: readonly number[]; bonds: readonly number[] } | null): MenuScope {
  const held: [ScopedKind, number][] = ([["atom", chosen?.atoms.length ?? 0], ["bond", chosen?.bonds.length ?? 0]] as [ScopedKind, number][]).filter(([, n]) => n > 0);
  const kind: ScopedKind = held[0]?.[0] ?? "atom";
  const thing = `This ${NAMES[kind][0]}`;
  const said = (k: ScopedKind, n: number) => `${n} ${NAMES[k][n === 1 ? 0 : 1]}`;
  const ofKind = said(kind, held[0]?.[1] ?? 1);
  const alone = held.length === 1 && held[0][1] === 1;
  return { menu: "mixed", thing, count: alone || !held.length ? thing : held.map(([k, n]) => said(k, n)).join(", "), more: !alone && held.length > 0, ofKind, whole: false };
}

const BRACKETS_SAID = "These brackets";

/** The first line of the menu of a repeat unit's brackets, which act on them alone. */
export function unitScope(): MenuScope {
  return { menu: "thing", thing: BRACKETS_SAID, count: BRACKETS_SAID, more: false, ofKind: "1 pair of brackets", whole: false };
}

/**
 * The first line of the menu of a thing that is never selected - a conversation, right-clicked on its frame: that thing,
 * "This conversation". Its menu is its own.
 */
export function unselectedScope(name: string): MenuScope {
  const thing = `This ${name}`;
  return { menu: "thing", thing, count: thing, more: false, ofKind: `1 ${name}`, whole: false };
}

/** Whether a menu's kind is one a first line names (a selectable thing's). */
export function isScopedKind(kind: string): kind is ScopedKind {
  return kind in NAMES;
}

/** The selection counted by kind - "3 atoms, 1 shape" - for the page's menu with a selection; null with none. */
export function selectionCount(st: Held): string | null {
  const held = counts(st);
  return held.length ? held.map(([k, n]) => `${n} ${NAMES[k][n === 1 ? 0 : 1]}`).join(", ") : null;
}

/**
 * What a menu's own items reach: the selected things of its kind, the one right-clicked among them, where the menu is the
 * selection's; else that one alone (docs/EDITOR-2D.md, *Selecting*).
 */
export function reachedOf(menu: { selection: "none" | "elsewhere" | "here" }, selected: ReadonlySet<number>, id: number): number[] {
  return menu.selection === "here" && selected.has(id) ? [id, ...[...selected].filter((x) => x !== id)] : [id];
}
