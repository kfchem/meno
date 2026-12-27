/**
 * Every workflow template of `templates/` opened as it is (docs/WORKFLOWS.md,
 * *A template*): each word of it stands clear - none lies on a step's card,
 * on a set's frame, or on the straight way of a wire between what it leaves
 * and what it comes into. A reader opens one to learn the workflow from it,
 * and reads what is written beside each part, never under a card.
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { workspaceOfFile } from "../../../views/openFile";
import { readWorkspace } from "../utils/workspace";
import { captionBox, type Box } from "../utils/extent";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { CARD_TALL, CARD_W, givesAt, stepGives, stepTakes } from "./look";
import { exitPlace, inputsOf } from "./kinds";
import { unseenSets } from "./onPage";

/** The templates in the repository, each read as a workspace. */
const templates = readdirSync("templates").filter((f) => f.endsWith(".meno"));

/** Whether two boxes meet (their edges touching is not meeting). */
const meet = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** Whether the straight way from `p` to `q` crosses the box: its points, close enough together that none of a box's sides is stepped over. */
function crosses(p: { x: number; y: number }, q: { x: number; y: number }, box: Box): boolean {
  const steps = Math.max(2, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 0.25));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = p.x + (q.x - p.x) * t;
    const y = p.y + (q.y - p.y) * t;
    if (x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1) return true;
  }
  return false;
}

describe("the words of a workflow template", () => {
  it("are templates to open", () => {
    expect(templates.length).toBeGreaterThan(0);
  });

  it.each(templates)("%s: none lies on a card, a set's frame, or a wire's straight way", (file) => {
    const read = readWorkspace(workspaceOfFile(readFileSync(`templates/${file}`), file)!)!;
    const doc = { ...read.drawn, ...read.workflow };
    const opts = editorLayoutOptions(styleOf(read.style ?? DEFAULT_STYLE_CHOICE));
    const steps = doc.steps ?? [];
    const unseen = unseenSets(doc);
    // (a set held off the page lies nowhere, and is no frame; a wire still leaves it, from its step's exit)
    const all = doc.sets ?? [];
    const sets = all.filter((b) => !unseen.has(b.id));
    // (each card as tall as its words can draw it closed, as a frame placed on the page keeps clear of it - look `CARD_TALL`)
    const frames: { what: string; box: Box }[] = [
      ...steps.map((s) => ({ what: `the ${s.kind} card`, box: { x0: s.x, x1: s.x + CARD_W, y0: s.y - CARD_TALL, y1: s.y } })),
      ...sets.map((b) => ({ what: "a set's frame", box: { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 } })),
    ];
    // (each wire's two ends: from a step's exit on its card, or a set the chemist made at its right side, into the input it comes to)
    const ways = (doc.wires ?? []).flatMap((w) => {
      const from = all.find((b) => b.id === w.from.set);
      const into = steps.find((s) => s.id === w.to.step);
      if (!from || !into) return [];
      const by = from.made ? steps.find((s) => s.id === from.made!.step) : undefined;
      const p = by ? stepGives(by, exitPlace(by.kind, from.made!.exit)) : givesAt(from, w.from.exit === "check" ? "check" : undefined);
      return [{ p, q: stepTakes(into, Math.max(0, inputsOf(into.kind).findIndex((x) => x.id === w.to.port))) }];
    });
    expect(ways.length).toBeGreaterThan(0);
    const lying = (doc.captions ?? []).flatMap((c) => {
      const box = captionBox(c, opts);
      const over = frames.find((f) => meet(f.box, box))?.what ?? (ways.some((l) => crosses(l.p, l.q, box)) ? "a wire's way" : undefined);
      return over ? [`"${c.text.slice(0, 40)}" lies on ${over}`] : [];
    });
    expect(lying).toEqual([]);
    // (nor on one another: each explanation stands under its heading, clear of the next)
    const boxes = (doc.captions ?? []).map((c) => ({ text: c.text.slice(0, 20), box: captionBox(c, opts) }));
    expect(boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => meet(a.box, b.box)).map((b) => `"${a.text}" lies on "${b.text}"`))).toEqual([]);
    // (and each set's frame stands clear of every card: a word written in one would lie under the other)
    expect(sets.flatMap((b) => steps.filter((s) => meet({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 }, { x0: s.x, x1: s.x + CARD_W, y0: s.y - CARD_TALL, y1: s.y })).map((s) => `a set lies on the ${s.kind} card`))).toEqual([]);
  });
});
