/**
 * Compounds and their numbers in words, through the real components (docs/EDITOR-2D.md, *Numbers in words*): lit together, eased in and
 * out, nothing left of the light once it is out, and only the words it is on drawn again, on a page of hundreds; and written anew, eased.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend, _roots, type RootState } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnClock, DrawnClockContext, DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { captionWords } from "../../../../lib/chem/captions";
import { labelSetOf, type TextItem } from "../../../../lib/chem/layout2d";
import { placesAbout } from "../utils/numbersLit";
import Captions2D from "./Captions2D";
import { POINTED_SHADE } from "./selectionShade";
import { measured } from "../../../../testing/timeouts";

const io = vi.hoisted(() => ({ drawn: [] as string[] }));
// (what is set, where it is drawn: told drawn at once)
vi.mock("./Labels2D", async () => {
  const { useLayoutEffect, createElement } = await import("react");
  return {
    WholeTexts2D: ({ texts, onDrawn, opacity }: { texts: readonly TextItem[]; onDrawn?: (t: readonly TextItem[]) => void; opacity?: { readonly current: number } }) => {
      io.drawn.push(texts.map((t) => t.text).join(" "));
      // eslint-disable-next-line react-hooks/exhaustive-deps -- told once for each set of letters
      useLayoutEffect(() => onDrawn?.(texts), [JSON.stringify(texts)]);
      return createElement("group", { userData: { texts, opacity } });
    },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  io.drawn.length = 0;
  vi.restoreAllMocks();
});

/** A renderer that draws nothing: every call answered, nothing done. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const domElement = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));

/** Two compounds, methanol numbered 1 and methylamine 2, and `n` lines of words, "from 1 to 2" each, both numbers tied. */
async function page(n: number) {
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const g = globalThis as Record<string, unknown>;
  const before = g.window;
  g.window = { addEventListener: () => undefined, removeEventListener: () => undefined, requestAnimationFrame: () => 1, cancelAnimationFrame: () => undefined, setTimeout: () => 0, clearTimeout: () => undefined };
  gone.push(() => void (g.window = before));
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const compounds = ["O", "N"].map((el, i) => {
    const [a, b] = [st().addAtom(20 * i, -20, "C"), st().addAtom(20 * i + 1.8, -20, el)];
    st().addBond(a, b);
    st().addCaption(String(i + 1), 20 * i + 0.9, -23, undefined, undefined, undefined, undefined, { of: { atom: a } });
    return [a, b];
  });
  const words = Array.from({ length: n }, (_, i) =>
    st().addCaption("from 1 to 2", 14 * (i % 10), 3 * Math.floor(i / 10), undefined, undefined, undefined, undefined, { marks: [{ from: 5, to: 6, of: compounds[0][0] }, { from: 10, to: 11, of: compounds[1][0] }] }),
  );
  st().clearSel();
  const el = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(el);
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  // (what the page's moves are drawn by, told of each frame before it is drawn, as components/DrawnLayout does)
  const moves = new DrawnClock();
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <DrawnClockContext.Provider value={moves}>
              <Captions2D />
            </DrawnClockContext.Provider>
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(el)!.store.getState();
  let t = 0;
  const frames = async (k: number) => {
    for (let i = 0; i < k; i++) {
      clock += 1000 / 60;
      t += 1 / 60;
      await act(async () => void (moves.tick(1 / 60, false) && moves.tell()));
      await act(async () => three.advance(t, true));
    }
  };
  /** The sets of letters of some words: in the group within theirs that their letters are set about (a table's go on about where its middle was). */
  const textsIn = (o: THREE.Object3D) => o.children.flatMap((x) => x.children.filter((y) => y.userData.texts));
  /** The words `id` on the page: what is drawn of them, and their hold's handlers. */
  const groupOf = (id: number) => {
    const c = st().captions.find((x) => x.id === id)!;
    let at: THREE.Object3D | null = null;
    three.scene.traverse((o) => {
      if (o.children.some((x) => x.children.some((y) => y.userData.texts)) && Math.abs(o.position.x - c.x) < 1e-9 && Math.abs(o.position.y - c.y) < 1e-9) at = o;
    });
    return at! as THREE.Object3D;
  };
  /** The light behind letters of the words `id`: where across, from their middle, and how strong. */
  const letters = (id: number) =>
    groupOf(id).children.flatMap((m) => (m instanceof THREE.Mesh && m.renderOrder === 5 ? [{ x: m.position.x, wide: m.scale.x, strength: (m.material as THREE.MeshBasicMaterial).opacity }] : []));
  type Handlers = { onPointerOver(): void; onPointerMove?(e: { point: { x: number; y: number } }): void; onPointerOut(): void };
  const hold = (id: number) => {
    let h: Handlers | null = null;
    groupOf(id).traverse((o) => {
      const own = (o as unknown as { __r3f?: { handlers?: Handlers } }).__r3f?.handlers;
      if (own && "onPointerOver" in own && "onPointerOut" in own && !h) h = own;
    });
    return h! as Handlers;
  };
  /** The pointer on the words `id`, `x` from their middle. */
  const point = async (id: number, x: number) => {
    const c = st().captions.find((q) => q.id === id)!;
    await act(async () => (hold(id).onPointerOver(), hold(id).onPointerMove?.({ point: { x: c.x + x, y: c.y } })));
  };
  /** The shade under compounds: how many of its discs and bands there are, and how near the first is to its whole colour. */
  const shade = () => {
    const parts: THREE.InstancedMesh[] = [];
    three.scene.traverse((o) => void (o instanceof THREE.InstancedMesh && parts.push(o)));
    const [white, whole, now] = [new THREE.Color("#ffffff"), new THREE.Color(POINTED_SHADE), new THREE.Color()];
    const first = parts.find((m) => m.count > 0);
    if (first) first.getColorAt(0, now);
    return { parts: parts.reduce((k, m) => k + m.count, 0), strength: first ? (white.r - now.r) / (white.r - whole.r) : 0 };
  };
  /** What is drawn of the words `id`: each text, where across and up from the page's middle, and how strong - none fainter than nothing. */
  const drawn = (id: number) => {
    const g = groupOf(id);
    return textsIn(g).flatMap((o) =>
      (o.userData.texts as TextItem[]).flatMap((t) => {
        const about = o.parent!.position;
        const strength = (o.userData.opacity as { current: number } | undefined)?.current ?? 1;
        return strength > 0 ? [{ text: t.text, x: g.position.x + about.x + t.x, y: g.position.y + about.y + t.y, strength }] : [];
      }),
    );
  };
  return { doc, store, st, compounds, drawn, words, frames, letters, hold, point, shade };
}

describe("compounds and their numbers in words, lit together", () => {
  it("the pointer on a number: its letters' light and its compound's shade come eased, and go eased, nothing left", async () => {
    const p = await page(1);
    const [id] = p.words;
    expect([p.letters(id), p.shade().parts]).toEqual([[], 0]);
    const places = placesAbout(p.st().captions.find((x) => x.id === id)!, opts.fontPx, labelSetOf(opts), { w: 0, h: 0 });
    // (on "from" first: no number, no compound)
    await p.point(id, places.at[2].x);
    await p.frames(3);
    expect([p.letters(id), p.shade().parts]).toEqual([[], 0]);
    await p.point(id, (places.at[10].x + places.at[11].x) / 2);
    await p.frames(3);
    const way = { letters: p.letters(id), shade: p.shade() };
    expect(way.letters).toHaveLength(1);
    expect(way.letters[0].x).toBeCloseTo((places.at[10].x + places.at[11].x) / 2, 6);
    expect(way.letters[0].strength).toBeGreaterThan(0);
    expect(way.letters[0].strength).toBeLessThan(0.3);
    expect(way.shade.parts).toBe(3);
    expect(way.shade.strength).toBeGreaterThan(0);
    expect(way.shade.strength).toBeLessThan(1);
    await p.frames(90);
    expect(p.letters(id)[0].strength).toBe(0.3);
    expect(p.shade().strength).toBeCloseTo(1, 2);
    await act(async () => p.hold(id).onPointerOut());
    await p.frames(3);
    expect(p.letters(id)[0].strength).toBeGreaterThan(0);
    expect(p.letters(id)[0].strength).toBeLessThan(0.3);
    await p.frames(90);
    expect([p.letters(id), p.shade().parts]).toEqual([[], 0]);
  });

  it("a compound selected and deleted: the light on its number goes out eased, the number plain letters by then", async () => {
    const p = await page(1);
    const [id] = p.words;
    await act(async () => p.st().setSel({ atoms: new Set(p.compounds.flat()), bonds: new Set() }));
    await p.frames(90);
    await act(async () => p.st().deleteSelection());
    expect(p.st().captions.map((c) => [c.text, c.marks?.some((m) => m.of != null) ?? false])).toEqual([["from 1 to 2", false]]);
    await p.frames(3);
    const on = p.letters(id).map((l) => l.strength);
    expect(on).toHaveLength(2);
    for (const s of on) expect(s > 0 && s < 0.3).toBe(true);
    await p.frames(90);
    expect(p.letters(id)).toEqual([]);
  });

  it("a compound selected lights its number in each of 300 words, and in a talk none; the pointer from one to another draws only those two again", async () => {
    const p = await page(300);
    await act(async () => p.st().setSel({ atoms: new Set(p.compounds[1]), bonds: new Set() }));
    await p.frames(90);
    expect(p.words.map((id) => p.letters(id).map((l) => l.strength))).toEqual(p.words.map(() => [0.3]));
    await act(async () => p.store.setState({ presenting: { at: 0 } }));
    await p.frames(90);
    expect(p.words.flatMap((id) => p.letters(id))).toEqual([]);
    await act(async () => p.store.setState({ presenting: null }));
    await p.frames(90);
    expect(p.letters(p.words[299])).toHaveLength(1);
    await act(async () => p.st().clearSel());
    await p.frames(90);
    expect(p.words.flatMap((id) => p.letters(id))).toEqual([]);
    const [a, b] = [p.words[7], p.words[200]];
    await p.point(a, 0.1);
    await p.frames(60);
    io.drawn.length = 0;
    await act(async () => p.hold(a).onPointerOut());
    await p.point(b, 0.1);
    // (each a few times at most - the pointer off it, on it, its light in place - and none of the other 298)
    expect(io.drawn.length).toBeGreaterThan(0);
    expect(io.drawn.length).toBeLessThanOrEqual(6);
  }, measured(1_200));
});

describe("compounds' numbers written anew", () => {
  const numberOf = (p: Awaited<ReturnType<typeof page>>, i: number) => p.st().captions.find((c) => c.number && c.of && "atom" in c.of && c.of.atom === p.compounds[i][0])!.id;
  /** The words set as they are to stand, each on its own. */
  const stand = (p: Awaited<ReturnType<typeof page>>, id: number) => {
    const c = p.st().captions.find((x) => x.id === id)!;
    return captionWords(c.text, c.x, c.y, opts.fontPx, labelSetOf(opts), c.width, c.align, c.marks).items.map((t) => ({ text: t.text, x: t.x }));
  };

  it("under its structure and in words alike: the old letters fade as the new come, the words about them go to their places, and one set of words is left", async () => {
    const p = await page(1);
    const [id] = p.words;
    const under = numberOf(p, 1);
    await p.frames(3);
    const was = stand(p, id);
    await act(async () => p.st().updateCaption(under, { text: "12" }));
    expect(p.st().captions.find((c) => c.id === id)!.text).toBe("from 1 to 12");
    const to = stand(p, id);
    // (wider by a digit, about its middle)
    expect(to[0].x).toBeLessThan(was[0].x);
    await p.frames(3);
    const way = [p.drawn(under), p.drawn(id)];
    const strengthOf = (all: ReturnType<typeof p.drawn>, text: string) => all.find((t) => t.text === text)!.strength;
    for (const all of way) {
      expect(strengthOf(all, "2")).toBeGreaterThan(0);
      expect(strengthOf(all, "2")).toBeLessThan(1);
      expect(strengthOf(all, "2") + strengthOf(all, "12")).toBeCloseTo(1, 9);
    }
    // (alike: as far at the same frame)
    expect(strengthOf(way[1], "12")).toBeCloseTo(strengthOf(way[0], "12"), 9);
    expect(way[0].map((t) => t.text).sort()).toEqual(["12", "2"]);
    expect(way[1].map((t) => t.text).sort()).toEqual(["1", "12", "2", "from", "to"]);
    const from = way[1].find((t) => t.text === "from")!;
    expect(from.strength).toBe(1);
    expect(from.x).toBeLessThan(was[0].x);
    expect(from.x).toBeGreaterThan(to[0].x);
    await p.frames(90);
    expect(p.drawn(id)).toHaveLength(1);
    expect(p.drawn(id)[0]).toMatchObject({ text: "from 1 to 12", strength: 1 });
    expect(p.drawn(under).map((t) => [t.text, t.strength])).toEqual([["12", 1]]);
    // (and back, by an undo)
    await act(async () => p.doc.undo());
    await p.frames(3);
    expect(strengthOf(p.drawn(id), "12")).toBeLessThan(1);
    await p.frames(90);
    expect(p.drawn(id).map((t) => [t.text, t.strength])).toEqual([["from 1 to 2", 1]]);
  });

  it("in a table's cell: the number goes over in its cell, the other cells to their places, and the table is left whole", async () => {
    const p = await page(1);
    let id = 0;
    await act(async () => {
      id = p.st().addCaption("no.\tyield\n2\t92", 60, 40, undefined, undefined, undefined, undefined, { grid: {}, marks: [{ from: 10, to: 11, of: p.compounds[1][0] }] });
    });
    await p.frames(60);
    const whole = p.drawn(id);
    expect(whole.map((t) => t.text)).toEqual(["no.", "yield", "2", "92"]);
    await act(async () => p.st().updateCaption(numberOf(p, 1), { text: "123ab" }));
    await p.frames(3);
    const way = p.drawn(id);
    expect(way.map((t) => t.text).sort()).toEqual(["123ab", "2", "92", "no.", "yield"]);
    const strength = (text: string) => way.find((t) => t.text === text)!.strength;
    expect(strength("2") + strength("123ab")).toBeCloseTo(1, 9);
    expect([strength("no."), strength("92")]).toEqual([1, 1]);
    await p.frames(90);
    const now = p.drawn(id);
    expect(now.map((t) => [t.text, t.strength])).toEqual([["no.", 1], ["yield", 1], ["123ab", 1], ["92", 1]]);
    // (a wider column: the one after it further along, and on its way there in between)
    const x = (all: typeof way, text: string) => all.find((t) => t.text === text)!.x;
    expect(x(way, "92")).toBeGreaterThan(x(whole, "92"));
    expect(x(way, "92")).toBeLessThan(x(now, "92"));
  });

  it("words changed otherwise are there at once, as they were", async () => {
    const p = await page(1);
    const [id] = p.words;
    await act(async () => p.st().updateCaption(id, { text: "with 1 to 2", marks: [{ from: 5, to: 6, of: p.compounds[0][0] }, { from: 10, to: 11, of: p.compounds[1][0] }] }));
    await p.frames(1);
    expect(p.drawn(id).map((t) => [t.text, t.strength])).toEqual([["with 1 to 2", 1]]);
  });

  it("of 300 words numbered 3 for 2, none is drawn again on the way but as it begins and ends", async () => {
    const p = await page(300);
    await p.frames(3);
    await act(async () => p.st().updateCaption(numberOf(p, 1), { text: "3" }));
    await p.frames(3);
    io.drawn.length = 0;
    await p.frames(3);
    expect(io.drawn).toEqual([]);
    await p.frames(90);
    expect(p.words.map((id) => p.drawn(id).map((t) => [t.text, t.strength]))).toEqual(p.words.map(() => [["from 1 to 3", 1]]));
  }, measured(1_500));
});
