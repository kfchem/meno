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
import { questionOf, waitingAt } from "../workflow/asked";
import { answerLines, answersHigh, ASKED, ASKED_GAP, ASKED_W, askedHigh, firstShown, rowsLaid } from "../workflow/askedCard";
import { placeCard } from "../workflow/place";
import { CARD_TALL, PX } from "../workflow/look";
import { hitAt } from "../pageGl/hits";
import PageHits from "../pageGl/PageHits";
import { questionCard, type QuestionCardOf } from "../pageGl/questionCard";
import { DrawnLayoutContext, drawnZoomOf, DrawnZoomContext, type DrawnLayout } from "./drawnLayoutContext";
import { fittedModel } from "./fittedModel";
import QuestionCard2D, { OpenChoices } from "./QuestionCard2D";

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
    expect(card.texts.map((t) => t.text)).toEqual(["Which stereoisomer?", "2 of 7 structures to answer", "1", "1 stereocentre not specified", "Choose...", "2", "1 stereocentre not specified", "Choose..."]);
    expect(card.icons.map((i) => i.icon)).toEqual(["warning", "chevron-down", "chevron-down"]);
    // (as tall as what is put on the page keeps clear of, and all of it inside)
    expect(card.rect.y1 - card.rect.y0).toBeCloseTo(askedHigh(2), 9);
    const inside = (r: { x0: number; y0: number; x1: number; y1: number }) => r.x0 >= card.rect.x0 && r.x1 <= card.rect.x1 && r.y0 >= card.rect.y0 && r.y1 <= card.rect.y1;
    expect([...card.drawings.values()].every(inside)).toBe(true);
  });

  it("of ninety that wait among a hundred shows three, one row to answer them all, and how many more", async () => {
    const { read } = await asked(90, 100);
    const { waiting, of } = read();
    const card = rest({ waiting, of });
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
  });

  it("an open row's answers are HTML: two stereoisomers, then Both and Set aside, each a button by its name", () => {
    const html = renderToStaticMarkup(
      <OpenChoices label="Choose for structure 3" offered={{ pictures: ["C[C@H](O)CO", "C[C@@H](O)CO"], words: [["every", "Both"], ["aside", "Set aside"]] }} level={1} open onShut={() => {}} onPick={() => {}} picture={(s) => s} />,
    );
    expect(html.match(/<button/g)).toHaveLength(5);
    expect(html).toContain('aria-label="Choose for structure 3" aria-expanded="true"');
    expect(html).toContain("grid-template-rows:72px 24px");
    expect(html).toMatch(/Stereoisomer 2 of 2.*Both.*Set aside/);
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
                <QuestionCard2D step={step} x={0} y={0} waiting={waiting} of={of} order={106} onAnswer={() => {}} />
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
  });

  it("is kept clear of by a card put down after it", async () => {
    const { doc } = await asked(3, 7);
    const top = -CARD_TALL - ASKED_GAP;
    const p = placeCard(doc.getState(), 0, top - PX);
    // (beside it, or under it - where the step's card alone would have left the place asked for)
    expect(p.x >= ASKED_W || p.y <= top - askedHigh(3)).toBe(true);
  });
});
