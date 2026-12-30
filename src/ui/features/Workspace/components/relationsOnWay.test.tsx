/**
 * What stands on a structure that becomes another (docs/PRESENTING.md, *One thing becoming another*; ./RelationsOnWay): an arrow between
 * atoms, an orbital and a hydrogen bond, by the talk's own clock (presenting/talkFades) and the page's own layers. None of them is ever
 * there or gone at once - as much of each as is seen, on the page and on the way together, goes gently at every moment -,
 * whichever way the talk goes; and they go along with their atoms.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactNode } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import type { Atom, Bond, SlideStep } from "../store/types";
import { morphsOf, structuresOfPair } from "../presenting/morphs";
import { talkAwayOf } from "../presenting/talkAway";
import { talkFadesOf } from "../presenting/talkFades";
import { fadingIn, roundAt, seenAt, type Part } from "../presenting/talkMotion";
import { easeInOut } from "../presenting/zoomPath";
import { becomingOf, standsAt } from "../utils/becoming";
import Lobes2D from "./Lobes2D";
import PushArrows2D from "./PushArrows2D";
import RelationsOnWay from "./RelationsOnWay";
import "../../../../testing/slidesThere";
import { measured } from "../../../../testing/timeouts";

vi.mock("./pictureTextures", () => ({ playFilm: () => {}, restartFilm: () => {}, filmPlaying: () => null }));

/** A renderer that draws nothing. */
function nothingDrawn(shadowMap: object): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const element = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, capabilities: { isWebGL2: true }, shadowMap, domElement: element, xr: { enabled: false, addEventListener: none, removeEventListener: none } }, handler);
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What is drawn, in a scene of its own; what draws it again, and a frame of it. */
async function scene(what: () => ReactNode, shadowMap: object = {}) {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(shadowMap) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 1000] } });
    root.render(what());
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let now = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  return {
    scene: state.scene,
    /** Drawn again, and `n` frames of it. */
    again: async (n = 2) => {
      await act(async () => void root.render(what()));
      for (let k = 0; k < n; k++) await act(async () => void state.advance((now += 17)));
    },
  };
}

const L = 1.65;
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x: x * L, y: y * L, el }) as Atom;
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 }) as Bond;
/** 1-aminoethanol by the ids from `n` on, `x` bonds along; a methylamine, so. */
const amine = (n: number, x: number, y = 0) => ({ atoms: [atom(n, x, y), atom(n + 1, x + 0.87, y + 0.5), atom(n + 2, x + 1.73, y, "O"), atom(n + 3, x + 0.87, y + 1.5, "N")], bonds: [bond(n + 4, n, n + 1), bond(n + 5, n + 1, n + 2), bond(n + 6, n + 1, n + 3)] });
const small = (n: number, x: number, y: number) => ({ atoms: [atom(n, x, y), atom(n + 1, x + 1, y, "N")], bonds: [bond(n + 2, n, n + 1)] });

/** The page's structures as its layers are given them. */
function laid(model: { atoms: Atom[]; bonds: Bond[] }): DrawnLayout {
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const atoms = model.atoms.map((a) => layoutAtomOf(a));
  const bonds = layoutBonds(model.bonds, new Map(atoms.map((a, i) => [a.id, i])));
  return { atoms, bonds, opts, laidAt: 20, layout: layoutByStructure(atoms, bonds, opts, 20, structureLayouts()) } as unknown as DrawnLayout;
}

/** How far along the second lies from the first, in bonds: beside it, or on the slide after. */
const BESIDE = 6;
const ON_NEXT = 30;
const [ARROW, ORBITAL, HBOND] = [1, 2, 3];
/** One from the first to what the structure beside it becomes. */
const CROSSED = 19;
const KINDS = [["an arrow between atoms", ARROW], ["an orbital", ORBITAL], ["a hydrogen bond", HBOND]] as const;

/**
 * A talk whose structure 1 becomes 11, by a click (`steps`) or as the next slide comes (`fade`: by a fade, or by the view's move), and
 * on each an arrow between two of its atoms, an orbital, and a hydrogen bond to a structure that stays (21, 31): 1 to 3 on the first,
 * 11 to 13 on the second. `others`: what becomes 11 together with it.
 */
async function talk({ by = "click", steps = [], fade, others = [] }: { by?: "click" | "change"; steps?: Partial<SlideStep>[]; fade?: number; others?: number[] }) {
  const x = by === "click" ? BESIDE : ON_NEXT;
  const parts = [amine(1, 0), amine(11, x), small(21, 2.5, -1.5), small(31, x + 2.5, -1.5)];
  const model = { atoms: parts.flatMap((p) => p.atoms), bonds: parts.flatMap((p) => p.bonds) };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const on = (n: number, id: number, other: number) => [
    { id: id + ARROW, kind: "link", ends: [{ atom: n }, { atom: n + 3 }] },
    { id: id + ORBITAL, kind: "orbital", ends: [{ atom: n + 2 }], shape: { form: "p" } },
    { id: id + HBOND, kind: "link", ends: [{ atom: n + 2 }, { atom: other }], shape: { heads: [false, false], dash: true } },
  ];
  const slide = (id: number, at: number) => ({ id, x: at * L, y: 0, w: 32, h: 18 });
  const pair = { from: { structure: 1 }, into: { structure: 11 } };
  const morph = { motion: "morph", things: [pair.from, ...others.map((structure) => ({ structure }))], into: pair.into };
  doc.edit("page", (d) => ({
    ...d,
    model,
    nextId: 50,
    relations: [...on(1, 0, 21), ...on(11, 10, 31), { id: CROSSED, kind: "link", ends: [{ atom: 2 }, { atom: 32 }] }],
    nextRelationId: 20,
    slides: [{ ...slide(1, 0), ...(by === "click" ? { steps: [morph, ...steps].map((s, i) => ({ id: i + 1, start: "click", seconds: 1, ...s })) } : {}) }, { ...slide(2, ON_NEXT), ...(by === "change" ? { change: { ...(fade ? { fade } : {}), pairs: [pair] } } : {}) }],
    nextSlideId: 3,
  }) as unknown as WorkspaceDocument);
  const [fades, away, st] = [talkFadesOf(store), talkAwayOf(store), () => store.getState()];
  const drawn = laid(model);
  const [m] = morphsOf(st(), 0);
  const of = structuresOfPair(st(), m)!;
  const way = becomingOf(of.a, of.b, drawn.opts, 20, of.said);
  let now = 0;
  const turn = () => fades.turned(now).find((t) => t.a === m.a && t.b === m.b);
  const s = await scene(() => {
    const t = turn();
    return (
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={drawn}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <PushArrows2D />
            <Lobes2D />
            <RelationsOnWay way={way} a={m.a} b={m.b} from={m.slides?.from} to={m.slides?.to} t={t?.at ?? 0} u={easeInOut(t?.at ?? 0)} round={fades.round(now)} />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>
    );
  });
  await act(async () => st().present(0));
  fades.seen(0);
  fades.seen(1000);
  await s.again();
  const seen = () => {
    const out = new Set<THREE.Object3D>();
    s.scene.traverseVisible((o) => void ((o as THREE.Mesh).isMesh && !o.name.includes("on-its-way") && !up(o).includes("on-its-way") && out.add(o)));
    return out;
  };
  // (the page's own drawing of each)
  const ids = [ARROW, ORBITAL, HBOND, 10 + ARROW, 10 + ORBITAL, 10 + HBOND];
  away.put([]);
  const whole = seen();
  const its = new Map(ids.map((id) => {
    away.put([`relation:${id}`]);
    const left = seen();
    return [id, [...whole].filter((o) => !left.has(o))] as const;
  }));
  const pageHas = (gone: readonly string[], id: number, moved: readonly string[] = []) => {
    away.put(gone, new Map(moved.map((k) => [k, new THREE.Matrix4()])));
    return its.get(id)!.some((o) => seen().has(o)) ? 1 : 0;
  };
  // (what draws them, as ../presenting/TalkPage does: ready always, a structure by one drawing between the two, another thing by each of the two itself)
  fades.turner = { ready: (a) => (a.startsWith("structure:") ? "drawn" : "mixed"), setOut: () => {}, view: () => ({ x: 0, y: 0, zoom: 20, black: null }) };
  /** How strongly each is drawn on the way, at the moment last looked at. */
  const onWay = (id: number): number => {
    const o = s.scene.getObjectByName(`arrow-${id}-on-its-way`) ?? s.scene.getObjectByName(`orbital-${id}-on-its-way`)!;
    if (!o.visible) return 0;
    const mesh = o.name.startsWith("arrow") ? o : o.getObjectByName("orbital-fill")!;
    return ((mesh as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity;
  };
  /** Which things are moved themselves in a picture of the page. */
  const itself = (x: Part) => (x.turned ?? []).flatMap((y) => (y.way === "mixed" ? [y.side ? y.b : y.a] : []));
  /** How much of each is seen at `at`, on the way and in the pictures of its own slide. */
  const look = async (at: number) => {
    now = at;
    const mix = fades.seen(now);
    await s.again(1);
    return new Map(ids.map((id) => {
      // (on the way it is drawn in the pictures that have the pair so)
      const much = mix.reduce((sum, x) => sum + x.share * (x.turned?.some((y) => y.a === m.a && y.b === m.b) ? onWay(id) : 0), 0);
      return [id, much + mix.reduce((sum, x) => sum + x.share * pageHas(x.away, id, itself(x)), 0)] as const;
    }));
  };
  return { ...s, doc, st, fades, look, onWay, way, turn };
}
const up = (o: THREE.Object3D): string => (o.parent ? `${o.parent.name} ${up(o.parent)}` : "");

type Talk = Awaited<ReturnType<typeof talk>>;
/** How much of `id` is seen every `each` ms from `from` to `to`. */
async function along(e: Talk, id: number, from: number, to: number, each: number) {
  const out: number[] = [];
  for (let t = from; t <= to; t += each) out.push((await e.look(t)).get(id)!);
  return out;
}
/** The most it changes by from one look to the next. */
const steepest = (xs: readonly number[]) => Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i])));
/** The most a thing that comes or goes in `ms` as the drawing's own does changes by in `each`. */
const gently = (ms: number, each: number) => (1.5 * each) / ms + 1e-3;

describe.each(KINDS)("%s on a structure that becomes another", (_, kind) => {
  const [first, second] = [kind, 10 + kind];
  const goesAndComes = (gone: number[], come: number[], n: number) => {
    expect([gone[0], come[0]]).toEqual([expect.closeTo(1, 6), 0]);
    expect(gone[Math.round(n * 0.2)]).toBeCloseTo(0.5, 6);
    expect(gone.slice(Math.round(n * 0.4)).every((x) => x < 1e-6)).toBe(true);
    expect(come.slice(0, Math.round(n * 0.6)).every((x) => x < 1e-6)).toBe(true);
    expect(come[Math.round(n * 0.8)]).toBeCloseTo(0.5, 6);
    expect(come[n]).toBeCloseTo(1, 6);
  };

  it("goes in the first two fifths of the way, and the second's comes in the last two, by a click", async () => {
    const [e, f] = [await talk({}), await talk({})];
    for (const x of [e, f]) await act(async () => x.st().presentOn());
    const [gone, come] = [await along(e, first, 2000, 3000, 25), await along(f, second, 2000, 3000, 25)];
    goesAndComes(gone, come, 40);
    expect(Math.max(steepest(gone), steepest(come))).toBeLessThan(gently(400, 25));
  }, measured(2_200));

  it("the same the way back", async () => {
    const [e, f] = [await talk({}), await talk({})];
    for (const x of [e, f]) {
      await act(async () => x.st().presentOn());
      await x.look(2000);
      await x.look(3000);
      await act(async () => x.st().presentBack());
    }
    const [come, gone] = [await along(e, first, 4000, 4250, 6.25), await along(f, second, 4000, 4250, 6.25)];
    goesAndComes(gone, come, 40);
    expect(Math.max(steepest(gone), steepest(come))).toBeLessThan(gently(100, 6.25));
  }, measured(1_850));

  it.each([["by a fade", 1, 1000], ["by the view's move", undefined, 250]] as const)("the same as the next slide comes, %s", async (_, fade, ms) => {
    const [e, f] = [await talk({ by: "change", fade }), await talk({ by: "change", fade })];
    for (const x of [e, f]) await act(async () => x.st().presentOn());
    const [gone, come] = [await along(e, first, 2000, 2000 + ms * 0.975, ms / 40), await along(f, second, 2000, 2000 + ms, ms / 40)];
    goesAndComes([...gone, 0], come, 40);
    expect(Math.max(steepest(gone), steepest(come))).toBeLessThan(gently(ms * 0.4, ms / 40));
  }, measured(1_650));

  it.each([200, 700])("in what is left of the way, cut short by a click after %i ms: never at once", async (cut) => {
    for (const id of [first, second]) {
      const e = await talk({});
      await act(async () => e.st().presentOn());
      const before = await along(e, id, 2000, 2000 + cut, 25);
      e.fades.goOn(2000 + cut);
      const after = await along(e, id, 2000 + cut, 2100 + cut, 2.5);
      expect(after[0]).toBeCloseTo(before[before.length - 1], 6);
      expect(steepest(after)).toBeLessThan(gently((0.4 / (1 - cut / 1000)) * 100, 2.5));
      expect(after[after.length - 1]).toBeCloseTo(id === first ? 0 : 1, 6);
    }
  }, measured(2_600));
});

describe("what stands on a structure that becomes another", () => {
  it("goes along with its atoms, turned as they are; an end on another structure stays there", async () => {
    const e = await talk({});
    await act(async () => e.st().presentOn());
    const x = (name: string) => {
      const o = e.scene.getObjectByName(name)!;
      if (!name.startsWith("arrow")) return [o.position.x];
      const g = (o as THREE.Mesh).geometry;
      g.computeBoundingBox();
      return [g.boundingBox!.min.x, g.boundingBox!.max.x];
    };
    await e.look(2000);
    const [arrow, lobes, tie] = [`arrow-${ARROW}-on-its-way`, `orbital-${ORBITAL}-on-its-way`, `arrow-${HBOND}-on-its-way`].map(x);
    expect(lobes[0]).toBeCloseTo(1.73 * L, 6);
    await e.look(2300);
    const gone = BESIDE * L * easeInOut(0.3);
    expect(gone).toBeGreaterThan(1);
    expect(x(`orbital-${ORBITAL}-on-its-way`)[0]).toBeCloseTo(lobes[0] + gone, 6);
    x(`arrow-${ARROW}-on-its-way`).forEach((at, i) => expect(at).toBeCloseTo(arrow[i] + gone, 4));
    // (the hydrogen bond, from the O to the right end that stays: only its left end has gone)
    expect(Math.min(...x(`arrow-${HBOND}-on-its-way`)) - Math.min(...tie)).toBeGreaterThan(0);

    // (a quarter turn: half of it at half the way, on an atom and on a bond)
    const opts = laid({ atoms: [], bonds: [] }).opts;
    const a = amine(1, 0);
    const b = { ...amine(11, 0), atoms: amine(11, 0).atoms.map((p) => ({ ...p, x: -p.y, y: p.x })) };
    const w = becomingOf(a, b, opts, 20, new Map(b.atoms.map((p, i) => [p.id, a.atoms[i].id])));
    const [p, q] = [a.atoms[2], b.atoms[2]];
    for (const on of [[3], [2, 3]]) {
      expect(standsAt(w, "a", 0)(on, p)).toEqual({ at: { x: expect.closeTo(p.x, 6), y: expect.closeTo(p.y, 6) }, turn: expect.closeTo(0, 6) });
      expect(standsAt(w, "a", 0.5)(on, p)!.turn).toBeCloseTo(Math.PI / 4, 6);
      expect(standsAt(w, "a", 1)(on, p)!.at).toEqual({ x: expect.closeTo(q.x, 6), y: expect.closeTo(q.y, 6) });
    }
    expect(standsAt(w, "b", 0.5)([13], q)!.turn).toBeCloseTo(-Math.PI / 4, 6);
    expect(standsAt(w, "a", 0.5)([13], q)).toBeNull();
  });

  it("is there only as the page says of it besides: one whose other structure is to come later waits for that, and comes with it", async () => {
    const e = await talk({ steps: [{ motion: "in", things: [{ structure: 31 }], start: "after" }] });
    await act(async () => e.st().presentOn());
    const seen = await along(e, 10 + HBOND, 2000, 4000, 50);
    expect(seen.slice(0, 21).every((x) => x < 1e-6)).toBe(true);
    expect(seen[seen.length - 1]).toBeCloseTo(1, 6);
    expect(steepest(seen)).toBeLessThan(0.2);
  });

  it("lies from the middle of its own slide as the next slide comes, as the structure does", async () => {
    const e = await talk({ by: "change", fade: 1 });
    await act(async () => e.st().presentOn());
    await e.look(2000);
    await e.look(2500);
    for (const id of [ORBITAL, 10 + ORBITAL]) expect(e.scene.getObjectByName(`orbital-${id}-on-its-way`)!.position.x).toBeCloseTo(1.73 * L, 6);
  });

  it("is not there on the way where a step of its own has it away, a picture kept of the page or not", () => {
    const m = seenAt(fadingIn({ kept: "page" }, ["relation:1"], 1000), 0);
    for (const at of [0, 500, 990]) expect([roundAt(m, at).there(["relation:1"]), roundAt(m, at).there(["relation:2"])]).toEqual([0, 1]);
  });

  it.each(KINDS)("is seen whole all the way where it is paired itself: %s, by a click and back", async (_, kind) => {
    const e = await talk({ steps: [{ motion: "morph", things: [{ thing: "relation", id: kind }], into: { thing: "relation", id: 10 + kind }, start: "with" }] });
    const both = async (from: number, to: number, each: number) => {
      for (let t = from; t <= to; t += each) {
        const seen = await e.look(t);
        expect([t, e.onWay(kind), e.onWay(10 + kind), seen.get(kind)! + seen.get(10 + kind)!]).toEqual([t, 0, 0, expect.closeTo(1, 2)]);
      }
    };
    await act(async () => e.st().presentOn());
    await both(2000, 2990, 90);
    await e.look(3100);
    await act(async () => e.st().presentBack());
    await both(4000, 4240, 30);
  });

  it("between two that become one together, goes with both of them, drawn once", async () => {
    const e = await talk({ others: [21] });
    await act(async () => e.st().presentOn());
    expect((await e.look(2000)).get(HBOND)).toBeCloseTo(1, 6);
    expect([ARROW, ORBITAL, HBOND].map(e.onWay)).toEqual([1, 1, 1]);
    expect([await along(e, HBOND, 2000, 3000, 100)].flatMap((much) => [much[2], much[4], much[10]])).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0, 6), expect.closeTo(0, 6)]);
  });

  it("between two that both become others, is drawn once; from the one to what the other becomes, never", async () => {
    const e = await talk({ steps: [{ motion: "morph", things: [{ structure: 21 }], into: { structure: 31 }, start: "with" }] });
    await act(async () => e.st().presentOn());
    await e.look(2000);
    expect(e.fades.turned(2000).map((x) => x.a).sort()).toEqual(["structure:1", "structure:21"]);
    const drawn = (["structure:1", "structure:21"] as const).map((a) => ({ a, b: a === "structure:1" ? "structure:11" : "structure:31" }));
    const strong: number[] = [];
    for (const { a, b } of drawn) {
      const s = await scene(() => (
        <EditorProvider tabId="t2" document={e.doc}>
          <DrawnLayoutContext.Provider value={laid(e.st().model)}>
            <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
              <RelationsOnWay way={e.way} a={a} b={b} t={0} u={0} round={e.fades.round(2000)} />
            </DrawnZoomContext.Provider>
          </DrawnLayoutContext.Provider>
        </EditorProvider>
      ));
      const strength = (id: number) => {
        const o = s.scene.getObjectByName(`arrow-${id}-on-its-way`) as THREE.Mesh;
        return o.visible ? (o.material as THREE.MeshBasicMaterial).opacity : 0;
      };
      strong.push(strength(HBOND));
      expect(strength(CROSSED)).toBe(0);
    }
    expect(strong).toEqual([1, 0]);
  });
});
