/**
 * What the presenter sees of a talk's slides (docs/PRESENTING.md, *The presenter's view*): a slide with the talk where it is - without
 * what its steps have not brought yet, or have taken away - as a small drawing of its own, found and drawn as a print frame finds and
 * draws what it prints (./printPage), at the size it is seen. Never the page's own canvas: the next one is drawn while the slide
 * before it is on the screen, and nothing of that is touched.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { relationAtoms } from "../../../../lib/chem/relation";
import type { EditorState, Presenting, Slide } from "../store/types";
import { refPageOf } from "../utils/relations";
import { talkOf } from "./printFrames";
import { frameContents, printPage, type PageDeps } from "./printPage";
import { clickCount, structureNames } from "./slideSteps";
import { doneOn, goneOn, hasCome, thingsAway } from "./talk";
import { notDrawnOn } from "./notDrawn";

/** The page without these things, by their keys (./talk `thingsAway`): as it is drawn while they are not there (./talkAway) - an arrow on the atoms goes with any structure it is drawn on. */
export function pageWithout(st: EditorState, away: readonly string[]): EditorState {
  if (!away.length) return st;
  const gone = new Set(away);
  const kept = <T extends { id: number }>(kind: string, all: readonly T[]) => all.filter((x) => !gone.has(`${kind}:${x.id}`));
  const names = structureNames(st.model);
  const drawn = (atom: number) => !gone.has(`structure:${names.get(atom) ?? atom}`);
  const page = refPageOf(st.model);
  return {
    ...st,
    model: { ...st.model, atoms: st.model.atoms.filter((a) => drawn(a.id)), bonds: st.model.bonds.filter((b) => drawn(b.a) && drawn(b.b)) },
    relations: kept("relation", st.relations).filter((r) => (relationAtoms(r, page) ?? []).every(drawn)),
    molecules3d: kept("molecule", st.molecules3d),
    pictures: kept("picture", st.pictures),
    pdfs: kept("pdf", st.pdfs),
    texts: kept("text", st.texts),
    arrows: kept("arrow", st.arrows),
    pluses: kept("plus", st.pluses),
    captions: kept("caption", st.captions),
    shapes: kept("shape", st.shapes),
    inks: kept("ink", st.inks),
    cycles: kept("cycle", st.cycles),
  };
}

/** A slide as the talk has it somewhere: which, what of the page is not there, and a key it is the same picture by, while the page is the same. */
export type Scene = { key: string; slide: Slide; away: readonly string[] };

/** The slide the talk is at with it at `p`, all that comes by itself there; none, where there is no such slide. */
export function sceneAt(st: EditorState, p: Presenting): Scene | null {
  const slide = talkOf(st.slides)[p.at];
  if (!slide) return null;
  const away = thingsAway(st, hasCome(p, st.slides));
  return { key: `${slide.id} ${away.join(" ")}`, slide, away };
}

/** Where the next click takes the talk; null at its end. */
export function nextOf(st: Pick<EditorState, "slides">, p: Presenting): Presenting | null {
  const here = hasCome(p, st.slides);
  const next = goneOn(here, st.slides);
  return next === here ? null : next;
}

/** How many of the slide's clicks are done with the talk at `p`, and how many it has. */
export function stepsDone(st: Pick<EditorState, "slides">, p: Presenting): [number, number] {
  const slide = talkOf(st.slides)[p.at];
  return slide ? [Math.max(0, doneOn(p, slide)), clickCount(slide.steps ?? [])] : [0, 0];
}

/** What of the page's state a picture of a slide is made from: while none of it is other than it was, the pictures made are right. */
const DRAWN_FROM = [
  "model", "relations", "molecules3d", "pictures", "pdfs", "texts", "arrows", "pluses", "captions", "shapes", "inks", "cycles", "conversations", "sets", "steps", "wires",
  "slides", "turns3d", "frames3d", "lists3d", "stacksShown", "talkLooks", "docStyle", "docStyle3d", "aromaticEnabled", "aromaticRings", "shownMarks",
] as const satisfies readonly (keyof EditorState)[];

/** Whether pictures made of the page as it was are right for it as it is. */
export const drawnAlike = (a: EditorState, b: EditorState): boolean => a === b || DRAWN_FROM.every((k) => a[k] === b[k]);

/** A slide's picture as an SVG as large as there is room for, and what lies on it that it does not show, by name - a PDF whose author does not allow printing it, by its own. */
export type ScenePicture = { svg: string; lacks: string[] };

/** The picture of a slide with the talk there. */
export async function scenePicture(st: EditorState, scene: Scene, style: DrawingStyle, deps: PageDeps): Promise<ScenePicture> {
  const page = pageWithout(st, scene.away);
  const { slide } = scene;
  const { svg, missing, refused } = await printPage(frameContents(page, slide, style), slide, deps, [slide.w, slide.h]);
  return { svg: svg.replace(/^(<svg\b[^>]*?) width="[^"]*" height="[^"]*"/, '$1 width="100%" height="100%"'), lacks: [...notDrawnOn(page, slide), ...missing, ...refused] };
}
