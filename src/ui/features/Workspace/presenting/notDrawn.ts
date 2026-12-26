/**
 * What lies on a slide that a picture of it made for print has no lines, words or image for - its PDF's page (./slidesPdf), the presenter's
 * small picture (./talkPictures) - by what it is called: said there, never left out without a word. Of every kind of thing a page
 * holds, `ON_A_SLIDE` says how it is with it: a kind more has no place in it, and does not compile, until it is answered for.
 */
import { cardRect } from "../pageGl/conversationCard";
import type { WorkspaceDocument } from "../document";
import type { EditorState, Slide, WorkflowSet } from "../store/types";
import type { Box } from "../utils/extent";
import { sheetRoom } from "../utils/textSheets";
import { setMembers } from "../workflow/entries";
import { inputsOf } from "../workflow/kinds";
import { stepTakes, wirePath } from "../workflow/look";
import { setsOnPage } from "../workflow/onPage";
import { cardFrameOf, wireStart } from "../workflow/place";
import { boxOfFrame, meet, named, type Name } from "./printPage";

type Page = Pick<EditorState, "texts" | "conversations" | "sets" | "steps" | "wires" | "model" | "molecules3d" | "pictures">;

/** The kinds of things a page holds, by the document's lists of them. */
export type PageKind = "model" | { [K in keyof WorkspaceDocument]-?: NonNullable<WorkspaceDocument[K]> extends readonly unknown[] ? K : never }[keyof WorkspaceDocument];

/** `drawn`: as Export draws it, or the image it is. `with`: it is part of what it is on, and drawn so. `none`: no thing that lies on a slide. Else those of it on a slide that are not drawn. */
type Answer = "drawn" | "with" | "none" | ((st: Page, slide: Box) => Name[]);

export const ON_A_SLIDE = {
  model: "drawn",
  arrows: "drawn",
  pluses: "drawn",
  captions: "drawn",
  // (the arrows and orbitals on atoms with them, an orbital free on the page by itself)
  relations: "drawn",
  // (as each is shown now - a stack's by the one it shows)
  molecules3d: "drawn",
  // (a film as it stands; one whose image cannot be had is said as the page is made: ./printPage)
  pictures: "drawn",
  // (its pages, only as its author allows printing it: said by its name as the page is made)
  pdfs: "drawn",
  shapes: "drawn",
  inks: "drawn",
  cycles: "drawn",
  // (the numbers it writes on its atoms)
  structureMaps: "with",
  // (a frame about what lies in it - a print frame too, which is of no talk -, not a thing on it)
  slides: "none",
  // (in the column alone)
  textsLost: "none",
  // (what a Clean-up is told: no thing)
  expanded: "none",
  texts: (st, slide) => st.texts.filter((t) => { const r = sheetRoom(t); return r && meet(r, slide); }).map(() => ["a text", "texts"]),
  // (one whose card lies on it - its frame may reach over from beside it)
  conversations: (st, slide) => st.conversations.filter((c) => { const r = c.wholePage ? null : cardRect(c); return r && meet(r, slide); }).map(() => ["a conversation", "conversations"]),
  sets: (st, slide) => setsOnPage(st, st.sets).filter((b) => meet(b, slide)).flatMap((b) => { const n = heldBy(st, b); return n && n !== "a step's" ? [n] : []; }),
  // (all of its steps, the empty sets of those not run yet and the wires that join them, one)
  steps: (st, slide) => (stepsOn(st, slide) ? [["a workflow", "workflows"]] : []),
  wires: (st, slide) => (stepsOn(st, slide) ? [] : st.wires.filter((w) => passes(st, w, slide)).map(() => ["a wire", "wires"])),
} as const satisfies Record<PageKind, Answer>;

const stepsOn = (st: Page, slide: Box) => st.steps.some((s) => meet(cardFrameOf(s), slide)) || setsOnPage(st, st.sets).some((b) => meet(b, slide) && heldBy(st, b) === "a step's");

/** What a set holds in its frame, that is on the page nowhere else: none of one whose members lie on it - they are drawn, where they are -, and a step's that holds nothing is the step's. */
function heldBy(st: Page, b: WorkflowSet): Name | "a step's" | null {
  if (b.table) return ["a table", "tables"];
  if (b.chart) return b.chart.kind === "diagram" ? ["an energy diagram", "energy diagrams"] : ["a chart", "charts"];
  if (b.number) return ["a number", "numbers"];
  const { structures, molecules, pictures } = setMembers(st, b);
  if (b.collection?.length || b.drawnCollection?.length) return !b.collection?.length && structures.length ? null : ["a set", "sets"];
  return structures.length + molecules.length + pictures.length ? null : b.made ? "a step's" : ["a set", "sets"];
}

/** Whether a wire, as it runs from what gives to the step that takes, passes over a slide. */
function passes(st: Page, w: Page["wires"][number], slide: Box): boolean {
  const from = st.sets.find((b) => b.id === w.from.set);
  const to = st.steps.find((s) => s.id === w.to.step);
  if (!from || !to) return false;
  const k = Math.max(0, inputsOf(to.kind).findIndex((p) => p.id === w.to.port));
  const way = wirePath(wireStart(st.steps, from, w.from.exit), stepTakes(to, k), { ...(from.made ? {} : { from }), to: cardFrameOf(to) });
  return way.some((p, i) => {
    const q = way[Math.max(0, i - 1)];
    // (a piece of it at a time, in pieces short beside a slide)
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.y - q.y)));
    return Array.from({ length: n + 1 }, (_, j) => ({ x: q.x + ((p.x - q.x) * j) / n, y: q.y + ((p.y - q.y) * j) / n })).some((c) => c.x > slide.x0 && c.x < slide.x1 && c.y > slide.y0 && c.y < slide.y1);
  });
}

/** What lies on a slide that a drawn page has no words or lines for, by what it is called. */
export function notDrawnOn(st: Page, s: Pick<Slide, "x" | "y" | "w" | "h">): string[] {
  const slide = boxOfFrame(s);
  return named(Object.values<Answer>(ON_A_SLIDE).flatMap((of) => (typeof of === "function" ? of(st, slide) : [])));
}
