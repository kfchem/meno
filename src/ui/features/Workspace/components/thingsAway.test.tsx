/**
 * What a step of a slide has not brought yet, or has taken away, as the page's own layers draw it in a talk (docs/PRESENTING.md,
 * *Steps*; presenting/talkAway): each hides that thing - a structure's lines, wedges, caps and letters, or the whole of any other
 * thing - and nothing else, at once, and draws it again as it was; drawn anew meanwhile, it stays hidden. Through the real layers, in a
 * scene drawn by nothing.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactNode } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { addMolecule3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import type { Atom, Bond } from "../store/types";
import { talkAwayOf } from "../presenting/talkAway";
import Arrows2D from "./Arrows2D";
import { Bonds2D } from "./Bonds2D";
import Captions2D from "./Captions2D";
import Cycles2D from "./Cycles2D";
import Inks2D from "./Inks2D";
import JoinCaps2D from "./JoinCaps2D";
import KeyLight3D from "./KeyLight3D";
import Labels2D from "./Labels2D";
import Molecules3D from "./Molecules3D";
import Pdfs2D from "./Pdfs2D";
import { PdfPictures } from "./pdfPictures";
import Pictures2D from "./Pictures2D";
import Pluses2D from "./Pluses2D";
import Lobes2D from "./Lobes2D";
import PushArrows2D from "./PushArrows2D";
import Shapes2D from "./Shapes2D";
import Wedges2D from "./Wedges2D";
import "../../../../testing/slidesThere";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
vi.mock("../../../fonts/typefaces", async (actual) => ({ ...(await actual<object>()), useLabelFontUrl: () => "typeface-a.woff", useRunFontUrls: () => ({}), needsFallback: () => false }));
// (a line of words by itself - a PDF's name under it: nothing set, a mesh in its place)
vi.mock("@react-three/drei", async (actual) => ({ ...(await actual<object>()), Text: () => <mesh /> }));
vi.mock("./labelFade", async (actual) => ({ ...(await actual<object>()), fadeLetters: (t: { strength: (v: number) => void }, v: number) => t.strength(v) }));
// (the letters' batch: where each label is, and how strong)
const letters = vi.hoisted(() => ({ at: new Map<string, number>(), level: new Map<string, number>() }));
vi.mock("./textBatch", async () => {
  const THREE = await import("three");
  const real = await vi.importActual<typeof import("./textBatch")>("./textBatch");
  class TextBatch {
    readonly root = new THREE.Group();
    readonly held = new Map<string, unknown>();
    has(key: string, item: unknown) {
      return this.held.get(key) === item;
    }
    holds(key: string) {
      return this.held.has(key);
    }
    set(key: string, item: { x: number }, _: unknown, level: number) {
      this.held.set(key, item);
      letters.at.set(key, item.x);
      letters.level.set(key, level);
    }
    keepOnly(keep: ReadonlySet<string>) {
      for (const k of [...this.held.keys()]) if (!keep.has(k)) this.held.delete(k);
    }
    due(key: string) {
      return this.shown(key);
    }
    unseen() {
      return ![...this.held.keys()].some((key) => this.shown(key));
    }
    shown(key: string) {
      return this.held.has(key);
    }
    /** Its letters, each telling how strong it is made as the typeface comes in. */
    members() {
      return [...this.held.keys()].map((key) => ({ strength: (v: number) => void letters.level.set(key, v) }))[Symbol.iterator]();
    }
    fadeKey(key: string, level: number) {
      letters.level.set(key, level);
    }
    setting() {
      return false;
    }
    onSynced() {
      return () => undefined;
    }
    dispose() {}
  }
  return { ...real, TextBatch };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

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

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  letters.level.clear();
  letters.at.clear();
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
    /** Frames enough for what comes to have come. */
    frame: async () => {
      for (let k = 0; k < 40; k++) await act(async () => void state.advance((now += 17)));
    },
    again: () => act(async () => void root.render(what())),
  };
}

const L = 1.65;
const atom = (id: number, x: number, y: number, el = "C") => ({ id, x: x * L, y: y * L, el }) as Atom;
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}) => ({ id, a, b, order: 1, ...more }) as Bond;
/** 1-aminoethanol, wedged, by the ids from `n` on, `x` bonds along. */
const drawing = (n: number, x: number) => ({
  atoms: [atom(n, x, 0), atom(n + 1, x + 0.87, 0.5), atom(n + 2, x + 1.73, 0, "O"), atom(n + 3, x + 0.87, 1.5, "N")],
  bonds: [bond(n + 4, n, n + 1), bond(n + 5, n + 1, n + 2), bond(n + 6, n + 1, n + 3, { stereo: "up" })],
});

function pageOf(edit: (d: WorkspaceDocument) => object) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("page", (d) => ({ ...d, ...edit(d) }) as WorkspaceDocument);
  return { doc, store, away: talkAwayOf(store) };
}

/** The page's structures as its layers are given them. */
function laid(model: { atoms: Atom[]; bonds: Bond[] }): DrawnLayout {
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const atoms = model.atoms.map((a) => layoutAtomOf(a));
  const bonds = layoutBonds(model.bonds, new Map(atoms.map((a, i) => [a.id, i])));
  return { atoms, bonds, opts, laidAt: 20, layout: layoutByStructure(atoms, bonds, opts, 20, structureLayouts()) } as unknown as DrawnLayout;
}

describe("a structure not there in a talk", () => {
  const two = async () => {
    const [a, b] = [drawing(1, 0), drawing(11, 6)];
    const { doc, away } = pageOf(() => ({ model: { atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] }, nextId: 30 }));
    let layout = laid({ atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] });
    const s = await scene(() => (
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <Bonds2D />
            <Wedges2D />
            <JoinCaps2D />
            <Labels2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>
    ));
    /** How strongly the ink left of the middle of the page, and right of it, is drawn: every strength there is, of each kind. */
    const ink = () => {
      const middle = 4.4 * L;
      const out = { lines: [new Set<number>(), new Set<number>()], polys: [new Set<number>(), new Set<number>()], fills: [new Set<number>(), new Set<number>()], letters: [new Set<number>(), new Set<number>()] };
      const put = (sets: Set<number>[], x: number, v: number) => void sets[x < middle ? 0 : 1].add(v);
      s.scene.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isMesh) return;
        const g = mesh.geometry;
        const own = g.getAttribute("instanceStrength");
        const at = new THREE.Matrix4();
        if (own) for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, at);
          put(g.type === "CircleGeometry" ? out.fills : out.lines, at.elements[12], own.getX(i));
        }
        const color = g.getAttribute("color");
        if (color && !own) for (let v = 0; v < color.count; v++) put(out.polys, g.getAttribute("position").getX(v), color.getW(v));
      });
      for (const [key, level] of letters.level) put(out.letters, letters.at.get(key)!, level);
      return Object.fromEntries(Object.entries(out).map(([k, [l, r]]) => [k, [[...l], [...r]]]));
    };
    // (the other one first, now: each line, cap and letter is another's than the one in its place was)
    const otherwise = laid({ atoms: [...b.atoms, ...a.atoms], bonds: [...b.bonds, ...a.bonds] });
    return { ...s, away, ink, relaid: () => ((layout = otherwise), s.again()) };
  };
  const all = (l: number, r: number) => ({ lines: [[l], [r]], polys: [[l], [r]], fills: [[l], [r]], letters: [[l], [r]] });

  it("is not drawn, its lines, wedge, caps and letters alike, the other whole; and is as it was once there again", async () => {
    const { away, ink, frame } = await two();
    await frame();
    expect(ink()).toEqual(all(1, 1));
    away.put(["structure:1"]);
    expect(ink()).toEqual(all(0, 1));
    // (a frame of its own in between brings nothing back)
    await frame();
    expect(ink()).toEqual(all(0, 1));
    away.put(["structure:11"]);
    expect(ink()).toEqual(all(1, 0));
    away.put([]);
    expect(ink()).toEqual(all(1, 1));
  });

  it("stays away as the drawing is laid out again meanwhile", async () => {
    const { away, ink, frame, relaid } = await two();
    await frame();
    away.put(["structure:11"]);
    await relaid();
    expect(ink()).toEqual(all(1, 0));
    await frame();
    expect(ink()).toEqual(all(1, 0));
  });
});

describe("another thing not there in a talk", () => {
  const WATER = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 30, y: 0 } };
  const model = (() => {
    const [a, b] = [drawing(1, 0), drawing(11, 6)];
    return { atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] };
  })();
  const everything = async (shadowMap: object = {}) => {
    const { doc, store, away } = pageOf((d) => ({
      ...addMolecule3d(addMolecule3d(d, WATER), { ...WATER, at: { x: 40, y: 0 } }),
      model,
      nextId: 30,
      arrows: [1, 2].map((id) => ({ id, x: 10 * id, y: 10, angle: 0, length: 4 })),
      pluses: [1, 2].map((id) => ({ id, x: 10 * id, y: 20 })),
      cycles: [1, 2].map((id) => ({ id, x: 10 * id, y: 30, r: 3 })),
      shapes: [1, 2].map((id) => ({ id, kind: "rect", x0: 10 * id, y0: 40, x1: 10 * id + 4, y1: 44, fill: "#cfe3f7", stroke: "#2b6cb0" })),
      inks: [1, 2].map((id) => ({ id, pen: "pen", width: 2, color: "#c0392b", strokes: [{ points: [0, 1, 2, 3].flatMap((i) => [10 * id + i, 50, 0.5]) }] })),
      relations: [
        { id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 13 }] },
        { id: 2, kind: "link", ends: [{ atom: 3 }, { atom: 4 }] },
        { id: 3, kind: "orbital", ends: [{ atom: 14 }], shape: { form: "p" } },
        { id: 4, kind: "orbital", ends: [], at: { x: 60, y: 60 }, shape: { form: "s" } },
      ],
      captions: [1, 2].map((id) => ({ id, x: 10 * id, y: 60, text: `words ${id}` })),
      pictures: [1, 2].map((id) => ({ id, name: `${id}.png`, sha256: `${id}`.repeat(64), media: "image/png", px: [10, 10], x: 10 * id, y: 70, w: 4, h: 4 })),
      pdfs: [1, 2].map((id) => ({ id, name: `${id}.pdf`, sha256: `${id}`.repeat(64), pages: [[595, 842]], x: 10 * id, y: 80, page: 0, point: 0.01 })),
      slides: [{ id: 1, x: 0, y: 0, w: 32, h: 18, steps: [{ id: 1, motion: "in", things: [{ structure: 1 }], start: "click", seconds: 0.5 }] }],
    }));
    const drawn = laid(model);
    const s = await scene(
      () => (
        <EditorProvider tabId="t" document={doc}>
          <DrawnLayoutContext.Provider value={drawn}>
            <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
              <Arrows2D />
              <Pluses2D />
              <Cycles2D />
              <Shapes2D />
              <Inks2D />
              <PushArrows2D />
              <Lobes2D />
              <Captions2D />
              <Pictures2D />
              <PdfPictures>
                <Pdfs2D />
              </PdfPictures>
              <Molecules3D style={STYLE_3D} />
            </DrawnZoomContext.Provider>
          </DrawnLayoutContext.Provider>
        </EditorProvider>
      ),
      shadowMap,
    );
    await s.frame();
    const drawnNow = () => {
      const out = new Set<THREE.Object3D>();
      s.scene.traverseVisible((o) => void ((o as THREE.Mesh).isMesh && out.add(o)));
      return out;
    };
    return { ...s, doc, store, away, drawnNow };
  };
  /** What `then` leaves out of what `first` was. */
  const less = <T,>(first: Set<T>, then: Set<T>) => new Set([...first].filter((x) => !then.has(x)));

  it("is not drawn, and nothing else goes with it: arrows, +, cycles, shapes, handwriting, words, pictures, PDFs and molecules in 3D", async () => {
    const { away, drawnNow } = await everything();
    const whole = drawnNow();
    const taken = new Set<THREE.Object3D>();
    for (const kind of ["arrow", "plus", "cycle", "shape", "ink", "caption", "picture", "pdf", "molecule"])
      for (const id of [1, 2]) {
        away.put([`${kind}:${id}`]);
        const gone = less(whole, drawnNow());
        expect(gone.size, `${kind}:${id}`).toBeGreaterThan(0);
        // (no part of any other)
        for (const o of gone) expect(taken.has(o), `${kind}:${id}`).toBe(false);
        gone.forEach((o) => taken.add(o));
      }
    away.put([]);
    expect(drawnNow()).toEqual(whole);
  });

  it("is not drawn, once it is on the page, where it was away before it was put there", async () => {
    const { doc, away, drawnNow, frame } = await everything();
    const whole = drawnNow();
    away.put(["plus:3"]);
    await act(async () => doc.edit("a plus", (d) => ({ ...d, pluses: [...d.pluses, { id: 3, x: 30, y: 20 }] }) as WorkspaceDocument));
    await frame();
    expect(less(drawnNow(), whole).size).toBe(0);
    away.put([]);
    expect(less(drawnNow(), whole).size).toBeGreaterThan(0);
  });

  it("is not drawn, an arrow between atoms or an orbital, while it is away or a structure it stands on is - each by itself in a talk with steps", async () => {
    const { store, away, drawnNow, frame } = await everything();
    await act(async () => store.getState().present(0));
    await frame();
    const whole = drawnNow();
    const goes = (...keys: string[]) => {
      away.put(keys);
      return less(whole, drawnNow());
    };
    const first = goes("relation:1");
    const second = goes("relation:2");
    expect([first.size, second.size]).toEqual([1, 1]);
    expect(first).not.toEqual(second);
    // (an orbital on an atom of the second, and one free on the page)
    const [lobes, free] = [goes("relation:3"), goes("relation:4")];
    expect(lobes.size).toBeGreaterThan(0);
    expect(free.size).toBeGreaterThan(0);
    expect(less(free, lobes)).toEqual(free);
    // (the first joins the two structures, the second is the first one's own)
    expect(goes("structure:11")).toEqual(new Set([...first, ...lobes]));
    expect(goes("structure:1")).toEqual(new Set([...first, ...second]));
  });

  it("casts no shadow, a molecule: the light's are cast again as one goes or comes, and as nothing else does", async () => {
    const shadowMap = { needsUpdate: false };
    const { away } = await everything(shadowMap);
    const cast = (...keys: string[]) => {
      shadowMap.needsUpdate = false;
      away.put(keys);
      return shadowMap.needsUpdate;
    };
    expect([cast("molecule:1"), cast("molecule:1", "plus:1"), cast("molecule:2"), cast(), cast("arrow:1")]).toEqual([true, false, true, true, false]);
  });
});

describe("the light of a molecule drawn with no workspace", () => {
  it("shines as ever: there is no talk there", async () => {
    const s = await scene(() => <KeyLight3D intensity={1} shadows={1} />);
    let lights = 0;
    s.scene.traverse((o) => void ((o as THREE.DirectionalLight).isDirectionalLight && lights++));
    expect(lights).toBeGreaterThan(0);
  });
});
