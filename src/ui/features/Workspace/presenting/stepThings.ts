/**
 * The things a slide's steps name, on the page (docs/PRESENTING.md, *Steps*): those selected, as a step names them, and the slides
 * they lie on; what a step names, as the selection; and where each lies, for the mark by it. Pure: it reads a page and its
 * selection, and changes nothing.
 */
import { styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { arrowsWithWords } from "../../../../lib/chem/captions";
import { labelFont } from "../../../../lib/chem/labelFonts";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { refAtoms } from "../../../../lib/chem/reference";
import { editorLayoutOptions } from "../layoutOptions";
import type { EditorState, Slide, Thing, ThingKind } from "../store/types";
import { selectedBox, type Box } from "../utils/extent";
import { noneSelected } from "../utils/guiding";
import { refPageOf } from "../utils/relations";
import { joined, structures, type Group, type GroupPage } from "../utils/smartSelect";
import { atomsTaken } from "../utils/selection";
import { talkOf } from "./printFrames";
import { clicksOf, eachOnce, structureNames, thingKeys } from "./slideSteps";
import { boxOf, slideInView } from "./slides";

/** Each kind of thing a step names, by the selection that holds it and its place in a group. */
const SELECTED: Record<ThingKind, { sel: (st: EditorState) => ReadonlySet<number>; group: keyof Group }> = {
  molecule: { sel: (st) => st.sel3d, group: "molecules" },
  picture: { sel: (st) => st.selPictures, group: "pictures" },
  pdf: { sel: (st) => st.selPdfs, group: "pdfs" },
  text: { sel: (st) => st.selTexts, group: "texts" },
  arrow: { sel: (st) => st.selArrows, group: "arrows" },
  plus: { sel: (st) => st.selPluses, group: "pluses" },
  caption: { sel: (st) => st.selCaptions, group: "captions" },
  shape: { sel: (st) => st.selShapes, group: "shapes" },
  ink: { sel: (st) => st.selInks, group: "inks" },
  cycle: { sel: (st) => st.selCycles, group: "cycles" },
  relation: { sel: (st) => st.selPushes, group: "pushes" },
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

/** What a step names, as a group: each structure whole. */
export function groupOfThings(page: Pick<GroupPage, "model">, things: readonly Thing[]): Group {
  const names = structureNames(page.model);
  const named = new Set(things.flatMap((t) => ("structure" in t ? (names.get(t.structure) ?? []) : [])));
  const atoms = named.size ? [...names].flatMap(([id, name]) => (named.has(name) ? [id] : [])) : [];
  return joined(structures(page, atoms), ...things.flatMap((t) => ("thing" in t ? [{ [SELECTED[t.thing].group]: [t.id] }] : [])));
}

/** Arrows as long as they are drawn: their words may need more than they were made. */
function asDrawn(captions: EditorState["captions"], arrows: EditorState["arrows"], style: DrawingStyle) {
  const opts = editorLayoutOptions(style);
  return arrowsWithWords(arrows, captions, opts.fontPx, labelSetOf(opts), opts.pointPx);
}

type Part = Pick<EditorState["model"], "atoms" | "bonds">;
const parted = new WeakMap<object, Map<number, Part>>();

/** The atoms and bonds of each structure of a drawing, by its lowest atom: worked out once for each state of the drawing. */
function partsOf(model: EditorState["model"]): Map<number, Part> {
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
    // (an arrow on the atoms: round the atoms it is drawn on)
    const r = st.relations.find((x) => x.id === t.id);
    const ends = new Set(r?.ends.flatMap((e) => refAtoms(e, refPageOf(st.model)) ?? []));
    const at = st.model.atoms.filter((a) => ends.has(a.id));
    return at.length ? { x0: Math.min(...at.map((a) => a.x)), y0: Math.min(...at.map((a) => a.y)), x1: Math.max(...at.map((a) => a.x)), y1: Math.max(...at.map((a) => a.y)) } : null;
  }
  const g = groupOfThings(st, [t]);
  const arrow = t.thing === "arrow" ? st.arrows.find((x) => x.id === t.id) : undefined;
  const caption = t.thing === "caption" ? st.captions.find((x) => x.id === t.id) : undefined;
  // (an arrow as long as its own words need)
  const words = arrow ? st.captions.filter((c) => c.arrow === arrow.id) : [];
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
        arrows: arrow ? asDrawn(words, [arrow], style) : [],
        pluses: st.pluses.filter((p) => g.pluses.includes(p.id)),
        captions: caption ? [caption] : [],
      },
      style,
    );
  const lettered = arrow ?? caption;
  return lettered ? boxKept(lettered, words, style, work) : work();
}

/**
 * The slide of the talk a thing lies on - its middle in it: of several, one within another, the one most nearly what is seen (`view`),
 * or, that not known, the smallest. None where it lies on no slide.
 */
export function slideUnder(slides: readonly Slide[], box: Box, view: Box | null): Slide | null {
  const at = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  const under = talkOf(slides).filter((s) => {
    const b = boxOf(s);
    return at.x >= b.x0 && at.x <= b.x1 && at.y >= b.y0 && at.y <= b.y1;
  });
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

/** The steps any thing of which is selected - of a structure, any part of it: those lit in the list and on the page. */
export function stepsLit(st: EditorState): number[] {
  if (!anyThingSelected(st) || !st.slides.some((s) => s.steps)) return [];
  const taken = structuresTaken(st);
  const names = taken.size ? structureNames(st.model) : null;
  const on = (t: Thing) => ("structure" in t ? !!names && taken.has(names.get(t.structure) ?? -1) : SELECTED[t.thing].sel(st).has(t.id));
  return st.slides.flatMap((s) => (s.steps ?? []).filter((x) => x.things.some(on) || (x.into !== undefined && on(x.into))).map((x) => x.id));
}

/** The number a step puts at a thing on the page: the click that brings it, whether the thing goes at it, where it lies, and its slide's height. */
export type StepMark = { key: string; step: number; n: number; out: boolean; x: number; y: number; h: number };

/**
 * The numbers of the steps, each at the upper left corner of what it names - `wide`, as one is on a slide so tall: the second and later ones of a thing beside
 * the first, and the first beside its slide's own number, where the thing's corner is the slide's. A thing that is not shown has none.
 */
export function marksOf(st: EditorState, style: DrawingStyle, wideOn: (h: number) => number): StepMark[] {
  const keyOf = thingKeys(st.model);
  return talkOf(st.slides).flatMap((slide) => {
    const steps = slide.steps ?? [];
    const clicks = clicksOf(steps);
    const wide = wideOn(slide.h);
    const at = new Map<string, { x: number; y: number; n: number } | null>();
    return steps.flatMap((step, i) =>
      step.things.flatMap((t): StepMark[] => {
        const key = keyOf(t);
        if (!at.has(key)) {
          const box = boxOfThing(st, t, style);
          const corner = boxOf(slide);
          const onSlides = box && Math.hypot(box.x0 - corner.x0, box.y1 - corner.y1) < wide;
          // (over what is flat, as an arrow is, and not on it)
          at.set(key, box && { x: box.x0, y: box.y1 + (box.y1 - box.y0 < wide / 2 ? 0.6 * wide : 0), n: onSlides ? 1 : 0 });
        }
        const place = at.get(key);
        if (!place) return [];
        return [{ key: `${step.id}-${key}`, step: step.id, n: clicks[i], out: step.motion === "out", x: place.x + wide * 1.1 * place.n++, y: place.y, h: slide.h }];
      }),
    );
  });
}
