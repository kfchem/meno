/**
 * What is shown for the first time fades in from the frame its letters are there, however long they took to be set: an atom's number, and
 * E and Z. Through the real Labels2D, ChemMarks2D and their batches; troika's setting of letters alone is told by the test when it ends.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Text } from "troika-three-text";
import { act, useMemo, type ReactNode } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf, useEditor } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { labelSetOf, layoutMolecule, type Atom, type Bond } from "../../../../lib/chem/layout2d";
import { wordsSet } from "../../../../lib/chem/captions";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { useTypefaces } from "../../../fonts/typefaces";
import type { Model } from "../store/types";
import type { ChemMarks } from "../chem/marks";
import Labels2D, { WholeTexts2D, type SeenAs } from "./Labels2D";
import ChemMarks2D from "./ChemMarks2D";
import { TextBatch } from "./textBatch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done - WebGL 2 as far as anyone asks. */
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
  const own = {
    render: none,
    getPixelRatio: () => 1,
    capabilities: { isWebGL2: true },
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

/** The letters being set, each finished by the test. */
let setting: (() => void)[] = [];
let batches: Set<TextBatch>;
/** The files of typefaces the first letters of which come late - with the degree sign, or in bold -, let go of by the test. */
let late: (() => void)[] = [];
const mounted: (() => Promise<void>)[] = [];
beforeEach(() => {
  [setting, batches, late] = [[], new Set(), []];
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("fetch", async (url: string) => {
    if (/SansJP|Bold/.test(url)) await new Promise<void>((done) => late.push(done));
    const b = readFileSync(new URL(`../../../../../${/(?:src|src-tauri)\/(?:assets|resources)\/.*$/.exec(url)![0]}`, import.meta.url));
    return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  });
  vi.spyOn(Text.prototype, "sync").mockImplementation(function (this: Text) {
    const t = this as Text & { _needsSync: boolean; _isSyncing: boolean };
    if (!t._needsSync) return t;
    [t._needsSync, t._isSyncing] = [false, true];
    setting.push(() => {
      t._isSyncing = false;
      t.dispatchEvent({ type: "synccomplete" } as never);
    });
    return t;
  });
  const set = TextBatch.prototype.set;
  vi.spyOn(TextBatch.prototype, "set").mockImplementation(function (this: TextBatch, ...a) {
    batches.add(this);
    return set.apply(this, a);
  });
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const lettersSet = () =>
  act(async () => {
    while (setting.length) {
      setting.shift()!();
      await new Promise((done) => setImmediate(done));
    }
  });
type Letters = Text & { fillOpacity: number };
/** How strong the letters `text` are drawn: null, not at all. */
function strong(text: string): number | null {
  for (const b of batches) {
    if (!b.root.parent) continue;
    // (one set anew is drawn as it was until its new letters are there: `standing`)
    for (const [key, h] of (b as unknown as { held: Map<string, { members: Letters[]; standing?: Letters[] }> }).held) {
      const drawn = b.shown(key) ? h.members : (h.standing ?? []);
      if (drawn.length && drawn.map((t) => t.text).join("") === text) return drawn[0].fillOpacity;
    }
  }
  return null;
}

const STYLE = styleOf(DEFAULT_STYLE_CHOICE);
const opts = editorLayoutOptions(STYLE);
const bonds = [
  { id: 21, a1: 0, a2: 1, order: 2 },
  { id: 22, a1: 1, a2: 2, order: 1 },
] as unknown as Bond[];
/** Prop-1-en-3-ol's C, C and OH, the numbers given shown at them, `more` drawn before it. */
function drawing(numbers: Record<number, string>, { more = false, growing }: { more?: boolean; growing?: Map<number, number> } = {}): DrawnLayout {
  const own: Atom[] = [
    { id: 10, x: 0, y: 0, el: "C" },
    { id: 11, x: L * 0.866, y: L / 2, el: "C" },
    { id: 12, x: L * 1.732, y: 0, el: "O" },
  ];
  const atoms = [...own.map((a) => (numbers[a.id!] ? { ...a, numberText: { base: numbers[a.id!] } } : a)), ...(more ? [{ id: 9, x: -9, y: 0, el: "N", numberText: { base: "77" } }] : [])];
  if (more) atoms.unshift(atoms.pop()!);
  const its = more ? bonds.map((b) => ({ ...b, a1: b.a1 + 1, a2: b.a2 + 1 })) : bonds;
  return { atoms, bonds: its, opts, layout: layoutMolecule(atoms, its, opts, 40), laidAt: 40, ...(growing ? { growing } : {}) } as unknown as DrawnLayout;
}

async function mount(first: ReactNode, model?: Model) {
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const doc = createWorkspaceDocument();
  if (model) await act(async () => void doc.edit("a drawing", (d) => ({ ...d, model })));
  const page = (of: ReactNode) => (
    <EditorProvider tabId="t" document={doc}>
      <DrawnZoomContext.Provider value={drawnZoomOf(40)}>{of}</DrawnZoomContext.Provider>
    </EditorProvider>
  );
  await act(async () => void (await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40 } })));
  mounted.push(() => act(async () => void root.unmount()));
  /** `of` drawn, and `also` done to the store with it. */
  const show = (of: ReactNode, also?: () => void) =>
    act(async () => {
      also?.();
      root.render(page(of));
    });
  await show(first);
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): object } }>).get(canvas)!.store.getState();
  let clock = 0;
  const frame = () => act(async () => void advance((clock += 1 / 60), true, state as never));
  /** How strong `text` is in each of `n` frames. */
  const frames = async (n: number, text: string) => {
    const out: (number | null)[] = [];
    for (let i = 0; i < n; i++) {
      await frame();
      out.push(strong(text));
    }
    return out;
  };
  return { show, frame, frames, st: () => storeOf(doc) };
}
const labels = (d: DrawnLayout) => (
  <DrawnLayoutContext.Provider value={d}>
    <Labels2D />
  </DrawnLayoutContext.Provider>
);
/** The page with its OH drawn, whole. */
async function atRest(d = drawing({})) {
  const p = await mount(labels(d));
  await vi.waitFor(async () => {
    await p.frame();
    await lettersSet();
    expect(strong("OH")).toBe(1);
  }, { timeout: 20_000 });
  return p;
}
/** The strengths given are a fade: from naught, up in every frame, whole at the end and not before several. */
function fades(seen: readonly (number | null)[]) {
  const up = seen.map((s) => s ?? 0);
  expect(up[0]).toBeLessThan(0.6);
  for (let i = 1; i < up.length; i++) expect(up[i]).toBeGreaterThanOrEqual(up[i - 1]);
  expect(up.filter((s) => s > 0 && s < 1).length).toBeGreaterThanOrEqual(5);
  expect(up[up.length - 1]).toBe(1);
}

/** The drawing with its first carbon another element, or as it was; `also`, an atom put down beside it. */
function changed(el: string, also?: string): DrawnLayout {
  const d = drawing({});
  const atoms = [...d.atoms.map((a, i) => (i ? a : { ...a, el })), ...(also ? [{ id: 13, x: -9, y: 0, el: also }] : [])] as unknown as Atom[];
  return { ...d, atoms, layout: layoutMolecule(atoms, bonds, opts, 40) } as unknown as DrawnLayout;
}

describe("the label of an atom that stood bare", () => {
  it("fades in from the frame its letters are there, the others staying as they are", async () => {
    const p = await atRest();
    await p.show(labels(changed("S")));
    await p.frames(3, "S");
    await lettersSet();
    const [seen, other] = [[] as (number | null)[], [] as (number | null)[]];
    for (let i = 0; i < 12; i++) {
      await p.frame();
      seen.push(strong("S"));
      other.push(strong("OH"));
    }
    fades(seen);
    expect(other.every((s) => s === 1)).toBe(true);
  }, 60_000);

  it("comes by no fade of its own on an atom put down with it, nor where it was just written", async () => {
    const p = await atRest();
    await p.show(labels(changed("C", "Br")));
    await p.frames(3, "HBr");
    await lettersSet();
    expect((await p.frames(3, "HBr"))[0] ?? strong("BrH")).toBe(1);
    await p.show(labels(changed("S", "Br")), () => p.st().setState({ labelLeft: { atomId: 10, n: 1, text: "S" } }));
    await p.frames(3, "S");
    await lettersSet();
    await p.frame();
    expect(strong("S")).toBe(1);
  }, 60_000);

  /** The drawing with its last atom, a carbon bare till then, another: a nitrogen says NH2. */
  const ended = (el: string, more: object = {}): DrawnLayout => {
    const d = drawing({});
    const atoms = d.atoms.map((a, i) => (i === 2 ? { ...a, el, ...more } : a)) as unknown as Atom[];
    return { ...d, atoms, layout: layoutMolecule(atoms, bonds, opts, 40) } as unknown as DrawnLayout;
  };
  const written = (text: string, more: object = {}) => ({ labelLeft: { atomId: 12, n: 1, text, ...more } });
  /** The drawing the store is told of: with what else it is told, in one commit, as a label kept is. */
  const Told = () => labels(useEditor((s) => (s as unknown as { told: DrawnLayout }).told));
  /** The page with the last atom bare, its letters at hand. */
  const bare = async () => {
    const p = await atRest();
    const tell = (told: DrawnLayout, more: object = {}) => act(async () => p.st().setState({ told, ...more } as object));
    await tell(ended("C"));
    await p.show(<Told />);
    for (let i = 0; i < 20; i++) await p.frame();
    return { ...p, tell };
  };
  /** What is drawn of `of` in each of `n` frames, its letters set. */
  const each = async (p: Awaited<ReturnType<typeof bare>>, of: string[], n: number) => {
    await lettersSet();
    const out: Record<string, (number | null)[]> = Object.fromEntries(of.map((t) => [t, []]));
    for (let i = 0; i < n; i++) {
      await p.frame();
      for (const t of of) out[t].push(strong(t));
    }
    return out;
  };

  it("written and kept, has the letters typed there at once, and what nobody typed comes evenly", async () => {
    const p = await bare();
    await p.tell(ended("N"), written("N"));
    const seen = await each(p, ["N", "H", "2"], 12);
    expect(seen.N.every((s) => s === 1)).toBe(true);
    for (const t of ["H", "2"]) {
      fades(seen[t]);
      // (a tenth a frame and a little: over DURATION.base)
      expect(Math.max(...seen[t].map((s, i) => s! - (i ? seen[t][i - 1]! : 0)))).toBeLessThan(0.11);
    }
    // (laid out again once they are there, whole again in the frame)
    await p.tell(ended("N"), { labelLeft: null });
    expect(strong("NH2")).toBe(1);
  }, 60_000);

  it("all of it typed, is there at once, in whatever order it is drawn", async () => {
    for (const text of ["NH2", "H2N"]) {
      const p = await bare();
      await p.tell(ended("N"), written(text));
      await lettersSet();
      await p.frame();
      expect(strong("NH2"), text).toBe(1);
    }
  }, 60_000);

  it("written on several atoms at once, comes so on each", async () => {
    const p = await bare();
    const d = ended("N");
    const atoms = d.atoms.map((a, i) => (i ? a : { ...a, el: "S" })) as unknown as Atom[];
    await p.tell({ ...d, atoms, layout: layoutMolecule(atoms, bonds, opts, 40) } as unknown as DrawnLayout, written("N", { atomId: 10, atoms: [10, 12] }));
    const seen = await each(p, ["S", "N", "H"], 12);
    expect([...seen.S, ...seen.N].every((s) => s === 1)).toBe(true);
    fades(seen.H);
  }, 60_000);

  it("undone in the middle, its hydrogens go from as far as they had come, and done again come on from there", async () => {
    const p = await bare();
    await p.tell(ended("N"), written("N"));
    const come = await each(p, ["H"], 5);
    const had = come.H[4]!;
    expect(had).toBeGreaterThan(0.3);
    expect(had).toBeLessThan(0.7);
    await p.tell(ended("C"), { labelLeft: null });
    const [gone] = await p.frames(1, "H");
    expect(gone!).toBeLessThan(had);
    expect(had - gone!).toBeLessThan(0.25);
    const now = strong("H")!;
    await p.tell(ended("N"));
    const [back] = await p.frames(1, "H");
    expect(Math.abs(back! - now)).toBeLessThan(0.15);
    expect((await p.frames(14, "H")).at(-1)).toBe(1);
  }, 60_000);

  it("is simply there on another page", async () => {
    const p = await atRest();
    await p.show(labels(changed("S")), () => p.st().setState((s) => ({ pageKey: s.pageKey + 1 })));
    await p.frames(3, "S");
    await lettersSet();
    await p.frame();
    expect(strong("S")).toBe(1);
  }, 60_000);
});

describe("an atom's number", () => {
  it("shown the first time fades in from the frame its letters are there, a second after it was asked for", async () => {
    const p = await atRest();
    await p.show(labels(drawing({ 11: "2" })));
    // (its letters on their way for a second: nothing of it is drawn, and nothing of its fade is spent)
    expect((await p.frames(60, "2")).every((s) => s === null)).toBe(true);
    await lettersSet();
    fades(await p.frames(12, "2"));
    expect(strong("OH")).toBe(1);
  }, 60_000);

  it("stays as it is as another is shown before it in the list, and as a structure comes to stand before its own", async () => {
    const p = await atRest(drawing({ 11: "2" }));
    expect(strong("2")).toBe(1);
    for (const d of [drawing({ 10: "1", 11: "2" }), drawing({ 10: "1", 11: "2" }, { more: true })]) {
      await p.show(labels(d));
      expect((await p.frames(3, "2")).every((s) => s === 1)).toBe(true);
      await lettersSet();
      expect((await p.frames(12, "2")).every((s) => s === 1)).toBe(true);
    }
  }, 60_000);

  it("that becomes another number is that one as its letters are there, with no fade of its own", async () => {
    const p = await atRest(drawing({ 11: "2" }));
    await p.show(labels(drawing({ 11: "3" })));
    // (the one or the other whole in every frame, whatever its letters take)
    expect(strong("2") ?? strong("3")).toBe(1);
    await lettersSet();
    expect((await p.frames(4, "3")).every((s) => s === 1)).toBe(true);
  }, 60_000);

  it("hidden, and shown again once it is gone, fades in as the first time", async () => {
    const p = await atRest(drawing({ 11: "2" }));
    await p.show(labels(drawing({})));
    await vi.waitFor(async () => {
      await p.frame();
      expect(strong("2")).toBeNull();
    }, { timeout: 20_000 });
    await p.show(labels(drawing({ 11: "2" })));
    await p.frames(20, "2");
    await lettersSet();
    fades(await p.frames(12, "2"));
  }, 60_000);

  it("of a structure coming into view is as strong as its structure, not on a fade of its own besides", async () => {
    const p = await atRest();
    const at = (k: number) => drawing({ 11: "2" }, { growing: new Map([10, 11, 12].map((id) => [id, k])) });
    await p.show(labels(at(0.5)));
    await lettersSet();
    const [with_] = await p.frames(1, "2");
    expect(with_).toBeGreaterThan(0);
    expect(with_).toBe(strong("OH"));
    await p.show(labels(drawing({ 11: "2" })));
    await lettersSet();
    expect(await p.frames(3, "2")).toEqual([1, 1, 1]);
  }, 60_000);
});

describe("E or Z of a double bond", () => {
  const none = { valence: new Map(), centres: new Map(), doubleBonds: new Map() };
  const model = { atoms: drawing({}).atoms, bonds: bonds.map(({ a1, a2, ...b }) => ({ ...b, a: 10 + a1, b: 10 + a2 })) } as unknown as Model;
  const marked = (doubleBonds: ChemMarks["doubleBonds"]) => (
    <DrawnLayoutContext.Provider value={drawing({})}>
      <ChemMarks2D marks={{ ...none, doubleBonds } as unknown as ChemMarks} />
    </DrawnLayoutContext.Provider>
  );
  it("shown the first time fades in from the frame its letter is there, a second after it was asked for", async () => {
    const p = await mount(marked(new Map()), model);
    await p.show(marked(new Map([[21, "E"]])));
    await vi.waitFor(async () => {
      await p.frame();
      expect(setting.length).toBeGreaterThan(0);
    }, { timeout: 20_000 });
    expect((await p.frames(60, "E")).every((s) => s === null)).toBe(true);
    await lettersSet();
    fades(await p.frames(12, "E"));
  }, 60_000);
});

/** Words with a light behind them, on a page laid out anew as a typeface's letters come in: measured by them, they are another set of texts then. */
function Words({ text, light, bold }: { text: string; light: SeenAs; bold?: true }) {
  const fonts = useTypefaces(STYLE.fontFamily);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: made anew as a typeface's letters come in
  const d = useMemo(() => ({ ...drawing({}), opts: editorLayoutOptions(STYLE) }), [fonts]);
  const items = useMemo(() => wordsSet({ text, x: 0, y: 0 }, d.opts, labelSetOf(d.opts), { x: 0, y: 0 }).items.map((t) => (bold ? { ...t, runs: (t.runs ?? [{ text }]).map((r) => ({ ...r, bold })) } : t)), [text, d, bold]);
  return (
    <DrawnLayoutContext.Provider value={d}>
      <Labels2D />
      <WholeTexts2D texts={items} fadeIn seenAs={light} />
    </DrawnLayoutContext.Provider>
  );
}

describe("the light behind words pasted", () => {
  it.each([["a degree sign", "0 \u00B0C", undefined], ["bold letters", "heat", true]] as const)("does not come before their letters while the typeface of %s is still being read, and is as strong as they are from then on", async (_, text, bold) => {
    const light: SeenAs = { current: 0 };
    const p = await atRest();
    await p.show(<Words text={text} light={light} bold={bold} />);
    await vi.waitFor(() => expect(late.length).toBeGreaterThan(0), { timeout: 20_000 });
    for (let i = 0; i < 30; i++) {
      await p.frame();
      await lettersSet();
      expect([light.current, strong(text) ?? 0]).toEqual([0, 0]);
    }
    await act(async () => late.forEach((done) => done()));
    const seen: number[] = [];
    await vi.waitFor(async () => {
      await lettersSet();
      await p.frame();
      expect(light.current).toBe(strong(text) ?? 0);
      seen.push(light.current);
      expect(light.current).toBe(1);
    }, { timeout: 20_000, interval: 5 });
    expect(seen.filter((s) => s > 0 && s < 1).length).toBeGreaterThanOrEqual(5);
  }, 60_000);

  it("goes on from as strong as it is where they are set anew while they come, with them", async () => {
    const light: SeenAs = { current: 0 };
    const p = await atRest();
    await p.show(<Words text="heat" light={light} />);
    await vi.waitFor(async () => {
      await lettersSet();
      await p.frame();
      expect(light.current).toBeGreaterThan(0);
    }, { timeout: 20_000, interval: 5 });
    await p.show(<Words text="reflux" light={light} />);
    const seen = [light.current];
    for (let i = 0; i < 4; i++) {
      await p.frame();
      expect(light.current).toBe(strong("heat"));
      seen.push(light.current);
    }
    await lettersSet();
    expect(light.current).toBe(seen[seen.length - 1]);
    for (let i = 0; i < 20; i++) {
      await p.frame();
      expect(light.current).toBe(strong("reflux"));
      seen.push(light.current);
    }
    seen.forEach((s, i) => i && expect(s).toBeGreaterThanOrEqual(seen[i - 1]));
    expect(seen[4]).toBeLessThan(0.99);
    expect(seen[seen.length - 1]).toBe(1);
  }, 60_000);
});
