/**
 * The things a slide's steps name, on the page (docs/PRESENTING.md, *Steps*): those selected, as a step names them, and the slides
 * they lie on; what a step names, as the selection; and where each lies, for the numbers by them (./stepMarks). Pure: it reads a
 * page and its selection, and changes nothing.
 */
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { labelFont } from "../../../../lib/chem/labelFonts";
import type { LayoutOptions } from "../../../../lib/chem/layout2d";
import { refAtoms } from "../../../../lib/chem/reference";
import { isFree } from "../../../../lib/chem/relation";
import type { EditorState, Slide, SlideStep, Thing, ThingKind } from "../store/types";
import { editorLayoutOptions } from "../layoutOptions";
import { arrowsAsLaid, wordsAsLaid, type Laid } from "../utils/arrowWords";
import { selectedBox, type Box } from "../utils/extent";
import { noneSelected } from "../utils/guiding";
import { freeOrbitalBox } from "../utils/orbitals";
import { refPageOf } from "../utils/relations";
import { joined, structures, type Group, type GroupPage } from "../utils/smartSelect";
import { atomsTaken } from "../utils/selection";
import { talkOf } from "./printFrames";
import { eachOnce, structureNames, thingsNamed } from "./slideSteps";
import { boxOf, slideInView } from "./slides";
import { oneSeenFor, seenFor } from "./stepsOnStacks";

/** Each kind of thing a step names, by the selection that holds it, its place in a group, and which of it is lit under the pointer. */
const SELECTED: Record<ThingKind, { sel: (st: EditorState) => ReadonlySet<number>; group: keyof Group; lit: (st: EditorState) => number | null }> = {
  molecule: { sel: (st) => st.sel3d, group: "molecules", lit: (st) => st.hovered3d?.id ?? null },
  picture: { sel: (st) => st.selPictures, group: "pictures", lit: (st) => st.hoveredPicture },
  pdf: { sel: (st) => st.selPdfs, group: "pdfs", lit: (st) => st.hoveredPdf },
  text: { sel: (st) => st.selTexts, group: "texts", lit: (st) => st.hoveredText },
  arrow: { sel: (st) => st.selArrows, group: "arrows", lit: (st) => st.hoveredArrow },
  plus: { sel: (st) => st.selPluses, group: "pluses", lit: (st) => st.hoveredPlus },
  caption: { sel: (st) => st.selCaptions, group: "captions", lit: (st) => st.hoveredCaption },
  shape: { sel: (st) => st.selShapes, group: "shapes", lit: (st) => st.hoveredShape },
  ink: { sel: (st) => st.selInks, group: "inks", lit: (st) => st.hoveredInk },
  cycle: { sel: (st) => st.selCycles, group: "cycles", lit: (st) => st.hoveredCycle },
  relation: { sel: (st) => st.selPushes, group: "pushes", lit: (st) => st.hoveredPush },
};

/** The structures any atom or bond of which is selected, by their lowest atoms. */
function structuresTaken(st: Pick<EditorState, "model" | "sel">): Set<number> {
  const taken = atomsTaken(st.model, st.sel);
  if (!taken.size) return taken;
  const names = structureNames(st.model);
  return new Set([...taken].flatMap((id) => names.get(id) ?? []));
}

/**
 * What is selected, as a step names it: each structure any atom or bond of which is, by its lowest atom; and each other thing a step
 * can name. Slides, a workflow's parts and conversations' cards are in no step.
 */
export function thingsSelected(st: EditorState): Thing[] {
  const drawn = [...structuresTaken(st)].sort((a, b) => a - b).map((structure): Thing => ({ structure }));
  return [...drawn, ...(Object.keys(SELECTED) as ThingKind[]).flatMap((thing) => [...SELECTED[thing].sel(st)].sort((a, b) => a - b).map((id): Thing => ({ thing, id })))];
}

/** Whether anything a step can name is selected: asked at each change of the selection. */
export const anyThingSelected = (st: EditorState): boolean => st.sel.atoms.size > 0 || st.sel.bonds.size > 0 || Object.values(SELECTED).some((k) => k.sel(st).size > 0);

/** Each kind of thing a step names but the arrows between atoms, which lie over the structures they are of, as the page has them. */
export const ON_PAGE: Record<Exclude<ThingKind, "relation">, (st: EditorState) => readonly { id: number }[]> = {
  molecule: (st) => st.molecules3d,
  picture: (st) => st.pictures,
  pdf: (st) => st.pdfs,
  text: (st) => st.texts,
  arrow: (st) => st.arrows,
  plus: (st) => st.pluses,
  caption: (st) => st.captions,
  shape: (st) => st.shapes,
  ink: (st) => st.inks,
  cycle: (st) => st.cycles,
};

/** Everything on the page a step could name, but the arrows between atoms. */
export const thingsOnPage = (st: EditorState): Thing[] => [
  ...[...partsOf(st.model).keys()].map((structure): Thing => ({ structure })),
  ...(Object.keys(ON_PAGE) as (keyof typeof ON_PAGE)[]).flatMap((thing) => ON_PAGE[thing](st).map(({ id }): Thing => ({ thing, id }))),
];

/** What a step names, as a group: each structure whole. */
export function groupOfThings(page: Pick<GroupPage, "model">, things: readonly Thing[]): Group {
  const names = structureNames(page.model);
  const named = new Set(things.flatMap((t) => ("structure" in t ? (names.get(t.structure) ?? []) : [])));
  const atoms = named.size ? [...names].flatMap(([id, name]) => (named.has(name) ? [id] : [])) : [];
  return joined(structures(page, atoms), ...things.flatMap((t) => ("thing" in t ? [{ [SELECTED[t.thing].group]: [t.id] }] : [])));
}

type Part = Pick<EditorState["model"], "atoms" | "bonds">;
const parted = new WeakMap<object, Map<number, Part>>();

/** The atoms and bonds of each structure of a drawing, by its lowest atom: worked out once for each state of the drawing. */
export function partsOf(model: EditorState["model"]): Map<number, Part> {
  const had = parted.get(model);
  if (had) return had;
  const names = structureNames(model);
  const parts = new Map<number, Part>();
  for (const a of model.atoms) {
    const name = names.get(a.id)!;
    const part = parts.get(name);
    if (part) part.atoms.push(a);
    else parts.set(name, { atoms: [a], bonds: [] });
  }
  // (a hydrogen bond from one structure to another is neither's)
  for (const b of model.bonds) if (names.get(b.a) === names.get(b.b)) parts.get(names.get(b.a)!)?.bonds.push(b);
  parted.set(model, parts);
  return parts;
}

/** The style's layout options, the same object while the style and the letters to be had are: words laid with them are laid once a page. */
const optsOf = (style: DrawingStyle): LayoutOptions => {
  const font = labelFont(undefined);
  const had = optsHad.get(style);
  if (had?.font === font) return had.opts;
  const opts = editorLayoutOptions(style);
  optsHad.set(style, { font, opts });
  return opts;
};
const optsHad = new WeakMap<DrawingStyle, { font: unknown; opts: LayoutOptions }>();

const boxes = new WeakMap<object, { of: readonly unknown[]; box: Box | null }>();

/**
 * The box of what `thing` is, worked out (`work`) again only once something of it - `parts` -, the style or the letters to be had are
 * other than they were: a page of many things is asked for all of them at each move of one, and letters take the time.
 */
function boxKept(thing: object, parts: readonly unknown[], style: DrawingStyle, work: () => Box | null): Box | null {
  // (a typeface come since: `labelFont` is another)
  const of = [thing, style, labelFont(undefined), ...parts];
  const had = boxes.get(thing);
  if (had && had.of.length === of.length && of.every((x, i) => x === had.of[i])) return had.box;
  const box = work();
  boxes.set(thing, { of, box });
  return box;
}

/** The box round a structure: its atoms and bonds, with its labels. */
function boxOfStructure(st: EditorState, atom: number, style: DrawingStyle): Box | null {
  const part = partsOf(st.model).get(structureNames(st.model).get(atom) ?? -1);
  if (!part) return null;
  return boxKept(part.atoms[0], [part.atoms.length, ...part.atoms, ...part.bonds], style, () => {
    const sel = { atoms: new Set(part.atoms.map((a) => a.id)), bonds: new Set<number>() };
    // (alone on the page: an arrow, a "+" or words that lie among its atoms are not the structure)
    return selectedBox({ ...noneSelected(st), model: { ...st.model, ...part }, sel, arrows: [], pluses: [], captions: [] }, style);
  });
}

/** The box round a thing as it is drawn, or null where it is not on the page: a structure's its drawing alone, without the words under it. */
export function boxOfThing(st: EditorState, t: Thing, style: DrawingStyle = styleOf(st.docStyle)): Box | null {
  if ("structure" in t) return boxOfStructure(st, t.structure, style);
  if (t.thing === "relation") {
    // (an arrow or an orbital on the atoms: round the atoms it is drawn on - an orbital free on the page, round its lobes)
    const r = st.relations.find((x) => x.id === t.id);
    if (r && isFree(r)) return freeOrbitalBox(r);
    const ends = new Set(r?.ends.flatMap((e) => refAtoms(e, refPageOf(st.model)) ?? []));
    const at = st.model.atoms.filter((a) => ends.has(a.id));
    return at.length ? { x0: Math.min(...at.map((a) => a.x)), y0: Math.min(...at.map((a) => a.y)), x1: Math.max(...at.map((a) => a.x)), y1: Math.max(...at.map((a) => a.y)) } : null;
  }
  const g = groupOfThings(st, [t]);
  const arrow = t.thing === "arrow" ? arrowsAsLaid(st, optsOf(style)).find((x) => x.id === t.id) : undefined;
  const caption = t.thing === "caption" ? st.captions.find((x) => x.id === t.id) : undefined;
  // (words over an arrow in the lines they lie in there, by all that is on the page)
  const words: Laid | undefined = caption && (caption.arrow != null || caption.stands) ? (wordsAsLaid(st, optsOf(style)).find((c) => c.id === caption.id) ?? caption) : caption;
  const work = () =>
    selectedBox(
      {
        ...noneSelected(st),
        sel3d: new Set(g.molecules),
        selPictures: new Set(g.pictures),
        selPdfs: new Set(g.pdfs),
        selTexts: new Set(g.texts),
        selShapes: new Set(g.shapes),
        selInks: new Set(g.inks),
        selCycles: new Set(g.cycles),
        selArrows: new Set(g.arrows),
        selPluses: new Set(g.pluses),
        selCaptions: new Set(g.captions),
        arrows: arrow ? [arrow] : [],
        pluses: st.pluses.filter((p) => g.pluses.includes(p.id)),
        captions: words ? [words] : [],
      },
      style,
    );
  const lettered = arrow ?? caption;
  if (lettered) return boxKept(lettered, words?.breaks ? [words.x, words.y, String(words.breaks), words.apart?.over, words.apart?.x, words.apart?.y] : [], style, work);
  // (a molecule as it is turned and shown: all its atoms are asked for)
  const solid = t.thing === "molecule" ? st.molecules3d.find((x) => x.id === t.id) : undefined;
  return solid ? boxKept(solid, [st.turns3d[solid.id], st.frames3d[solid.id], st.docStyle3d], style, work) : work();
}

export const middle = (b: Box): { x: number; y: number } => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
const holdsPoint = (s: Pick<Slide, "x" | "y" | "w" | "h">, p: { x: number; y: number }): boolean => {
  const b = boxOf(s);
  return p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
};

/** Whether a thing lies on a slide: its middle in it. */
export function liesIn(st: EditorState, t: Thing, slide: Pick<Slide, "x" | "y" | "w" | "h">): boolean {
  const box = boxOfThing(st, t);
  return !!box && holdsPoint(slide, middle(box));
}

/**
 * The slide of the talk a thing lies on - its middle in it: of several, one within another, the one most nearly what is seen (`view`),
 * or, that not known, the smallest. None where it lies on no slide.
 */
export function slideUnder(slides: readonly Slide[], box: Box, view: Box | null): Slide | null {
  const under = talkOf(slides).filter((s) => holdsPoint(s, middle(box)));
  if (under.length < 2) return under[0] ?? null;
  return view ? under[Math.max(0, slideInView(under, view))] : under.reduce((a, b) => (b.w * b.h < a.w * a.h ? b : a));
}

/** The slides what is selected lies on, in the talk's order, each with the things of it that do: what *Add a step* adds one to each of. */
export function stepTargets(st: EditorState, view: Box | null, style: DrawingStyle = styleOf(st.docStyle)): { slide: number; things: Thing[] }[] {
  const on = new Map<number, Thing[]>();
  if (!talkOf(st.slides).length) return [];
  for (const t of eachOnce(thingsSelected(st), st.model)) {
    const box = boxOfThing(st, t, style);
    const slide = box && slideUnder(st.slides, box, view);
    if (slide) on.set(slide.id, [...(on.get(slide.id) ?? []), t]);
  }
  return talkOf(st.slides).flatMap((s) => (on.has(s.id) ? [{ slide: s.id, things: on.get(s.id)! }] : []));
}

/** Whether a thing is among what is selected: of a structure, any part of it. */
export function thingLit(st: EditorState): (t: Thing) => boolean {
  if (!anyThingSelected(st)) return () => false;
  const taken = structuresTaken(st);
  const names = taken.size ? structureNames(st.model) : null;
  return (t) => ("structure" in t ? !!names && taken.has(names.get(t.structure) ?? -1) : SELECTED[t.thing].sel(st).has(t.id));
}

/** What but a molecule in 3D and the drawing is lit first where several are at one place: as a right-click takes them (Workspace `openMenu`). */
const LIT_FIRST: readonly ThingKind[] = ["relation", "arrow", "caption", "text", "ink", "cycle", "shape", "picture", "pdf", "plus"];

/**
 * The thing lit under the pointer, as the page itself found it: a molecule in 3D; a structure, on an atom, a label, a bond or a mark of
 * it; or any other thing a step can name. None, where nothing is lit.
 */
export function thingUnderPointer(st: EditorState): Thing | null {
  const other = (thing: ThingKind): Thing | null => {
    const id = SELECTED[thing].lit(st);
    return id == null ? null : { thing, id };
  };
  const solid = other("molecule");
  if (solid) return solid;
  const [mark, { atomId, bondId }] = [st.hoveredMark, st.hovered];
  const bond = mark ? ("bond" in mark ? mark.bond : null) : atomId == null ? bondId : null;
  const atom = bond != null ? st.model.bonds.find((b) => b.id === bond)?.a : mark && "atom" in mark ? mark.atom : atomId;
  if (atom != null) return { structure: structureNames(st.model).get(atom) ?? atom };
  for (const thing of LIT_FIRST) {
    const on = other(thing);
    if (on) return on;
  }
  return null;
}

/** What of the page a step is on, as it is seen: of a stack, what it shows. */
export const thingsSeen = (st: EditorState, step: SlideStep): Thing[] => thingsNamed(step).flatMap(seenFor(st));

/** The steps any thing of which is selected: those lit in the list and on the page. */
export function stepsLit(st: EditorState): number[] {
  if (!anyThingSelected(st) || !st.slides.some((s) => s.steps)) return [];
  const on = thingLit(st);
  return st.slides.flatMap((s) => (s.steps ?? []).filter((x) => thingsSeen(st, x).some(on)).map((x) => x.id));
}

/** The same, of the pairs of the talk's coming to its slides: each slide's id, and the pair's place among them. */
export function pairsLit(st: EditorState): string[] {
  if (!anyThingSelected(st) || !st.slides.some((s) => s.change?.pairs)) return [];
  const [on, seen] = [thingLit(st), oneSeenFor(st)];
  return st.slides.flatMap((s) => (s.change?.pairs ?? []).flatMap((p, i) => (on(seen(p.from)) || on(seen(p.into)) ? [`${s.id}-${i}`] : [])));
}
