/**
 * Things on the page lined up with each other from the right-click menu (docs/EDITOR-2D.md, *Lining up*): what of the selection counts
 * as one thing, the box each goes by, and how far each goes. Nothing is changed here: ./lineUpMove puts them.
 */
import type { EditorState, Model } from "../store/types";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { isBox } from "../../../../lib/chem/shapes";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { structuresOf } from "../workflow/entries";
import type { Box } from "./extent";
import { selectionCarried } from "./dragSelection";
import { around, movedBox, noneSelected } from "./guiding";
import { atomsTaken } from "./selection";
import { hiddenInStacks } from "./stacks";
import { laidWith } from "./superposition3d";
import { freeSelected } from "./orbitals";

type Pt = { x: number; y: number };

/** The ways things line up, in the order the menu has them: an edge or the middles, across and then up and down; and equal gaps, either way. */
export const LINE_UP_WAYS = ["left", "centre", "right", "top", "middle", "bottom", "across", "down"] as const;
export type LineUpWay = (typeof LINE_UP_WAYS)[number];

/** What is lined up as one: `box`, what its edges and middle are; `room`, all it takes on the page, its words too - what gaps are between. */
export type Lined = { box: Box; room: Box };

/** The least gap things are given where there is no room between the first and the last for equal ones: a bond's length. */
export const LEAST_GAP = NOMINAL_BOND_LENGTH;
/** Nearer than this to where it would go, a thing is there: a hundredth of a pixel or so, what sums in another order differ by. */
const THERE = 1e-4;

const middle = (a: number, b: number) => (a + b) / 2;

/**
 * How far each of `things` goes to be lined up `way`. An edge: to the outermost one's, which stays; the middles: to the middle of the
 * box round them all; equal gaps: the two ends of the row stay, the rest between them in the order of their middles - or, no room for
 * them there, `LEAST_GAP` apart about the same middle. `within`: what they all lie on, whose edges and middle they go to; gaps are
 * between the things themselves.
 */
export function linedUp(things: readonly Lined[], way: LineUpWay, within?: Box): Pt[] {
  const all = within ?? around(things.map((t) => t.box));
  if (!all) return [];
  if (way === "across" || way === "down") return evenGaps(things, way);
  return things.map(({ box: b }) => {
    switch (way) {
      case "left":
        return { x: all.x0 - b.x0, y: 0 };
      case "centre":
        return { x: middle(all.x0, all.x1) - middle(b.x0, b.x1), y: 0 };
      case "right":
        return { x: all.x1 - b.x1, y: 0 };
      case "top":
        return { x: 0, y: all.y1 - b.y1 };
      case "middle":
        return { x: 0, y: middle(all.y0, all.y1) - middle(b.y0, b.y1) };
      case "bottom":
        return { x: 0, y: all.y0 - b.y0 };
    }
  });
}

/** Equal gaps between `things`, across or up and down (`linedUp`): none moved with fewer than three. */
function evenGaps(things: readonly Lined[], way: "across" | "down"): Pt[] {
  const spans = things.map(({ room: r }, i) => (way === "across" ? { i, from: r.x0, to: r.x1 } : { i, from: r.y0, to: r.y1 }));
  const by = things.map(() => ({ x: 0, y: 0 }));
  if (spans.length < 3) return by;
  const from = Math.min(...spans.map((s) => s.from));
  const to = Math.max(...spans.map((s) => s.to));
  const full = spans.reduce((n, s) => n + s.to - s.from, 0);
  const even = (to - from - full) / (spans.length - 1);
  const gap = even < 0 ? LEAST_GAP : even;
  let at = even < 0 ? middle(from, to) - (full + gap * (spans.length - 1)) / 2 : from;
  for (const s of [...spans].sort((a, b) => a.from + a.to - b.from - b.to || a.i - b.i)) {
    by[s.i] = way === "across" ? { x: at - s.from, y: 0 } : { x: 0, y: at - s.from };
    at += s.to - s.from + gap;
  }
  return by;
}

/** One thing of the selection: the page as if it alone were selected (`only`), with what goes with it; its box and its room; and whether others may lie on it. */
type Thing = Lined & { only: EditorState; ground: boolean };

const ids = (xs: Iterable<number>) => new Set(xs);

/** The drawing taken apart into `structures`: each its atoms and the bonds among them. */
function apart(model: Model, structures: readonly number[][]): Model[] {
  const of = new Map(structures.flatMap((s, i) => s.map((id) => [id, i] as const)));
  const out: Model[] = structures.map(() => ({ ...model, atoms: [], bonds: [] }));
  for (const a of model.atoms) if (of.has(a.id)) out[of.get(a.id)!].atoms.push(a);
  for (const b of model.bonds) if (of.has(b.a) && of.get(b.a) === of.get(b.b)) out[of.get(b.a)!].bonds.push(b);
  return out;
}

/**
 * The selection as things that are each moved whole, in no order that counts. What a drag of the selection moves, each once: a
 * structure with its words, an arrow with its words where they are selected too, a set with what it holds, a catalytic cycle with what
 * lies on it, a Repeat with the steps selected in it, a stack of molecules. None, where part of a structure is selected: lining up
 * changes no drawing.
 */
export function thingsSelected(st: EditorState, style: DrawingStyle): Thing[] {
  const taken = atomsTaken(st.model, st.sel);
  const structures = structuresOf(st.model, true).filter((s) => s.some((id) => taken.has(id)));
  if (structures.some((s) => !s.every((id) => taken.has(id)))) return [];
  const carried = selectionCarried(st);
  const none: EditorState = { ...noneSelected(st), selFlow: { sets: ids([]), steps: ids([]) } };
  const things: Thing[] = [];
  // (what the things found so far carry: each counted once, with the first that has it)
  const gone = { atoms: ids([]), molecules3d: ids([]), pictures: ids([]), arrows: ids([]), pluses: ids([]), captions: ids([]), sets: ids([]), steps: ids([]) };
  const free = <T extends { id: number }>(xs: readonly T[], of: ReadonlySet<number>) => xs.filter((x) => !of.has(x.id));
  /** A thing, `part` of the page selected: its box is `drawn`'s - `part`'s, where none is said - and its room that and all it carries. */
  const add = (part: Partial<EditorState>, more: { ground?: boolean; drawn?: Partial<EditorState>; room?: (of: ReturnType<typeof selectionCarried>) => Partial<EditorState> } = {}) => {
    const page: EditorState = { ...none, arrows: free(st.arrows, gone.arrows), pluses: free(st.pluses, gone.pluses), captions: free(st.captions, gone.captions) };
    const only: EditorState = { ...page, ...part };
    const box = movedBox({ ...only, ...more.drawn }, style);
    if (!box) return;
    const with_ = selectionCarried(only);
    const room = more.room ? around([box, movedBox({ ...page, ...more.room(with_) }, style) ?? box])! : (movedBox(only, style) ?? box);
    things.push({ only, box, room, ground: !!more.ground });
    for (const id of with_.atoms) gone.atoms.add(id);
    for (const id of with_.molecules3d) gone.molecules3d.add(id);
    for (const id of with_.pictures) gone.pictures.add(id);
    for (const a of with_.arrows) gone.arrows.add(a.id);
    for (const p of with_.pluses) gone.pluses.add(p.id);
    for (const c of with_.words) gone.captions.add(c.id);
    for (const id of only.selFlow.sets) gone.sets.add(id);
    for (const id of only.selFlow.steps) gone.steps.add(id);
  };
  const steps = st.steps.filter((s) => st.selFlow.steps.has(s.id));
  for (const s of steps) {
    if (s.kind !== "repeat" || gone.steps.has(s.id)) continue;
    const held = (s.holds ?? []).filter((id) => st.selFlow.steps.has(id));
    const made = st.sets.filter((b) => st.selFlow.sets.has(b.id) && b.made && s.holds?.includes(b.made.step));
    add({ selFlow: { steps: ids([s.id, ...held]), sets: ids(made.map((b) => b.id)) } });
  }
  for (const b of st.sets) if (st.selFlow.sets.has(b.id) && !gone.sets.has(b.id)) add({ selFlow: { steps: ids([]), sets: ids([b.id]) } });
  for (const c of st.cycles)
    if (st.selCycles.has(c.id)) add({ selCycles: ids([c.id]) }, { room: (of) => ({ sel: { atoms: of.atoms, bonds: ids([]) }, selCaptions: ids(of.words.map((w) => w.id)) }) });
  // (a structure's edges and middle are its drawing's: its words, under it, move no edge - but take room. Each by a page with no other
  //  drawing on it, which says the same of it: hundreds are gone through as the menu opens)
  const models = apart(st.model, structures);
  structures.forEach((s, i) => {
    if (s.some((id) => gone.atoms.has(id))) return;
    const model = models[i];
    add({ model, sel: { atoms: ids(s), bonds: ids(model.bonds.map((b) => b.id)) } }, { drawn: { arrows: [], pluses: [], captions: [] } });
  });
  const hidden = hiddenInStacks(st.molecules3d, st.stacksShown);
  for (const m of st.molecules3d) {
    if (!st.sel3d.has(m.id) || gone.molecules3d.has(m.id)) continue;
    // (a stack, all in one place, is one thing: as large as the one of it seen; and so is a superposition, all of it seen)
    const stack = m.stack && !m.stack.spread ? m.stack.id : null;
    const members = m.superposed ? laidWith(st.molecules3d, m) : stack == null ? [m] : st.molecules3d.filter((x) => st.sel3d.has(x.id) && x.stack?.id === stack);
    const seen = members.filter((x) => !hidden.has(x.id));
    const words = st.captions.filter((c) => c.of && "molecule" in c.of && members.some((x) => x.id === (c.of as { molecule: number }).molecule));
    const drawn = { sel3d: ids((seen.length ? seen : members).map((x) => x.id)) };
    add(
      { sel3d: ids(members.map((x) => x.id)), selCaptions: ids(words.filter((c) => st.selCaptions.has(c.id)).map((c) => c.id)) },
      { drawn: { ...drawn, selCaptions: ids([]) }, room: () => ({ ...drawn, selCaptions: ids(words.map((c) => c.id)) }) },
    );
  }
  // (an arrow's line; its words with it only where they are selected themselves - an arrow and its words are two things)
  const over = new Map(st.captions.flatMap((c) => (c.arrow != null ? [[c.id, c.arrow] as const] : [])));
  for (const a of carried.arrows)
    if (!gone.arrows.has(a.id)) add({ selArrows: ids([a.id]), selCaptions: ids(free(carried.words, gone.captions).filter((w) => over.get(w.id) === a.id).map((w) => w.id)) }, { drawn: { selCaptions: ids([]) } });
  for (const p of carried.pluses) if (!gone.pluses.has(p.id)) add({ selPluses: ids([p.id]) });
  for (const w of carried.words) if (!gone.captions.has(w.id)) add({ selCaptions: ids([w.id]) });
  for (const p of st.pictures) if (st.selPictures.has(p.id) && !gone.pictures.has(p.id)) add({ selPictures: ids([p.id]) }, { ground: true });
  for (const t of st.texts) if (st.selTexts.has(t.id)) add({ selTexts: ids([t.id]) }, { ground: true });
  for (const p of st.pdfs) if (st.selPdfs.has(p.id)) add({ selPdfs: ids([p.id]) }, { ground: true });
  if (st.selPdfPage) add({ selPdfPage: st.selPdfPage }, { ground: true });
  for (const s of st.slides) if (st.selSlides.has(s.id)) add({ selSlides: ids([s.id]) }, { ground: true });
  for (const s of st.shapes) if (st.selShapes.has(s.id)) add({ selShapes: ids([s.id]) }, { ground: isBox(s.kind) });
  for (const r of freeSelected(st)) add({ selPushes: ids([r.id]) });
  for (const k of st.inks) if (st.selInks.has(k.id)) add({ selInks: ids([k.id]) });
  for (const s of steps) if (!gone.steps.has(s.id)) add({ selFlow: { steps: ids([s.id]), sets: ids([]) } });
  for (const c of st.conversations) if (st.selConversations.has(c.id) && !c.wholePage) add({ selConversations: ids([c.id]) }, { ground: true });
  return things;
}

const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
/** Whether `t` lies wholly on `g`: something others may lie on, larger than it. */
const liesOn = (t: Thing, g: Thing) =>
  g.ground && g !== t && area(g.box) > area(t.box) && t.box.x0 >= g.box.x0 - THERE && t.box.x1 <= g.box.x1 + THERE && t.box.y0 >= g.box.y0 - THERE && t.box.y1 <= g.box.y1 + THERE;

/** Things by what they lie on: those that lie on no other, each with what lies on it. */
function grounded(things: readonly Thing[]): Thing[][] {
  const outer = things.filter((t) => !things.some((g) => liesOn(t, g)));
  const on = new Map(outer.map((t) => [t, [t]]));
  for (const t of things) {
    if (on.has(t)) continue;
    // (on two that overlap: with the smaller)
    const g = outer.filter((o) => liesOn(t, o)).sort((a, b) => area(a.box) - area(b.box))[0];
    on.get(g)!.push(t);
  }
  return [...on.values()];
}

/** What of the page and its selection says how it is lined up: another, and it is found again (`lineUpOf`). */
export const LINED_UP_BY = [
  "model", "sel", "docStyle", "captions", "selCaptions", "arrows", "selArrows", "pluses", "selPluses", "molecules3d", "sel3d", "stacksShown", "pictures", "selPictures", "texts", "selTexts",
  "pdfs", "selPdfs", "selPdfPage", "slides", "selSlides", "shapes", "selShapes", "inks", "selInks", "cycles", "selCycles", "relations", "selPushes", "sets", "steps", "selFlow", "conversations", "selConversations",
] as const satisfies readonly (keyof EditorState)[];

/** The selection as it can be lined up: the ways there are, whether each holds already, and how far what goes together goes for one. */
export type LineUp = {
  ways: { way: LineUpWay; on: boolean }[];
  by: (way: LineUpWay) => { only: EditorState; by: Pt }[];
};

/**
 * How the selection of `st` can be lined up - null where there are not two things to line up. What lies on a slide, a print frame, a
 * conversation, a box, a picture, a PDF or a text's sheet selected with it goes with that; where all of it lies on one, that one stays,
 * and what lies on it is lined up in it: a structure on the middle of its slide, or of the box round it.
 */
export function lineUpOf(st: EditorState, style: DrawingStyle): LineUp | null {
  const things = thingsSelected(st, style);
  if (things.length < 2) return null;
  let groups = grounded(things);
  let within: Box | undefined;
  if (groups.length === 1) {
    const ground = groups[0][0];
    within = ground.box;
    groups = grounded(things.filter((t) => t !== ground));
  }
  const lined = groups.map(([t]) => t);
  const shifts = (way: LineUpWay) => linedUp(lined, way, within);
  const there = (way: LineUpWay) => shifts(way).every((d) => Math.abs(d.x) <= THERE && Math.abs(d.y) <= THERE);
  const ways = LINE_UP_WAYS.filter((w) => (w !== "across" && w !== "down") || lined.length > 2);
  return {
    ways: ways.map((way) => ({ way, on: there(way) })),
    by: (way) => {
      const to = shifts(way);
      return groups.flatMap((g, i) => g.map((t) => ({ only: t.only, by: to[i] })));
    },
  };
}
