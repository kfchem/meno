import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { renderToStaticMarkup } from "react-dom/server";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { smilesMadeDrawn } from "../chem/fromSmiles";
import { cameIn } from "../workflow/flow";
import { offeredAll, offeredOf, questionOf, waitingAt, type Waiting } from "../workflow/asked";
import { ANSWERS, answerLines, answersHigh, answersLaid, ASKED, ASKED_GAP, CHOICE_AT, linesOf, type Offered, ASKED_W, askedHigh, firstShown, FOOT, lineOver, lineWords, proposedHigh, rowsLaid, whyLines, type ProposedShown } from "../workflow/askedCard";
import { placeCard } from "../workflow/place";
import { CARD_TALL, PX } from "../workflow/look";
import { hitAt, type Rect } from "../pageGl/hits";
import { placed, textWidth } from "../pageGl/texts";
import PageHits from "../pageGl/PageHits";
import { answeredKey, answerPart, questionCard, type AnsweredRow, type QuestionCardOf } from "../pageGl/questionCard";
import { DrawnLayoutContext, drawnZoomOf, DrawnZoomContext, type DrawnLayout } from "./drawnLayoutContext";
import { fittedModel, fittedScale } from "./fittedModel";
import QuestionCard2D, { ChoiceButtons } from "./QuestionCard2D";
import { viewGoalOf } from "./viewGoal";
import { COLORS } from "../../../theme/colors";
import { SELECTION_SHADE } from "./selectionShade";
import { measured } from "../../../../testing/timeouts";

// (letters set by nothing here: a batch that holds none)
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

/** `n` propane-1,2-diols and as many benzenes as make `all`, in a set wired into *Stereoisomers*, each diol asked about. */
async function asked(n: number, all: number) {
  const doc = createWorkspaceDocument();
  const [open, shut] = [await smilesMadeDrawn("CC(O)CO"), await smilesMadeDrawn("c1ccccc1")];
  const atoms: Atom[] = [];
  const bonds: Bond[] = [];
  for (let i = 0; i < all; i++) {
    const [p, base] = [i < n ? open : shut, 1000 * (i + 1)];
    atoms.push(...p.atoms.map((a) => ({ ...a, id: base + a.id, x: a.x + 40 * i - 20_000 })));
    bonds.push(...p.bonds.map((b) => ({ ...b, id: base + 500 + b.id, a: base + b.a, b: base + b.b })));
  }
  doc.edit("draw", (d) => ({ ...d, model: { atoms, bonds }, nextId: 1000 * (all + 2) }));
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = store.getState();
  const set = st.addSet({ x0: -20_100, y0: -100, x1: 40 * all - 20_000, y1: 100 });
  const step = st.addStep("stereoisomers", "meno", 0, 0);
  st.updateStep(step, { options: { open: "ask" } });
  st.connect({ set }, step);
  const questions = cameIn(doc.getState(), step).slice(0, n).map((r, place) => questionOf({ place, drawn: r.drawn(), record: r.record }, { kind: "stereo", said: "1 stereocentre not specified", atoms: [1], bonds: [], choices: ["C[C@H](O)CO", "C[C@@H](O)CO"], every: 2 }));
  doc.edit("run step", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === step ? { ...s, ran: { at: 1, ok: true, said: "", input: "", asked: questions } } : s)) }));
  const read = () => waitingAt(doc.getState(), doc.getState().steps!.find((s) => s.id === step)!);
  return { doc, step, read };
}

const opts = editorLayoutOptions(styleOf(createWorkspaceDocument().getState().style), { minLinePx: 0 });
const lay = (m: Model) => layoutByStructure(m.atoms.map((a) => layoutAtomOf(a)), layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i]))), opts, 20, structureLayouts());

/** The card at rest with these waiting, its top left at the page's origin. */
function rest({ waiting, of }: ReturnType<typeof waitingAt>, more?: Partial<QuestionCardOf>) {
  const shown = waiting.slice(0, 3);
  const all = waiting.length > 3 ? 1 : 0;
  return questionCard({
    asks: "Which stereoisomer?",
    key: "asked:1",
    x: 0,
    y: 0,
    waiting: waiting.length,
    of,
    rows: shown.map((w, slot) => ({ key: w.question.key, slot, more: 0, place: w.place, said: w.question.said, there: 1, onPage: !!w.ids })),
    count: shown.length,
    all: { there: all, more: 0 },
    earlier: 0,
    later: waiting.length - shown.length,
    pointed: () => 0,
    ...more,
  });
}

/** A renderer that draws nothing, its canvas keeping what is listened for. */
function nothingDrawn(heard: Map<string, (e: unknown) => void>): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      return key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const dom = { style: {}, dataset: {}, addEventListener: (type: string, f: (e: unknown) => void) => void heard.set(type, f), removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, capabilities: { isWebGL2: false }, domElement: dom, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}
const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
});

describe("the card of what a step asks", () => {
  it("says how many are to answer, each row's number and what is open in it, and its choices shut - drawn, nothing of R and S", async () => {
    const { read } = await asked(2, 7);
    const card = rest(read());
    expect(card.texts.map((t) => t.text)).toEqual(["Which stereoisomer?", "2 of 7 structures to answer", "1", "1 stereocentre not", "specified", "Choose...", "2", "1 stereocentre not", "specified", "Choose..."]);
    expect(card.icons.map((i) => i.icon)).toEqual(["warning", "chevron-down", "chevron-down"]);
    // (as tall as what is put on the page keeps clear of, and all of it inside)
    expect(card.rect.y1 - card.rect.y0).toBeCloseTo(askedHigh(2), 9);
    const inside = (r: { x0: number; y0: number; x1: number; y1: number }) => r.x0 >= card.rect.x0 && r.x1 <= card.rect.x1 && r.y0 >= card.rect.y0 && r.y1 <= card.rect.y1;
    expect([...card.drawings.values()].every(inside)).toBe(true);
  });

  it("of ninety that wait among a hundred shows three, one row to answer them all, and how many more", async () => {
    const { read } = await asked(90, 100);
    const { waiting, of } = read();
    const card = rest({ waiting, answered: [], of });
    const said = card.texts.map((t) => t.text);
    expect(waiting).toHaveLength(90);
    expect(said).toEqual(expect.arrayContaining(["90 of 100 structures to answer", "All 90 not answered", "Later \u00b7 87 more"]));
    expect([said.filter((t) => t === "Choose...").length, card.drawings.size, said.some((t) => t.startsWith("Earlier"))]).toEqual([4, 3, false]);
    expect(card.rect.y1 - card.rect.y0).toBeCloseTo(askedHigh(90), 9);
    expect([firstShown(87, 90), firstShown(87, 40), firstShown(5, 2)]).toEqual([87, 37, 0]);
  });

  it("takes the pointer where it is drawn: a row's choices, its structure where that is on the page, the row itself, the card", async () => {
    const { read } = await asked(3, 7);
    const now = read();
    const card = rest(now);
    const key = now.waiting[1].question.key;
    const part = (x: number, down: number, c = card) => hitAt([c.regions], x * PX, -down * PX, 1)?.part;
    const top = ASKED.head + ASKED.pad + ASKED.row;
    expect([part(100, top + 60), part(40, top + 30), part(200, top + 30), part(100, 20), part(100, -5)]).toEqual([`choice:${key}`, `show:${key}`, `row:${key}`, "card", undefined]);
    // (held by the step, on no page: its drawing leads nowhere; and a card on its way out takes nothing)
    const held = rest({ ...now, waiting: now.waiting.map((w) => ({ ...w, ids: undefined })) });
    expect(part(40, top + 30, held)).toBe(`row:${key}`);
    expect(rest(now, { going: true }).regions).toEqual([]);
  });

  it("opened, moves the rows under it down by its answers and none above; half open, by half; a row gone, by what is left of it", () => {
    // (two stereoisomers over Both and Set aside: 4 + 72, 4 + 24)
    const high = answersHigh(answerLines(2, ["Both", "Set aside"]));
    expect(high).toBe(104);
    // (three drawn, the first of the words beside the third)
    expect(answerLines(3, ["Every stereoisomer \u00b7 3", "Set aside"])[1]).toBe(72);
    const at = (more: number) => {
      const { tops, high } = rowsLaid(["a", "b", "c"].map((key, slot) => ({ key, slot, more: key === "b" ? more : 0 })), 3, 0, 0);
      return [tops.get("a"), tops.get("b"), tops.get("c"), high];
    };
    expect(at(0)).toEqual([54, 138, 222, 314]);
    expect(at(high)).toEqual([54, 138, 222 + 104, 314 + 104]);
    expect(at(high / 2)).toEqual([54, 138, 222 + 52, 314 + 52]);
    // (b answered, half gone: c half way to its place)
    const half = rowsLaid([{ key: "a", slot: 0, more: 0 }, { key: "b", slot: 1, more: 52 }, { key: "c", slot: 1.5, more: 0 }], 2.5, 0, 0);
    expect(half.tops.get("c")).toBe(54 + 1.5 * 84 + 26);
  });

  it("draws a structure as large as its place holds, its lines and letters with it, and none larger than on the page", async () => {
    const wide = await smilesMadeDrawn("CCOc1ccc2cc(ccc2c1)C(C)C(O)=O");
    const [w, h] = [ASKED.drawingW * PX, ASKED.drawing * PX];
    const small = fittedModel(wide, (m) => lay(m).bounds, w, h);
    const { min, max } = lay(small).bounds;
    expect([max.x - min.x <= w * 1.02, max.y - min.y <= h * 1.02, small.atoms[0].magnified! < 1]).toEqual([true, true, true]);
    expect(Math.max((max.x - min.x) / w, (max.y - min.y) / h)).toBeGreaterThan(0.95);
    expect([min.x + max.x, min.y + max.y].every((v) => Math.abs(v) < 0.05 * NOMINAL_BOND_LENGTH)).toBe(true);
    const ethane = await smilesMadeDrawn("CC");
    expect(fittedModel(ethane, (m) => lay(m).bounds, 1e4, 1e4).atoms.map((a) => a.magnified)).toEqual([1, 1]);
    // (an answer no larger than what is asked about, though its box holds more)
    const k = fittedScale(wide, (m) => lay(m).bounds, w, h);
    expect(fittedModel(wide, (m) => lay(m).bounds, 2 * w, 2 * h, k).atoms[0].magnified).toBeCloseTo(small.atoms[0].magnified!, 9);
  });

  it("says what is open in a structure whole, on as many lines as it takes, over its choices", async () => {
    const now = (await asked(1, 1)).read();
    for (const said of ["1 stereocentre not specified", "1 double bond not specified", "10 stereocentres and 12 double bonds not specified"]) {
      const { texts } = rest({ ...now, waiting: now.waiting.map((w) => ({ ...w, question: { ...w.question, said } })) });
      const lines = texts.filter((t) => t.key.includes(":said:"));
      expect(lines.map((t) => placed(t).text).join(" ")).toBe(said);
      const left = (ASKED.side + ASKED.drawingW + 8) * PX;
      expect(lines.every((t) => t.x === left)).toBe(true);
      expect(Math.min(...lines.map((t) => t.y))).toBeGreaterThan(-(ASKED.head + ASKED.pad + CHOICE_AT.row) * PX);
    }
    // (the last of three lines clear of the box of its choices)
    const { texts, shapes } = rest({ ...now, waiting: now.waiting.map((w) => ({ ...w, question: { ...w.question, said: "an H on an aromatic ring's N: on which one, the file does not say" } })) });
    const said = texts.filter((t) => t.key.includes(":said:"));
    const last = said[said.length - 1];
    const box = shapes.find((b) => /:choice:/.test(b.key)) as { y1: number };
    expect(said.length).toBe(3);
    // (from its letters' foot)
    expect(last.y - box.y1).toBeGreaterThan(5 * PX);
  });

  const offered: Offered = { pictures: ["C[C@H](O)CO", "C[C@@H](O)CO"], words: [["every", "Both"], ["aside", "Set aside"]] };
  /** The card with its first row's answers `out` of the way out, the row `there` present. */
  const opened = (now: ReturnType<typeof waitingAt>, out: number, there = 1, more?: Partial<QuestionCardOf>) =>
    rest(now, { rows: now.waiting.map((w, slot) => ({ key: w.question.key, slot, place: w.place, said: w.question.said, onPage: true, there: slot ? 1 : there, ...(slot ? { more: 0 } : { out, offered, more: out * answersHigh(linesOf(offered)) }) })), ...more });

  it("an open row's answers are drawn with the card: a box each, the stereoisomers' drawings in theirs, the words in theirs", async () => {
    const now = (await asked(2, 7)).read();
    const card = opened(now, 1);
    const boxes = card.shapes.filter((b) => b.key.includes(":answer")) as { x0: number; x1: number; y0: number; y1: number }[];
    expect(boxes.map((b) => Math.round((b.y1 - b.y0) / PX))).toEqual([72, 72, 24, 24]);
    expect(card.answers.map((a) => [a.choice, a.opacity])).toEqual(offered.pictures.map((p) => [p, 1]));
    card.answers.forEach(({ rect }, i) => expect([rect.x0 > boxes[i].x0, rect.x1 < boxes[i].x1, rect.y0 > boxes[i].y0, rect.y1 < boxes[i].y1]).toEqual([true, true, true, true]));
    expect(card.texts.filter((t) => t.key.includes(":answer")).map((t) => t.text)).toEqual(["Both", "Set aside"]);
    // (one still being laid out is not there yet; one that cannot be drawn is told by its SMILES)
    expect(opened(now, 1, 1, { drawn: () => 0 }).answers.map((a) => a.opacity)).toEqual([0, 0]);
    expect(opened(now, 1, 1, { drawn: () => null }).texts.map((t) => t.text)).toEqual(expect.arrayContaining([...offered.pictures]));
  });

  it("answered, a row's answers go as its drawing does: none stronger, none left at the end, none over the row under it", async () => {
    const now = (await asked(2, 7)).read();
    const strong = (there: number) => {
      const card = opened(now, there, there);
      const key = now.waiting[1].question.key;
      const under = card.drawings.get(key)!.y1;
      const boxes = card.shapes.filter((b) => b.key.includes(":answer"));
      expect(boxes.every((b) => b.kind === "box" && b.y0 > under)).toBe(true);
      return Math.max(0, ...boxes.map((b) => b.opacity!), ...card.answers.map((a) => a.opacity), ...card.texts.filter((t) => t.key.includes(":answer")).map((t) => t.opacity!));
    };
    expect([1, 0.8, 0.5, 0.2].map(strong)).toEqual([1, 0.8, 0.5, 0.2]);
    expect(strong(0)).toBe(0);
  });

  it("over the answers drawn lie unseen buttons: the row's line, two stereoisomers, then Both and Set aside, each by its name", () => {
    const html = renderToStaticMarkup(<ChoiceButtons label="Choose for structure 3" offered={offered} at={{ x: 0, y: 0 }} onShut={() => {}} onPick={() => {}} onPoint={() => {}} />);
    expect(html.match(/<button/g)).toHaveLength(5);
    expect(html).toContain('aria-label="Choose for structure 3" aria-expanded="true"');
    expect(html).toMatch(/Stereoisomer 1 of 2.*Stereoisomer 2 of 2.*Both.*Set aside/);
    expect(html.replace(/<[^>]*>/g, "")).toBe("");
    expect(answersLaid(offered).map((a) => [a.top, a.h])).toEqual([[4, 72], [4, 72], [80, 24], [80, 24]]);
  });

  it("says what each answer drawn is to who does not see it: an N-H's tautomers, the first as drawn; forms; a map by its name", () => {
    const named = (of: Offered["of"], more: Partial<Offered> = {}) =>
      [...renderToStaticMarkup(<ChoiceButtons label="Choose for structure 1" offered={{ pictures: ["a", "b"], words: [["aside", "Set aside"]], of, ...more }} at={{ x: 0, y: 0 }} onShut={() => {}} onPick={() => {}} onPoint={() => {}} />).matchAll(/aria-label="([^"]*)"/g)].slice(1).map(([, name]) => name);
    expect(named("carrier")).toEqual(["Tautomer 1 of 2, as drawn", "Tautomer 2 of 2", "Set aside"]);
    expect(named("hydrogens")).toEqual(["Form 1 of 2", "Form 2 of 2", "Set aside"]);
    expect(named("half")).toEqual(["Stereoisomer 1 of 2", "Stereoisomer 2 of 2", "Set aside"]);
    // (which a row of the card, and the one that answers them all, say of their questions)
    const asks = { kind: "carrier", choices: ["a", "b"], every: 0 } as unknown as Waiting["question"];
    expect([offeredOf({ question: asks } as Waiting).of, offeredAll([{ question: asks }, { question: asks }] as Waiting[])]).toEqual(["carrier", { of: "carrier", pictures: ["a", "b"], words: [["aside", "Set aside"]] }]);
    expect(named("map", { called: ["Map 1: C-O (1-3) formed", "Map 2: C-N (1-4) formed"] })).toEqual(["Map 1: C-O (1-3) formed", "Map 2: C-N (1-4) formed", "Set aside"]);
  });

  it("what is pressed is what is drawn there: each unseen button lies on its own row or answer, none on the next one's", async () => {
    const now = (await asked(2, 7)).read();
    const key = now.waiting[0].question.key;
    const card = opened(now, 1);
    const html = renderToStaticMarkup(<ChoiceButtons label="Choose for structure 1" offered={offered} at={card.choices.get(key)!} onShut={() => {}} onPick={() => {}} onPoint={() => {}} />);
    // (each box as the page has it, in page px: from its layer's place, y down)
    const px = [...html.matchAll(/style="([^"]*)"/g)].map(([, style]) => ["left", "top", "width", "height"].map((k) => parseFloat(style.match(new RegExp(`(?:^|;)${k}:([-\\d.e]+)`))?.[1] ?? "0")));
    const [[x, y], ...buttons] = px;
    const pressed = buttons.map(([left, top, w, h]) => [x + left, y + top, w, h]);
    const boxOf = (part: string) => card.shapes.find((b) => b.key.endsWith(part)) as { x0: number; x1: number; y0: number; y1: number };
    const drawn = [`choice:${key}`, ...answersLaid(offered).map((_a, i) => answerPart(key, i))].map(boxOf).map((b) => [b.x0, -b.y1, b.x1 - b.x0, b.y1 - b.y0].map((v) => v / PX));
    expect(pressed).toHaveLength(5);
    pressed.forEach((box, i) => box.forEach((v, k) => expect(v).toBeCloseTo(drawn[i][k])));
  });

  /** The card with `p` proposed for its first row, as far as it is there. */
  const withProposed = (now: ReturnType<typeof waitingAt>, p: ProposedShown, there = 1, more?: Partial<QuestionCardOf>) =>
    rest(now, { rows: now.waiting.map((w, slot) => ({ key: w.question.key, slot, more: slot ? 0 : there * proposedHigh(p), ...(slot ? {} : { block: there * proposedHigh(p), proposed: p }), place: w.place, said: w.question.said, there: 1, onPage: true })), ...more });

  it("shows what a conversation proposes under its row's choices, drawn, with why, Keep and Discard; the row under it moves down by it", async () => {
    const now = (await asked(2, 7)).read();
    const [first, second] = now.waiting.map((w) => w.question);
    const why = "The procedure beside it names the R compound, and the drawing of the product agrees";
    // (its lengths, in page px: a gap of 4, 6 over and under, a drawing's 46, 14 a line of why)
    expect(whyLines(why).join(" ")).toBe(why);
    expect(whyLines(why).length).toBeGreaterThan(1);
    const p = { choice: first.choices[0], why };
    expect(proposedHigh(p)).toBe(4 + 12 + 46 + 14 * whyLines(why).length);
    const [card, plain] = [withProposed(now, p), rest(now)];
    expect(plain.rect.y0 - card.rect.y0).toBeCloseTo(proposedHigh(p) * PX);
    expect(plain.drawings.get(second.key)!.y1 - card.drawings.get(second.key)!.y1).toBeCloseTo(proposedHigh(p) * PX);
    expect(card.answers.map((a) => a.choice)).toEqual([first.choices[0]]);
    const said = card.texts.map((t) => t.text);
    expect(said).toEqual(expect.arrayContaining([...whyLines(why), "Keep", "Discard"]));
    // (kept and discarded by itself: each where its word is, inside the card, clear of the row's choices)
    const parts = card.regions.map((r) => r.part);
    expect(parts).toEqual(expect.arrayContaining([`keep:${first.key}`, `discard:${first.key}`]));
    expect(parts).not.toContain(`keep:${second.key}`);
    const box = (part: string) => (card.regions.find((r) => r.part === part) as { rect: Rect }).rect;
    expect(box(`keep:${first.key}`).x1).toBeLessThanOrEqual(box(`discard:${first.key}`).x0);
    expect(box(`keep:${first.key}`).y1).toBeLessThanOrEqual(box(`choice:${first.key}`).y0);
    expect(box(`keep:${first.key}`).y0).toBeGreaterThanOrEqual(card.drawings.get(second.key)!.y1);
    // (the answers there are, not out, take none of its room)
    const shut = rest(now, { rows: [{ key: first.key, slot: 0, more: proposedHigh(p), block: proposedHigh(p), proposed: p, out: 0, offered: { pictures: first.choices, words: [] }, place: 0, said: first.said, there: 1, onPage: true }], count: 1 });
    expect(shut.answers.map((a) => a.key)).toEqual([`proposed:${first.key}:${first.choices[0]}`]);
    // (on its way out: weaker, and nothing of it to press)
    expect(withProposed(now, p, 0.4).regions.map((r) => r.part)).not.toContain(`keep:${first.key}`);
  });

  it("says why a question was left open, with nothing to keep; and an answer in words by its words", async () => {
    const now = (await asked(1, 1)).read();
    const key = now.waiting[0].question.key;
    const open = withProposed(now, { why: "Nothing on the page tells" });
    expect(open.texts.map((t) => t.text)).toEqual(expect.arrayContaining(["Left open", "Nothing on the page tells"]));
    expect(open.regions.map((r) => r.part)).not.toContain(`keep:${key}`);
    const both = withProposed(now, { choice: "every", name: "Both" });
    expect([both.texts.map((t) => t.text).includes("Both"), both.answers.length]).toEqual([true, 0]);
  });

  it("at its foot hands its questions to a conversation, or takes them back, and keeps or discards all that is proposed", async () => {
    const now = (await asked(2, 7)).read();
    const hand = { there: 1, handed: 0, with: "Conversation 1", more: 0, offered: { pictures: [], words: [["1", "Conversation 1"]] as const } };
    const to = rest(now, { foot: { all: { there: 0, n: 0 }, hand } });
    expect(rest(now).rect.y0 - to.rect.y0).toBeCloseTo(FOOT.line * PX);
    expect(to.texts.map((t) => t.text)).toContain("Hand to a conversation");
    expect(to.regions.map((r) => r.part)).toContain("choice:hand");
    const back = rest(now, { foot: { all: { there: 1, n: 2 }, hand: { ...hand, handed: 1 } } });
    expect(rest(now).rect.y0 - back.rect.y0).toBeCloseTo(2 * FOOT.line * PX);
    expect(back.texts.map((t) => t.text)).toEqual(expect.arrayContaining(["2 answers proposed", "Keep all", "Discard all", "With Conversation 1", "Take back"]));
    const parts = back.regions.map((r) => r.part);
    expect(parts).toEqual(expect.arrayContaining(["keep:all", "discard:all", "back"]));
    expect(parts).not.toContain("choice:hand");
    // (each line of it under the last row)
    const last = back.drawings.get(now.waiting[1].question.key)!;
    expect(back.regions.filter((r) => ["keep:all", "back"].includes(r.part)).every((r) => "rect" in r && r.rect.y1 < last.y0 && r.rect.y0 >= back.rect.y0)).toBe(true);
  });

  it("stands in a scene: its rows' structures drawn by the page's layers, over the card and under its words", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    extend(THREE as never);
    const { doc, step, read } = await asked(2, 7);
    const { waiting, of } = read();
    const page: DrawnLayout = { atoms: [], bonds: [], opts, layout: lay({ atoms: [], bonds: [] }), laidAt: 20 };
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    let scene!: THREE.Object3D;
    let frame!: (t: number) => void;
    await act(async () => {
      await root.configure({ gl: nothingDrawn(new Map()) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      const at = root.render(
        <EditorProvider tabId="questions-scene" document={doc}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <DrawnLayoutContext.Provider value={page}>
              <PageHits>
                <QuestionCard2D step={step} x={0} y={0} waiting={waiting} of={of} order={106} onAnswer={() => {}} onHand={() => {}} onSettle={() => {}} holding={[1]} handed={1} proposed={{ [waiting[0].question.key]: { choice: "every", why: "Asked for", by: 1, at: 1 } }} />
              </PageHits>
            </DrawnLayoutContext.Provider>
          </DrawnZoomContext.Provider>
        </EditorProvider>,
      );
      scene = at.getState().scene;
      frame = (t) => at.getState().advance(t);
    });
    mounted.push(() => act(async () => void root.unmount()));
    await act(async () => frame(0.016));
    const inks: THREE.Mesh[] = [];
    scene.traverse((o) => void (o.userData.orderWas != null && inks.push(o as THREE.Mesh)));
    // (each row's highlights, bonds, joins and wedges)
    expect(inks.length).toBeGreaterThanOrEqual(4);
    expect(inks.every((o) => o.renderOrder > 106 && o.renderOrder < 107 && (o.material as THREE.Material).transparent)).toBe(true);
    // (what each row is about in a selected atom's light, and nothing in another: the fills, which alone have a colour at each corner)
    const fills = inks.map((o) => o.geometry.getAttribute("color")).filter((c) => c?.itemSize === 4);
    const light = new THREE.Color(SELECTION_SHADE);
    expect(fills.length).toBeGreaterThanOrEqual(2);
    for (const c of fills) for (let i = 0; i < c.count; i++) expect([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(4))).toEqual([light.r, light.g, light.b].map((v) => v.toFixed(4)));
  });

  /** Rows answered, each `more` page px taller than closed. */
  const hadRows = (more: readonly number[]): AnsweredRow[] => more.map((m, slot) => ({ key: answeredKey(`q${slot}`), slot, more: m, place: slot + 4, said: "1 stereocentre not specified", there: 1, onPage: true, answer: slot === 1 ? { choice: "aside", name: "Set aside", drawn: false } : { choice: "C[C@H](O)CO", name: "Stereoisomer 1 of 2", drawn: true } }));
  const folded = { there: 1, n: 3, out: 0, rows: [], count: 0, paged: 0, earlier: 0, later: 0 };

  it("folds those answered under one line at its foot, as tall as is kept clear of; where none waits it is that line alone", async () => {
    const { read } = await asked(2, 7);
    const card = rest(read(), { answered: folded });
    const said = card.texts.map((t) => t.text);
    expect([said[0], said.filter((t) => t === "3 answered").length]).toEqual(["Which stereoisomer?", 1]);
    expect(card.rect.y1 - card.rect.y0).toBeCloseTo(askedHigh(2, FOOT.line), 9);
    const part = (c: ReturnType<typeof rest>, down: number) => hitAt([c.regions], 30 * PX, -down * PX, 1)?.part;
    const high = (c: ReturnType<typeof rest>) => (c.rect.y1 - c.rect.y0) / PX;
    expect(part(card, high(card) - ASKED.pad - FOOT.line / 2)).toBe("answered");
    const alone = rest({ waiting: [], answered: [], of: 7 }, { answered: folded, head: 0 });
    expect([alone.texts.map((t) => t.text), alone.icons.map((i) => i.icon), part(alone, ASKED.pad + 10)]).toEqual([["3 answered"], ["chevron-down"], "answered"]);
    expect(alone.rect.y1 - alone.rect.y0).toBeCloseTo(askedHigh(0, FOOT.line), 9);
    expect(high(alone)).toBe(2 * ASKED.pad + FOOT.line);
  });

  it("says an answer whole on its closed line, on the lines that takes: the row's chevron, its answers and the rows under it lower by them", () => {
    const name = "C-O (12-3) broken, C-N (12-24) formed, C=O (7-8) to C-O, C-C (7-19) formed, N-H (24-31) broken";
    const more = lineOver(name);
    expect([lineWords(name).length > 1, more, lineOver("Set aside")]).toEqual([true, (lineWords(name).length - 1) * ANSWERS.line, 0]);
    const nothing = { waiting: [], answered: [], of: 7 };
    const card = (line: number) => rest(nothing, { head: 0, answered: { ...folded, out: 1, count: 3, rows: hadRows([0, line, 0]).map((r, i) => (i === 1 ? { ...r, line, answer: { choice: "map", name, drawn: false } } : r)) } });
    const [long, short] = [card(more), card(0)];
    const part = `choice:${answeredKey("q1")}`;
    const lines = long.texts.filter((t) => t.key.includes(part));
    expect(lines.map((t) => t.text).join(" ")).toBe(name);
    const box = (c: typeof long, of = part) => c.regions.flatMap((r) => (r.part === of && "rect" in r && r.rect ? [r.rect] : []))[0];
    for (const t of lines) {
      expect(textWidth(t.text, 11) * PX).toBeLessThan(box(long).x1 - t.x);
      expect([t.y < box(long).y1, t.y > box(long).y0, t.opacity]).toEqual([true, true, 1]);
    }
    expect([box(long).y1 - box(long).y0, box(short).y1 - box(short).y0].map((h) => h / PX)).toEqual([expect.closeTo(ASKED.choice + more, 9), expect.closeTo(ASKED.choice, 9)]);
    // (the row under it, by as much; none above it)
    const under = (c: typeof long, i: number) => box(c, `choice:${answeredKey(`q${i}`)}`).y1 / PX;
    expect([under(short, 0) - under(long, 0), under(short, 2) - under(long, 2)]).toEqual([expect.closeTo(0, 9), expect.closeTo(more, 9)]);
    expect((long.rect.y1 - long.rect.y0 - short.rect.y1 + short.rect.y0) / PX).toBeCloseTo(more, 9);
  });

  it("eased open, has their rows under that line, each with the answer it has - drawn, or in words -, its choices on it; and the way to more", async () => {
    const offered: Offered = { of: "stereo", pictures: ["C[C@H](O)CO", "C[C@@H](O)CO"], words: [["every", "Both"], ["aside", "Set aside"]] };
    const taller = answersHigh(linesOf(offered));
    const rows = hadRows([0, taller, 0]).map((r, i) => (i === 1 ? { ...r, out: 1, offered } : r));
    const nothing = { waiting: [], answered: [], of: 7 };
    const open = rest(nothing, { head: 0, answered: { ...folded, n: 5, out: 1, rows, count: 3, paged: 1, later: 2 } });
    const said = open.texts.map((t) => t.text);
    expect(said).toEqual(expect.arrayContaining(["5 answered", "5", "6", "7", "Stereoisomer 1 of 2", "Set aside", "Later \u00b7 2 more"]));
    expect(said).not.toContain("Choose...");
    const high = (c: ReturnType<typeof rest>) => (c.rect.y1 - c.rect.y0) / PX;
    expect(high(open)).toBeCloseTo(2 * ASKED.pad + FOOT.line + 3 * ASKED.row + taller + ASKED.more, 9);
    // (what each was answered beside its structure where that is drawn, and the one answered in words with what was open in it)
    const mine = (i: number) => open.answers.filter((a) => a.row === answeredKey(`q${i}`));
    expect([mine(0).map((a) => a.choice), mine(1).map((a) => a.choice), said.join(" ")]).toEqual([["C[C@H](O)CO"], offered.pictures, expect.stringContaining("1 stereocentre not")]);
    expect(mine(0)[0].rect.x0).toBeGreaterThan(open.drawings.get(answeredKey("q0"))!.x1);
    // (the answer it has, lit among its choices, and no other)
    expect(open.shapes.flatMap((s) => (s.kind === "box" && s.fill === COLORS.lightBase ? [s.key] : []))).toEqual([`asked:1:${answerPart(answeredKey("q1"), 3)}`]);
    // (on its way: nothing of a row there is no room for yet, nothing past the card's end that can be seen)
    for (const out of [0.1, 0.3, 0.5, 0.8]) {
      const half = rest(nothing, { head: 0, answered: { ...folded, n: 5, out, rows, count: 3, paged: 1, later: 2 } });
      expect(high(half)).toBeCloseTo(2 * ASKED.pad + FOOT.line + out * (3 * ASKED.row + taller + ASKED.more), 9);
      for (const [key, r] of half.drawings) if (r.y0 < half.rect.y0) expect(half.strong.get(key)).toBe(0);
    }
  });

  it("with all answered shows none of them till its line is pressed, and folds them away as it is pressed again", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    extend(THREE as never);
    const { doc, step, read } = await asked(2, 7);
    const all = read().waiting.map((w) => w.question);
    doc.edit("answer", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === step ? { ...s, answers: Object.fromEntries(all.map((q) => [q.key, { choice: "aside", at: 2 }])) } : s)) }));
    const { answered, of } = read();
    const page: DrawnLayout = { atoms: [], bonds: [], opts, layout: lay({ atoms: [], bonds: [] }), laidAt: 20 };
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const heard = new Map<string, (e: unknown) => void>();
    const up = new Set<(e: unknown) => void>();
    const was = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { addEventListener: (type: string, f: (e: unknown) => void) => void (type === "pointerup" && up.add(f)), removeEventListener: (_type: string, f: (e: unknown) => void) => void up.delete(f) };
    mounted.push(async () => void ((globalThis as { window?: unknown }).window = was));
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16));
    vi.stubGlobal("cancelAnimationFrame", clearTimeout);
    mounted.push(async () => void vi.unstubAllGlobals());
    const root = createRoot(canvas);
    let scene!: THREE.Object3D;
    let state!: () => { advance: (t: number) => void; gl: { domElement: unknown } };
    await act(async () => {
      await root.configure({ gl: nothingDrawn(heard) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      const at = root.render(
        <EditorProvider tabId="answered-scene" document={doc}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <DrawnLayoutContext.Provider value={page}>
              <PageHits>
                <QuestionCard2D step={step} x={0} y={0} waiting={[]} answered={answered} of={of} order={106} onAnswer={() => {}} />
              </PageHits>
            </DrawnLayoutContext.Provider>
          </DrawnZoomContext.Provider>
        </EditorProvider>,
      );
      scene = at.getState().scene;
      state = at.getState as never;
    });
    mounted.unshift(() => act(async () => void root.unmount()));
    const settle = async () => {
      for (let i = 0; i < 12; i++) await act(async () => (await new Promise((r) => setTimeout(r, 40)), state().advance(i)));
    };
    const drawn = () => {
      let n = 0;
      scene.traverse((o) => void (o.userData.orderWas != null && n++));
      return n;
    };
    const press = async () => {
      const at = { clientX: 400 + 30 * PX, clientY: 300 + (ASKED.pad + FOOT.box / 2) * PX, button: 0, buttons: 1, target: state().gl.domElement, preventDefault: () => undefined, stopImmediatePropagation: () => undefined, stopPropagation: () => undefined };
      await act(async () => heard.get("pointerdown")!(at));
      await act(async () => [...up].forEach((f) => f(at)));
      await settle();
    };
    await settle();
    expect(drawn()).toBe(0);
    await press();
    expect(drawn()).toBeGreaterThanOrEqual(4);
    await press();
    expect(drawn()).toBe(0);
  }, measured(1_650));

  it("eases the view along for answers opened past the canvas's edge, as far as they lie past it, and leaves it where they are all seen", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    extend(THREE as never);
    /** Where the view goes as the first row's choices are pressed, the card's top `down` px under the canvas's: by how much, in px, and how tall the row is then. */
    const opened = async (down: number) => {
      const { doc, step, read } = await asked(1, 7);
      const { waiting, of } = read();
      const heard = new Map<string, (e: unknown) => void>();
      const up = new Set<(e: unknown) => void>();
      vi.stubGlobal("window", { addEventListener: (type: string, f: (e: unknown) => void) => void (type === "pointerup" && up.add(f)), removeEventListener: (_type: string, f: (e: unknown) => void) => void up.delete(f) });
      vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16));
      vi.stubGlobal("cancelAnimationFrame", clearTimeout);
      const root = createRoot({ style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement);
      const page: DrawnLayout = { atoms: [], bonds: [], opts, layout: lay({ atoms: [], bonds: [] }), laidAt: 20 };
      let state!: () => { advance: (t: number) => void; camera: THREE.OrthographicCamera; gl: { domElement: unknown } };
      const y = (300 - down) * PX;
      await act(async () => {
        await root.configure({ gl: nothingDrawn(heard) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 1 / PX, position: [0, 0, 10] } });
        state = root.render(
          <EditorProvider tabId="opened-past" document={doc}>
            <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
              <DrawnLayoutContext.Provider value={page}>
                <PageHits>
                  <QuestionCard2D step={step} x={0} y={y} waiting={waiting} of={of} order={106} onAnswer={() => {}} />
                </PageHits>
              </DrawnLayoutContext.Provider>
            </DrawnZoomContext.Provider>
          </EditorProvider>,
        ).getState as never;
      });
      const settle = async () => {
        for (let i = 0; i < 12; i++) await act(async () => (await new Promise((r) => setTimeout(r, 40)), state().advance(i)));
      };
      await settle();
      const choice = ASKED.head + ASKED.pad + CHOICE_AT.row + ASKED.choice / 2;
      const at = { clientX: 400 + ASKED_W / PX / 2, clientY: down + choice, button: 0, buttons: 1, target: state().gl.domElement, preventDefault: () => undefined, stopImmediatePropagation: () => undefined, stopPropagation: () => undefined };
      await act(async () => heard.get("pointerdown")!(at));
      await act(async () => [...up].forEach((f) => f(at)));
      await settle();
      const goal = viewGoalOf(state().camera);
      await act(async () => void root.unmount());
      vi.unstubAllGlobals();
      return goal;
    };
    expect(await opened(20)).toBeUndefined();
    const goal = (await opened(500))!;
    expect(goal.x).toBe(0);
    // (down the page: what lay under the canvas's lower edge comes up)
    expect(goal.y).toBeLessThan(-40 * PX);
    expect(goal.zoom).toBeCloseTo(1 / PX, 9);
  }, measured(2_250));

  it("is kept clear of by a card put down after it", async () => {
    const { doc } = await asked(3, 7);
    const top = -CARD_TALL - ASKED_GAP;
    const p = placeCard(doc.getState(), 0, top - PX);
    // (beside it, or under it - where the step's card alone would have left the place asked for)
    expect(p.x >= ASKED_W || p.y <= top - askedHigh(3)).toBe(true);
  });

  it("is kept clear of folded, too, where all are answered", async () => {
    const { doc, step, read } = await asked(3, 7);
    const all = read().waiting.map((w) => w.question);
    doc.edit("answer", (d) => ({ ...d, steps: d.steps!.map((s) => (s.id === step ? { ...s, answers: Object.fromEntries(all.map((q) => [q.key, { choice: "every", at: 2 }])) } : s)) }));
    expect([read().waiting.length, read().answered.length]).toEqual([0, 3]);
    const top = -CARD_TALL - ASKED_GAP;
    const p = placeCard(doc.getState(), 0, top - PX);
    expect(p.x >= ASKED_W || p.y <= top - askedHigh(0, FOOT.line)).toBe(true);
  });
});
