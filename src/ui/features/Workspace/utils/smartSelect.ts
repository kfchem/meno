import type { EditorState } from "../store/types";
import type { SelectableKind } from "../store/slices/selectionSlice";
import { fragmentOf } from "../chem/cleanUp";
import { styleOf } from "../../../../lib/chem/style";
import { carriedByCycle, cycleThings } from "./cycles";
import { setMembers } from "../workflow/entries";
import { unseenSets } from "../workflow/onPage";
import { wiresIn } from "../workflow/parts";
import { inScope } from "../conversation/scope";
import { selectable } from "../conversation/selected";

/**
 * A long press takes the thing pressed with what belongs to it
 * (docs/EDITOR-2D.md, *A long press*): its group, by kind, from the page as
 * it is. Pure - the page and the selection in, a selection out - so that
 * every kind's hold follows the one rule (`smartSelection`).
 */

/** What a press was on: a thing of the page, by kind and id. */
export type HeldThing = { kind: SelectableKind; id: number };

/** A group of things on the page, by kind, each list ascending and once. */
export type Group = {
  atoms: number[];
  bonds: number[];
  molecules: number[];
  pictures: number[];
  texts: number[];
  pdfs: number[];
  captions: number[];
  arrows: number[];
  pluses: number[];
  shapes: number[];
  inks: number[];
  slides: number[];
  cycles: number[];
  sets: number[];
  steps: number[];
  wires: number[];
  conversations: number[];
  pushes: number[];
};

/** Where in a group each kind of thing pressed is. */
export const GROUP_KEY: Record<SelectableKind, keyof Group> = {
  atom: "atoms",
  bond: "bonds",
  molecule3d: "molecules",
  picture: "pictures",
  text: "texts",
  pdf: "pdfs",
  caption: "captions",
  arrow: "arrows",
  plus: "pluses",
  shape: "shapes",
  ink: "inks",
  slide: "slides",
  cycle: "cycles",
  set: "sets",
  step: "steps",
  wire: "wires",
  conversation: "conversations",
  push: "pushes",
};

/** A group without the thing pressed: what is lit for it where the thing lights itself as it is held. */
export function others(g: Group, p: HeldThing): Group {
  const k = GROUP_KEY[p.kind];
  return { ...g, [k]: g[k].filter((id) => id !== p.id) };
}

/** What of the page a group is found in. */
export type GroupPage = Pick<
  EditorState,
  "model" | "molecules3d" | "pictures" | "texts" | "pdfs" | "captions" | "arrows" | "pluses" | "shapes" | "inks" | "slides" | "cycles" | "sets" | "steps" | "wires" | "conversations" | "relations" | "docStyle"
>;

/** The selection, as a group is held against it and as a hold puts it. */
export type HeldSelection = Pick<
  EditorState,
  "sel" | "selAnchor" | "sel3d" | "chosen3d" | "selFlow" | "pdfSel" | "pdfBox" | "selPictures" | "selTexts" | "selCaptions" | "selPdfs" | "selSlides" | "selShapes" | "selArrows" | "selPluses" | "selInks" | "selCycles" | "selConversations" | "selPushes" | "selMarks"
>;

const NONE: Group = {
  atoms: [],
  bonds: [],
  molecules: [],
  pictures: [],
  texts: [],
  pdfs: [],
  captions: [],
  arrows: [],
  pluses: [],
  shapes: [],
  inks: [],
  slides: [],
  cycles: [],
  sets: [],
  steps: [],
  wires: [],
  conversations: [],
  pushes: [],
};

/** Groups put together, each kind's ids ascending and once. */
export function joined(...parts: Partial<Group>[]): Group {
  const out = { ...NONE };
  for (const k of Object.keys(NONE) as (keyof Group)[]) {
    const ids = new Set(parts.flatMap((p) => p[k] ?? []));
    out[k] = [...ids].sort((a, b) => a - b);
  }
  return out;
}

/** Whole structures by their atoms: the atoms, and every bond between two of them. */
export function structures(page: Pick<GroupPage, "model">, atoms: Iterable<number>): Pick<Group, "atoms" | "bonds"> {
  const ids = new Set(atoms);
  return { atoms: [...ids], bonds: page.model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)).map((b) => b.id) };
}

/** The structure an atom is of: every atom joined to it, however far along, and their bonds. */
const structureOf = (page: Pick<GroupPage, "model">, atom: number) => structures(page, fragmentOf(page.model, atom));

/** A catalytic cycle and what goes with it: the structures and words on its line, and the words at its arrows' far ends (utils/cycles `carriedByCycle`). */
function cycleGroup(page: GroupPage, id: number): Group | null {
  const c = page.cycles.find((x) => x.id === id);
  if (!c) return null;
  const on = carriedByCycle(c, cycleThings(page.model, page.captions, styleOf(page.docStyle), [c]));
  return joined({ cycles: [id], captions: on.captions }, structures(page, on.atoms));
}

/** A reaction arrow and every word over or under it. */
function arrowGroup(page: GroupPage, id: number): Group | null {
  if (!page.arrows.some((a) => a.id === id)) return null;
  return joined({ arrows: [id], captions: page.captions.filter((c) => c.arrow === id).map((c) => c.id) });
}

/**
 * The steps wired to a step, however far along, as a molecule's atoms are
 * to an atom, and the wires between them, as a molecule's bonds: a wire
 * runs from a set a step made (one of its exits) to the step it feeds. A
 * set the chemist drew joins no two steps - it is a thing of its own, which
 * its own hold takes, and its wires into the chain are not taken with it.
 * The sets a step made that are drawn nowhere go with it, as a box takes
 * them (workflow/parts `flowIn`); the wires, as a box takes them, each with
 * both its ends taken (workflow/parts `wiresIn`).
 */
function chainOf(page: GroupPage, id: number): Group | null {
  if (!page.steps.some((s) => s.id === id)) return null;
  const madeBy = new Map(page.sets.flatMap((b) => (b.made ? [[b.id, b.made.step] as const] : [])));
  const near = new Map<number, Set<number>>();
  const join = (a: number, b: number) => {
    if (a === b) return;
    near.set(a, (near.get(a) ?? new Set()).add(b));
    near.set(b, (near.get(b) ?? new Set()).add(a));
  };
  for (const w of page.wires) {
    const from = madeBy.get(w.from.set);
    if (from != null) join(from, w.to.step);
  }
  const steps = new Set([id]);
  const todo = [id];
  while (todo.length) {
    for (const n of near.get(todo.pop()!) ?? []) {
      if (steps.has(n)) continue;
      steps.add(n);
      todo.push(n);
    }
  }
  const unseen = unseenSets(page);
  const sets = page.sets.filter((b) => unseen.has(b.id) && b.made && steps.has(b.made.step)).map((b) => b.id);
  return joined({ steps: [...steps], sets, wires: wiresIn(page, { sets, steps }) });
}

/** A set and what it holds: its structures drawn, molecules in 3D and pictures (workflow/entries `setMembers`). */
function setGroup(page: GroupPage, id: number): Group | null {
  const set = page.sets.find((b) => b.id === id);
  if (!set) return null;
  const held = setMembers(page, set);
  return joined({ sets: [id], molecules: held.molecules, pictures: held.pictures }, structures(page, held.structures.flat()));
}

/** A conversation and what lies inside its frame - what it sees (conversation/scope `inScope`): the words over an arrow with their arrow. */
function conversationGroup(page: GroupPage, id: number): Group | null {
  const c = page.conversations.find((x) => x.id === id);
  if (!c || !selectable(c)) return null;
  const seen = inScope(page, { frame: { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 } });
  const arrows = new Set(seen.arrow);
  return joined(
    {
      conversations: [id],
      molecules: seen.molecule,
      pictures: seen.picture,
      texts: seen.text,
      pdfs: seen.pdf,
      arrows: seen.arrow,
      pluses: seen.plus,
      captions: [...seen.caption, ...page.captions.filter((w) => w.arrow != null && arrows.has(w.arrow)).map((w) => w.id)],
      sets: seen.set,
      steps: seen.step,
      // (its orbitals on no atom or bond: the others go with their structures)
      pushes: seen.orbitals,
    },
    structures(page, [...seen.structureAtoms.values()].flat()),
  );
}

/** Words, with what they belong to: an arrow and all its words, a structure or a molecule in 3D, or a cycle and what goes with it; free, themselves. */
function wordsGroup(page: GroupPage, id: number): Group | null {
  const w = page.captions.find((c) => c.id === id);
  if (!w) return null;
  const self = joined({ captions: [id] });
  if (w.arrow != null) return arrowGroup(page, w.arrow) ?? self;
  const of = w.of;
  if (of && "atom" in of) return page.model.atoms.some((a) => a.id === of.atom) ? joined(self, structureOf(page, of.atom)) : self;
  if (of && "molecule" in of) return page.molecules3d.some((x) => x.id === of.molecule) ? joined(self, { molecules: [of.molecule] }) : self;
  if (w.branch) {
    const cycle = cycleGroup(page, w.branch.cycle);
    return cycle ? joined(cycle, self) : self;
  }
  return self;
}

/** A thing alone, where it is on the page. */
function alone(there: boolean, part: Partial<Group>): Group | null {
  return there ? joined(part) : null;
}

/**
 * What a long press on a thing takes (docs/EDITOR-2D.md, *A long press*):
 * an atom or a bond, its structure; a reaction arrow, it and its words;
 * words, with what they belong to; a catalytic cycle, it and what goes with
 * it; a set, it and what it holds; a step, it and every step wired to it
 * with the wires between them; a conversation, it and what lies inside its
 * frame; anything else - an electron-pushing arrow and a wire among them -
 * itself.
 * None where the thing is not on the page.
 */
export function groupOf(page: GroupPage, p: HeldThing): Group | null {
  switch (p.kind) {
    case "atom":
      return page.model.atoms.some((a) => a.id === p.id) ? joined(structureOf(page, p.id)) : null;
    case "bond": {
      const b = page.model.bonds.find((x) => x.id === p.id);
      return b ? joined(structureOf(page, b.a)) : null;
    }
    case "arrow":
      return arrowGroup(page, p.id);
    case "caption":
      return wordsGroup(page, p.id);
    case "cycle":
      return cycleGroup(page, p.id);
    case "set":
      return setGroup(page, p.id);
    case "step":
      return chainOf(page, p.id);
    case "conversation":
      return conversationGroup(page, p.id);
    case "molecule3d":
      return alone(page.molecules3d.some((m) => m.id === p.id), { molecules: [p.id] });
    case "plus":
      return alone(page.pluses.some((x) => x.id === p.id), { pluses: [p.id] });
    case "picture":
      return alone(page.pictures.some((x) => x.id === p.id), { pictures: [p.id] });
    case "text":
      return alone(page.texts.some((x) => x.id === p.id && x.at), { texts: [p.id] });
    case "pdf":
      return alone(page.pdfs.some((x) => x.id === p.id), { pdfs: [p.id] });
    case "shape":
      return alone(page.shapes.some((x) => x.id === p.id), { shapes: [p.id] });
    case "ink":
      return alone(page.inks.some((x) => x.id === p.id), { inks: [p.id] });
    case "slide":
      return alone(page.slides.some((x) => x.id === p.id), { slides: [p.id] });
    case "push":
      return alone(page.relations.some((r) => r.id === p.id), { pushes: [p.id] });
    case "wire":
      return alone(page.wires.some((w) => w.id === p.id), { wires: [p.id] });
  }
}

const NO_IDS: ReadonlySet<number> = new Set();

/** Each kind of a group, with what of the selection holds it. */
const HELD_BY: [keyof Group, (s: HeldSelection) => ReadonlySet<number>][] = [
  ["atoms", (s) => s.sel.atoms],
  ["bonds", (s) => s.sel.bonds],
  ["molecules", (s) => s.sel3d],
  ["pictures", (s) => s.selPictures],
  ["texts", (s) => s.selTexts],
  ["pdfs", (s) => s.selPdfs],
  ["captions", (s) => s.selCaptions],
  ["arrows", (s) => s.selArrows],
  ["pluses", (s) => s.selPluses],
  ["shapes", (s) => s.selShapes],
  ["inks", (s) => s.selInks],
  ["slides", (s) => s.selSlides],
  ["cycles", (s) => s.selCycles],
  ["sets", (s) => s.selFlow.sets],
  ["steps", (s) => s.selFlow.steps],
  ["wires", (s) => s.selFlow.wires ?? NO_IDS],
  ["conversations", (s) => s.selConversations],
  ["pushes", (s) => s.selPushes],
];

/** Whether every thing of a group is selected itself - not only carried by a move, as a structure's arrows are. */
export function whollySelected(s: HeldSelection, g: Group): boolean {
  return HELD_BY.every(([k, held]) => g[k].every((id) => held(s).has(id)));
}

/** A group as the selection: it alone, everything else let go. */
export function groupSelection(g: Group, anchor: number | null): HeldSelection {
  return {
    sel: { atoms: new Set(g.atoms), bonds: new Set(g.bonds) },
    selAnchor: anchor,
    sel3d: new Set(g.molecules),
    chosen3d: null,
    selFlow: { sets: new Set(g.sets), steps: new Set(g.steps), wires: new Set(g.wires) },
    pdfSel: null,
    pdfBox: null,
    selPictures: new Set(g.pictures),
    selTexts: new Set(g.texts),
    selCaptions: new Set(g.captions),
    selPdfs: new Set(g.pdfs),
    selSlides: new Set(g.slides),
    selShapes: new Set(g.shapes),
    selArrows: new Set(g.arrows),
    selPluses: new Set(g.pluses),
    selInks: new Set(g.inks),
    selCycles: new Set(g.cycles),
    selConversations: new Set(g.conversations),
    selPushes: new Set(g.pushes),
    // (a mark is never in a group: one selected is let go with the rest)
    selMarks: new Set(),
  };
}

/** Where a Shift+click's path starts after a hold: the atom held, a bond's first atom, the atom words belong to - else none. */
function anchorOf(page: GroupPage, p: HeldThing): number | null {
  if (p.kind === "atom") return p.id;
  if (p.kind === "bond") return page.model.bonds.find((b) => b.id === p.id)?.a ?? null;
  if (p.kind === "caption") {
    const of = page.captions.find((c) => c.id === p.id)?.of;
    return of && "atom" in of ? of.atom : null;
  }
  return null;
}

/**
 * The selection a long press on `p` leaves (docs/EDITOR-2D.md, *A long
 * press*): its group already wholly selected, the selection as it is - null,
 * kept, and taken hold of; else the group alone, whatever else was selected
 * let go. Null too where the thing is no longer on the page.
 */
export function smartSelection(st: GroupPage & HeldSelection, p: HeldThing): HeldSelection | null {
  const g = groupOf(st, p);
  if (!g || whollySelected(st, g)) return null;
  return groupSelection(g, anchorOf(st, p));
}
