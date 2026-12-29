/**
 * What of the page has no lines, words or image where the page is written for paper or another program - on a slide's page of a PDF
 * (./slidesPdf) and the presenter's small picture of it (./talkPictures), in a print (./printFrame), in Export's PDF, SVG and PNG
 * (../fileActions), in the pictures a copy puts on the clipboard (../clipboardActions: the EMF, the PNG) - by what it is called: said
 * there, never left out without a word. Of every kind of thing a page holds, `ON_A_SLIDE` says how it is with it, and `WAYS_OUT` where
 * one of these ways is otherwise: a kind more has no place in it, and does not compile, until it is answered for.
 */
import { cardRect } from "../pageGl/conversationFrame";
import type { WorkspaceDocument } from "../document";
import type { Drawn, EditorState, Slide, WorkflowSet } from "../store/types";
import type { Box } from "../utils/extent";
import { sheetRoom } from "../utils/textSheets";
import { setMembers } from "../workflow/entries";
import { inputsOf } from "../workflow/kinds";
import { stepTakes, wirePath } from "../workflow/look";
import { setsOnPage } from "../workflow/onPage";
import { cardFrameOf, wireStart } from "../workflow/place";
import { boxOfFrame, meet, named, type Name } from "./printFrames";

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
  // (a frame about what lies in it - a print frame too, which is of no talk -, not a thing on it: nobody looks for its edge in what is written)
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

/**
 * What each way out of the page leaves out besides what `ON_A_SLIDE` says of all of them: PDFs, which a print, the slides' PDF and Export's PDF draw; and the pictures on the page,
 * which the pictures of a copy alone do not have.
 */
export const WAYS_OUT = {
  slides: [],
  print: [],
  pdf: [],
  svg: ["pdfs"],
  png: ["pdfs"],
  copy: ["pdfs", "pictures"],
} as const satisfies Record<string, readonly ("pdfs" | "pictures")[]>;
export type WayOut = keyof typeof WAYS_OUT;

/** Whether a part holds anything an Export draws: a structure, an arrow, a "+", words, a picture, a molecule in 3D, a shape, writing by hand, a catalytic cycle, an orbital free on the page. */
export const draws = (part: Drawn): boolean =>
  !!(part.atoms.length || part.arrows?.length || part.pluses?.length || part.captions?.length || part.molecules3d?.length || part.shapes?.length || part.inks?.length || part.cycles?.length || part.relations?.length || part.pictures?.length);

/** Everywhere on the page: a frame all of it lies in. */
export const EVERYWHERE = { x: 0, y: 0, w: Infinity, h: Infinity };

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
  if (slide.x0 === -Infinity) return true;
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

/** What lies on a slide, or in a print frame, that a drawn page has no words or lines for, by what it is called. */
export function notDrawnOn(st: Page, s: Pick<Slide, "x" | "y" | "w" | "h">): string[] {
  const slide = boxOfFrame(s);
  return named([
    ...Object.values<Answer>(ON_A_SLIDE).flatMap((of) => (typeof of === "function" ? of(st, slide) : [])),
  ]);
}

/** What is selected that no picture of the selection has a drawing of, by what it is called (`Drawn.undrawn`): as `notDrawnOn` says it of a page with nothing else on it. */
export function notDrawnSelected(st: EditorState): string[] {
  const { sets, steps, wires } = st.selFlow;
  const among = <T extends { id: number }>(all: readonly T[], chosen: ReadonlySet<number> | undefined): T[] => (chosen?.size ? all.filter((x) => chosen.has(x.id)) : []);
  return notDrawnOn(
    { ...st, texts: among(st.texts, st.selTexts), conversations: among(st.conversations, st.selConversations), sets: among(st.sets, sets), steps: among(st.steps, steps), wires: among(st.wires, wires) },
    EVERYWHERE,
  );
}

/** What a part of the page leaves out on a way out of it, by what it is called: its PDFs and pictures, where that way has none, and what no way has a drawing of. */
export function leftOutOf(part: Pick<Drawn, "pdfs" | "pictures" | "undrawn">, way: WayOut): string[] {
  const lacks = (k: "pdfs" | "pictures") => WAYS_OUT[way].some((x) => x === k);
  return [
    ...named([
      ...(lacks("pictures") ? (part.pictures ?? []).map((p): Name => (p.media === "video/mp4" ? ["a film", "films"] : ["a picture", "pictures"])) : []),
      ...(lacks("pdfs") ? (part.pdfs ?? []).map((): Name => ["a PDF", "PDFs"]) : []),
    ]),
    ...(part.undrawn ?? []),
  ];
}
