/**
 * Words on the page changed by no hand (./wordsAnew; docs/LOOK.md, *Motion*): what they say, their size and colour, in a table's cell and
 * under a structure too, through the real provider and the real components, frame by frame, drawn into a scene without WebGL.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DURATION } from "../../../theme/motion";
import { DrawnLayoutProvider } from "./DrawnLayout";
import Captions2D from "./Captions2D";
import ThingWays2D from "./ThingWays2D";
import { mountedOn } from "./pageMounted.fixture";
import { heard } from "./pressHeld";
import { manyWords } from "./wordsAnew";
import type { Letters } from "../presenting/wordsBetween";

vi.mock("../../../fonts/typefaces", async (real) => ({ ...(await real<object>()), useLabelFontUrl: () => "a.woff", useCutUrls: () => ({ "": "a.woff" }), useTypefaces: () => 0 }));
vi.mock("@react-three/drei", () => ({ Text: () => null }));
type Drawn = { text: string; x: number; y: number; size: number; color: string; k: number };
/** What is drawn now: the words by themselves, in sets, and by the letters of a way, `late` frames after they are given; whether each is seen. */
const page2d = vi.hoisted(() => ({ late: 0, sets: new Map<object, { group: unknown; drawn: unknown[] }>() }));
vi.mock("./Labels2D", async (real) => ({
  ...(await real<object>()),
  WholeTexts2D: ({ texts, onDrawn, seenAs, opacity }: { texts: { x: number; y: number; text: string; fontPx: number }[]; onDrawn?: (t: unknown) => void; seenAs?: { current: number }; opacity?: { readonly current: number } }) => {
    const group = useRef(null);
    const me = useRef({}).current;
    const wait = useRef({ of: texts, left: 0 });
    if (wait.current.of !== texts) wait.current = { of: texts, left: page2d.late };
    useFrame(() => {
      if (wait.current.left-- > 0) return;
      page2d.sets.set(me, { group: group.current, drawn: texts.map((t) => ({ text: t.text, x: t.x, y: t.y, size: t.fontPx, color: "", k: opacity?.current ?? 1 })) });
      if (seenAs) seenAs.current = 1;
      onDrawn?.(texts);
    });
    useEffect(() => () => void page2d.sets.delete(me), [me]);
    return <group ref={group} />;
  },
}));
vi.mock("./Letters2D", async () => {
  const { lettersAt } = await import("../presenting/wordsBetween");
  return {
    Letters2D: ({ letters, u, ready, strength = 1 }: { letters: readonly Letters[]; u: number; ready: () => void; strength?: number }) => {
      const group = useRef(null);
      const me = useRef({}).current;
      const left = useRef(page2d.late);
      useLayoutEffect(() => {
        page2d.sets.set(me, { group: group.current, drawn: letters.map((l) => ({ text: l.text, ...lettersAt(l, u, "#000000"), k: lettersAt(l, u, "#000000").strength * strength })) });
      });
      useFrame(() => {
        if (left.current-- === 0) ready();
      });
      useEffect(() => () => void page2d.sets.delete(me), [me]);
      return <group ref={group} />;
    },
  };
});

const quit: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  heard({ type: "pointerup", buttons: 0 });
  page2d.late = 0;
  for (const f of quit.splice(0)) await f();
  page2d.sets.clear();
  vi.unstubAllGlobals();
});

type Node = { visible: boolean; parent: Node | null; updateWorldMatrix: (up: boolean, down: boolean) => void; matrixWorld: { elements: number[] } };
/** The letters seen, each on the page, from the left. */
const seen = (): Drawn[] =>
  [...page2d.sets.values()]
    .flatMap(({ group, drawn }) => {
      const g = group as Node | null;
      for (let o = g; o; o = o.parent) if (!o.visible) return [];
      g?.updateWorldMatrix(true, false);
      const [x, y] = g ? [g.matrixWorld.elements[12], g.matrixWorld.elements[13]] : [0, 0];
      return (drawn as Drawn[]).filter((t) => t.k > 0).map((t) => ({ ...t, x: t.x + x, y: t.y + y }));
    })
    .sort((p, q) => p.x - q.x);

async function page() {
  const p = await mountedOn(() => (
    <DrawnLayoutProvider>
      <Captions2D />
      <ThingWays2D />
    </DrawnLayoutProvider>
  ), (e) => {
    throw e;
  });
  quit.push(p.unmount);
  const after = async (edit: () => unknown, n = 16) => {
    await p.does(() => void edit());
    const frames: Drawn[][] = [];
    for (let k = 0; k < n; k++) {
      await p.frame();
      frames.push(seen());
    }
    return frames;
  };
  await p.frame();
  const st = () => p.store.getState();
  /** Words put down and there. */
  const put = async (text: string, more: object = {}) => {
    const id = st().addCaption(text, 0, 0);
    await after(() => Object.keys(more).length && st().updateCaption(id, more), 24);
    return id;
  };
  return { ...p, st, after, put };
}
const last = <T,>(xs: readonly T[]) => xs[xs.length - 1];
/** The share one frame is of a way. */
const ONE = 1 / 60 / DURATION.base;
const strengthOf = (f: readonly Drawn[], text: string) => f.filter((t) => t.text === text).reduce((s, t) => s + t.k, 0);

describe("words changed by no hand go over", () => {
  it("what both have stays whole, the rest going as the new comes, the same share in every frame; undone and redone too", async () => {
    const p = await page();
    const id = await p.put("add reflux");
    const goes = async (edit: () => unknown, [from, to]: [string, string]) => {
      const frames = await p.after(edit);
      const strong = frames.map((f) => [strengthOf(f, "add"), strengthOf(f, from), strengthOf(f, to)]);
      const way = strong.filter(([, a, b]) => a > 1e-9 && b > 1e-9);
      expect(way.length).toBeGreaterThan(6);
      for (const [stays, a, b] of way) expect([stays, a + b]).toEqual([1, expect.closeTo(1, 9)]);
      for (let k = 1; k < way.length; k++) expect(way[k][2] - way[k - 1][2]).toBeCloseTo(ONE, 6);
      // (at rest drawn by themselves, whole)
      expect(last(frames).map((t) => t.text)).toEqual([`add ${to}`]);
    };
    await goes(() => p.st().updateCaption(id, { text: "add heated" }), ["reflux", "heated"]);
    await goes(() => p.doc.undo(), ["heated", "reflux"]);
    await goes(() => p.doc.redo(), ["reflux", "heated"]);
  });

  it("never blank nor doubled while new letters are set, however long that takes", async () => {
    const p = await page();
    const id = await p.put("add reflux");
    page2d.late = 4;
    const frames = await p.after(() => p.st().updateCaption(id, { text: "add heated" }), 30);
    expect(frames[0].map((t) => t.text)).toEqual(["add reflux"]);
    for (const f of frames) expect(strengthOf(f, "add") + strengthOf(f, "add reflux") + strengthOf(f, "add heated")).toBe(1);
    expect(last(frames).map((t) => t.text)).toEqual(["add heated"]);
  });

  it("a size and a colour are gone over to as such, no letter fainter on the way", async () => {
    const p = await page();
    const id = await p.put("two words");
    const [was] = seen().map((t) => t.size);
    const sized = await p.after(() => p.st().updateCaption(id, { size: 30 }));
    const now = last(sized)[0].size;
    expect(now).toBeGreaterThan(1.5 * was);
    const sizes = sized.map((f) => f[0].size).filter((s) => s > was + 1e-9 && s < now - 1e-9);
    expect(sizes.length).toBeGreaterThan(6);
    expect((sizes[1] - sizes[0]) / (now - was)).toBeCloseTo(ONE, 6);
    const coloured = await p.after(() => p.st().updateCaption(id, { marks: [{ from: 0, to: 9, color: "#ff0000" }] }));
    expect(new Set(coloured.map((f) => f[0].color)).size).toBeGreaterThan(6);
    for (const f of [...sized, ...coloured]) for (const t of f) expect(t.k).toBe(1);
  });

  it("changed again on the way, are there at once, whole, and nothing of the others; so for as long as an undo is held down", async () => {
    const p = await page();
    const id = await p.put("add w0");
    for (let k = 1; k <= 8; k++) await p.after(() => p.st().updateCaption(id, { text: `add w${k}` }), 24);
    // (one undo every three frames: the first goes over, and each after it is the words as they are, to be read)
    await p.after(() => p.doc.undo(), 3);
    for (let k = 6; k >= 0; k--) {
      const f = last(await p.after(() => p.doc.undo(), 3));
      expect(f.map((t) => [t.text, t.k])).toEqual([[`add w${k}`, 1]]);
    }
  });

  it("taken off on their way, go as evenly as any words: their letters no stronger than they are", async () => {
    /** How strong the letters of "add" are, frame by frame, as the words go. */
    const going = async (changed: boolean) => {
      const p = await page();
      const id = await p.put("add reflux");
      if (changed) await p.after(() => p.st().updateCaption(id, { text: "add heated" }), 4);
      return (await p.after(() => p.st().removeCaption(id), 8)).map((f) => Math.max(0, ...f.filter((t) => t.text.startsWith("add")).map((t) => t.k)));
    };
    const [still, onWay] = [await going(false), await going(true)];
    expect(still[0]).toBeLessThan(1);
    expect(last(still)).toBeLessThan(0.25);
    onWay.forEach((k, i) => expect(k).toBeCloseTo(still[i], 6));
  });

  it("more of them than are worked out in a moment are there at once, counted before any is", async () => {
    const long = Array.from({ length: 400 }, (_, i) => `word${i}`).join(" ");
    expect([manyWords("add reflux"), manyWords(long), manyWords("a\tb\n".repeat(80)), manyWords("x".repeat(300))]).toEqual([false, true, true, true]);
    const p = await page();
    const id = await p.put(long);
    const frames = await p.after(() => p.st().updateCaption(id, { text: long.replace(/word/g, "other") }), 3);
    for (const f of frames) for (const t of f) expect(t.k).toBe(1);
  });

  it("a cell of a table so too, the others standing or going to their places", async () => {
    const p = await page();
    const grid = {};
    const id = await p.put("Base\tYield\nEt3N\t45", { grid, text: "Base\tYield\nEt3N\t45" });
    const frames = await p.after(() => p.st().updateCaption(id, { text: "Base\tYield\nEt3N\t80" }));
    const way = frames.filter((f) => strengthOf(f, "45") > 1e-9 && strengthOf(f, "80") > 1e-9);
    expect(way.length).toBeGreaterThan(6);
    for (const f of way) expect([strengthOf(f, "Base"), strengthOf(f, "Yield")]).toEqual([1, 1]);
  });

  it("with a button of the pointer held they are as the hand has them, and there at once in another page", async () => {
    const p = await page();
    const id = await p.put("two words");
    heard({ type: "pointerdown", buttons: 1 });
    const held = await p.after(() => p.st().updateCaption(id, { size: 30 }), 4);
    expect(held.map((f) => f.length)).toEqual([1, 1, 1, 1]);
    expect(held[1][0].size).toBe(held[3][0].size);
  });
});
