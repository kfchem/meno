import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { hitAt } from "../pageGl/hits";
import PageHits from "../pageGl/PageHits";
import { HEAD, questionCard, type QuestionCardOf } from "../pageGl/questionCard";
import { EditorProvider } from "../store";
import type { Model } from "../store/types";
import { offeredOf } from "../workflow/asked";
import { answersHigh, ASKED, ASKED_W, linesOf, proposedHigh } from "../workflow/askedCard";
import { textWidth } from "../pageGl/texts";
import { figuresLaid } from "../workflow/figureAsked";
import { PX } from "../workflow/look";
import type { RowAsked } from "../workflow/rowsAsked";
import { DrawnLayoutContext, drawnZoomOf, DrawnZoomContext, type DrawnLayout } from "./drawnLayoutContext";
import QuestionCard2D from "./QuestionCard2D";

vi.mock("./textBatch", async () => {
  const three = await import("three");
  class TextBatch {
    readonly root = new three.Group();
    set() {}
    holds = () => true;
    fadeKey() {}
    keepOnly() {}
    setting = () => false;
    onSynced = () => () => undefined;
    dispose() {}
  }
  return { TextBatch };
});
/** The parts of pages PDFium was asked for. */
const drawnParts: unknown[][] = [];
vi.mock("../../../../lib/pdf/reader", async (whole) => ({ ...(await whole<object>()), boxPicture: (...asked: unknown[]) => (drawnParts.push(asked), Promise.reject(new Error("none here"))) }));

const sha = "e".repeat(64);
const ethanol: Model = { atoms: [{ id: 1, el: "C", x: 0, y: 0, r: 0.3 }, { id: 2, el: "C", x: 1, y: 0.5, r: 0.3 }, { id: 3, el: "O", x: 2, y: 0, r: 0.3 }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }] };
/** `n` rows of a set to check, each in its own figure, 100 by 60 points; and a number under two structures after them. */
const rowsOf = (n: number): RowAsked[] => [
  ...Array.from({ length: n }, (_, k): RowAsked => ({ question: { key: `q${k}`, kind: "reading", row: `r${k}`, said: "Read as O, as near to Q", atoms: [2], bonds: [], choices: [], every: 0 }, place: k, ids: [1, 2, 3], named: `${k + 1} \u00b7 p. 1`, figures: [{ pdf: sha, page: 0, box: [0, 70 * k, 100, 70 * k + 60], bond: 14.4, about: [[50, 70 * k + 30]] }] })),
  { question: { key: "number", kind: "number", row: "9", said: "Which structure is 9?", atoms: [], bonds: [], choices: ["a", "b"], every: 2 }, place: n, ids: [1, 2, 3], named: "9", several: true, drawn: new Map(["This one", "That one"].map((name, i) => [["a", "b"][i], { name, drawn: () => ethanol }])), figures: ["This one", "That one"].map((called, i) => ({ pdf: sha, page: i, box: [0, 0, 100, 60], bond: 14.4, about: [], called })) },
];
/** The card at rest, `out` from under its head on the row `w`, that one's answers open or not. */
function rest(w: RowAsked, out = 1, open = false, more: Partial<QuestionCardOf> = {}) {
  const laid = figuresLaid(w.figures, ASKED_W / PX - 2 * ASKED.side);
  const offered = offeredOf(w);
  const row = { key: w.question.key, slot: 0, more: laid.high + (open ? answersHigh(linesOf(offered)) : 0), figures: { laid: laid.figures, high: laid.high, called: w.figures.map((f) => f.called) }, place: w.place, named: w.named, ...(w.several ? { several: true as const } : {}), said: w.question.said, there: 1, onPage: true, out: open ? 1 : 0, offered };
  return questionCard({ key: "asked:set:1", x: 0, y: 0, asks: "Compare with the PDF", waiting: 5, of: 40, counted: "6 of 40 structures to check", folds: { out, paged: out }, rows: out ? [row] : [], count: out, all: { there: 0, more: 0 }, earlier: 0, later: 4, pointed: () => 0, ...more });
}
const high = (c: ReturnType<typeof rest>) => (c.rect.y1 - c.rect.y0) / PX;

const ended: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const end of ended.splice(0)) await end();
});

describe("the card of a set's rows to check", () => {
  it("folded is its head alone, how many are to check of how many; pressed there it opens", () => {
    const card = rest(rowsOf(1)[0], 0);
    expect(card.texts.map((t) => t.text)).toEqual(["Compare with the PDF", "6 of 40 structures to check"]);
    expect(high(card)).toBeCloseTo(ASKED.head, 9);
    expect(hitAt([card.regions], 30 * PX, -20 * PX, 1)?.part).toBe(HEAD);
  });

  it("out, has one row under its figure, how many more, and none that answers them all; its one answer a button on it, with nothing to choose among", () => {
    const [w] = rowsOf(1);
    const card = rest(w, 1);
    const said = card.texts.map((t) => t.text);
    expect(said).toEqual(expect.arrayContaining(["1 \u00b7 p. 1", "Checked against the figure", "Later \u00b7 4 more"]));
    expect(said).not.toContain("Choose...");
    expect(card.icons.some((i) => i.key.endsWith("choice:q0:chevron"))).toBe(false);
    expect(said.some((t) => t.startsWith("All"))).toBe(false);
    const [figure] = card.figures.get("q0")!;
    const [drawing, choice] = [card.drawings.get("q0")!, card.shapes.find((b) => b.key.endsWith("choice:q0")) as { y1: number }];
    // (its letters 13 px tall: 100 points are 130 px; then the row's drawing, its choices, and the chips, one under another)
    expect((figure.x1 - figure.x0) / PX).toBeCloseTo(130, 6);
    expect([figure.y1 < -ASKED.head * PX, drawing.y1 < figure.y0, choice.y1 < drawing.y0]).toEqual([true, true, true]);
    const chip = (card.regions.find((r) => r.part === "later") as unknown as { rect: { y0: number; y1: number } }).rect;
    const answer = card.shapes.find((b) => b.key.endsWith("choice:q0")) as unknown as { y0: number };
    expect([chip.y1 <= answer.y0, chip.y0 > card.rect.y0]).toEqual([true, true]);
  });

  it("of a number under two structures has both figures, each called, no drawing of its own, and both drawn as its answers", () => {
    const card = rest(rowsOf(0)[0], 1, true);
    expect(card.figures.get("number")).toHaveLength(2);
    expect(card.drawings.size).toBe(0);
    const said = card.texts.map((t) => t.text);
    expect(said.filter((t) => t === "This one" || t === "That one")).toHaveLength(4);
    expect(said).toEqual(expect.arrayContaining(["9", "Which structure is 9?", "Both", "Choose..."]));
  });

  it("shows what a conversation proposes for a row under its choices, whole beside Keep and Discard, and at its foot whom it is handed to", () => {
    const w = rowsOf(1)[0];
    const said = { choice: "checked", name: "Checked against the figure", why: "The figure shows O" };
    const block = proposedHigh(said);
    const hand = { there: 1, handed: 1, with: "Conversation 2", more: 0, out: 0, offered: { pictures: [], words: [] } };
    const laid = figuresLaid(w.figures, ASKED_W / PX - 2 * ASKED.side);
    const row = { key: "q0", slot: 0, more: laid.high + block, block, proposed: said, figures: { laid: laid.figures, high: laid.high, called: [undefined] }, place: 0, named: w.named, said: w.question.said, there: 1, out: 0, offered: offeredOf(w), onPage: true };
    const c = rest(w, 1, false, { rows: [row], foot: { all: { there: 0, n: 0 }, hand } });
    const words = c.texts.filter((t) => t.key.includes("proposed:q0:answer"));
    expect(words.map((t) => t.text).join(" ")).toBe("Checked against the figure");
    const keep = c.texts.find((t) => t.key.endsWith("keep:q0"))!;
    for (const t of words) expect(t.x + textWidth(t.text, t.sizePx) * PX).toBeLessThan(keep.x);
    expect(c.regions.map((r) => r.part)).toEqual(expect.arrayContaining(["keep:q0", "discard:q0", "back"]));
    // (a longer answer goes on under itself, short of Keep)
    const long = rest(w, 1, false, { rows: [{ ...row, proposed: { ...said, name: "All of the several structures under it" } }], foot: { all: { there: 0, n: 0 }, hand } });
    const lines = long.texts.filter((t) => t.key.includes("proposed:q0:answer"));
    expect(lines.length).toBeGreaterThan(1);
    for (const t of lines) expect(t.x + textWidth(t.text, t.sizePx) * PX).toBeLessThan(keep.x);
    // (no line that keeps all of them at once)
    expect(c.regions.some((r) => r.part.endsWith(":all"))).toBe(false);
  });

  it("opens only as its head is pressed, one row at a time, its figure asked of the PDF then and not before", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    extend(THREE as never);
    const opts = editorLayoutOptions(styleOf(createWorkspaceDocument().getState().style), { minLinePx: 0 });
    const lay = (m: Model) => layoutByStructure(m.atoms.map((a) => layoutAtomOf(a)), layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i]))), opts, 20, structureLayouts());
    const doc = createWorkspaceDocument();
    doc.edit("draw", (d) => ({ ...d, model: ethanol, nextId: 10 }));
    const heard = new Map<string, (e: unknown) => void>();
    const up = new Set<(e: unknown) => void>();
    vi.stubGlobal("window", { devicePixelRatio: 2, addEventListener: (type: string, f: (e: unknown) => void) => void (type === "pointerup" && up.add(f)), removeEventListener: (_type: string, f: (e: unknown) => void) => void up.delete(f) });
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16));
    vi.stubGlobal("cancelAnimationFrame", clearTimeout);
    ended.push(async () => void vi.unstubAllGlobals());
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const el = { ...canvas, addEventListener: (type: string, f: (e: unknown) => void) => void heard.set(type, f), getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
    const gl = { domElement: el, render: () => undefined, setPixelRatio: () => undefined, setSize: () => undefined, dispose: () => undefined, forceContextLoss: () => undefined, xr: { addEventListener: () => undefined, removeEventListener: () => undefined }, shadowMap: {}, capabilities: { getMaxAnisotropy: () => 1 }, getPixelRatio: () => 2, getContext: () => ({}), renderLists: { dispose: () => undefined } };
    const root = createRoot(canvas);
    let state!: () => { advance: (t: number) => void };
    const answers: unknown[] = [];
    const page: DrawnLayout = { atoms: [], bonds: [], opts, layout: lay({ atoms: [], bonds: [] }), laidAt: 20 };
    await act(async () => {
      await root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      state = root.render(
        <EditorProvider tabId="rows-scene" document={doc}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <DrawnLayoutContext.Provider value={page}>
              <PageHits>
                <QuestionCard2D set={1} rows={3} x={0} y={0} waiting={rowsOf(3)} of={40} order={106} onAnswer={(a) => void answers.push(a)} />
              </PageHits>
            </DrawnLayoutContext.Provider>
          </DrawnZoomContext.Provider>
        </EditorProvider>,
      ).getState as never;
    });
    ended.unshift(() => act(async () => void root.unmount()));
    const settle = async () => {
      for (let i = 0; i < 12; i++) await act(async () => (await new Promise((r) => setTimeout(r, 40)), state().advance(i)));
    };
    await settle();
    expect(drawnParts).toEqual([]);
    const at = { clientX: 400 + 30 * PX, clientY: 300 + 20 * PX, button: 0, buttons: 1, target: el, preventDefault: () => undefined, stopImmediatePropagation: () => undefined, stopPropagation: () => undefined };
    await act(async () => heard.get("pointerdown")!(at));
    await act(async () => [...up].forEach((f) => f(at)));
    await settle();
    // (the first row's alone, at two pixels of the screen to each of the page's)
    expect([...new Set(drawnParts.map((p) => JSON.stringify(p.slice(0, 3))))]).toEqual([JSON.stringify([sha, 0, [0, 0, 100, 60]])]);
    expect(drawnParts[0][3]).toBe(192);
    // (its one answer, pressed: answered at once, nothing opened first)
    const line = 46 + figuresLaid(rowsOf(1)[0].figures, ASKED_W / PX - 2 * ASKED.side).high;
    expect(answers).toEqual([]);
    for (let y = line; y < line + ASKED.row + 24 && !answers.length; y += 6) {
      const on = { ...at, clientY: 300 + y * PX };
      await act(async () => heard.get("pointerdown")!(on));
      await act(async () => [...up].forEach((f) => f(on)));
    }
    expect(answers).toEqual([[{ key: "q0", choice: "checked" }]]);
  });
});
