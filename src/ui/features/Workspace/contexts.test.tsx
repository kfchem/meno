/**
 * WebGL contexts over a long session (utils/sharedRenderer): however many
 * workspaces are opened, molecules copied and previews shown, a window holds
 * one for the pages and one for the pictures, and none is taken away; one
 * taken all the same is made again, and what it drew comes back as it was.
 * Drawn in a stand-in for a window (src/test/fakeWebGL) that takes the
 * context used longest ago as the system's web view does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useRef, type ReactNode, type RefObject } from "react";
import { createRoot, useFrame, type RootState } from "@react-three/fiber";
import { STYLE_3D } from "../../../lib/chem/style3d";
import { SAMPLE_3D, SAMPLE_TURN } from "../StyleEditor/sample3d";
import { FakeCanvas, FakeRenderer, FakeWindow } from "../../../test/fakeWebGL";
import { STILL_KEPT } from "./utils/pageRenderer";
import { measured } from "../../../testing/timeouts";

vi.mock("three", async (original) => ({ ...(await original<typeof import("three")>()), WebGLRenderer: (await import("../../../test/fakeWebGL")).FakeRenderer }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let win: FakeWindow;
/** The modules as a window starts with them: no renderer made yet. */
let pictures: typeof import("./utils/pictureRenderer");
let shared: typeof import("./utils/sharedRenderer");
let render3d: typeof import("./render3d");
let useCanvasSetup: (typeof import("./hooks/useCanvasSetup"))["useCanvasSetup"];
let KeyLight3D: (typeof import("./components/KeyLight3D"))["default"];

beforeEach(async () => {
  win = new FakeWindow();
  vi.stubGlobal("document", win.document);
  vi.resetModules();
  pictures = await import("./utils/pictureRenderer");
  shared = await import("./utils/sharedRenderer");
  render3d = await import("./render3d");
  useCanvasSetup = (await import("./hooks/useCanvasSetup")).useCanvasSetup;
  KeyLight3D = (await import("./components/KeyLight3D")).default;
});
const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
});

const onPage = (c: FakeCanvas) => c as unknown as HTMLCanvasElement;
const canvas = () => new FakeCanvas(win);
/** A scene that a renderer draws as the word `name`. */
const scene = (name: string) => Object.assign(new THREE.Scene(), { name });
const camera = new THREE.OrthographicCamera();
const SIZE = { width: 800, height: 600, top: 0, left: 0 };

/** A workspace: its own canvas, its page drawn as `name` - `on` it, where anything is - in front or not; `front` puts it there or behind - still seen there, or not. */
async function workspace(name: string, inFront = true, on: ReactNode = null) {
  const own = canvas();
  own.seen = inFront;
  let setup: ReturnType<typeof useCanvasSetup> | null = null;
  let state: RootState | null = null;
  const domRef: RefObject<HTMLCanvasElement | null> = { current: null };
  function Tab({ active }: { active: boolean }) {
    setup = useCanvasSetup(active, useRef(null), domRef);
    return null;
  }
  // (what the workspace's own part of the page is made in: a root of nothing)
  const around = createRoot(onPage(canvas()));
  await act(async () => {
    await around.configure({ gl: new FakeRenderer({ canvas: new FakeCanvas(new FakeWindow()) }) as never, size: SIZE, frameloop: "never" });
    around.render(<Tab active={inFront} />);
  });
  const root = createRoot(onPage(own));
  const frames: string[] = [];
  function Page() {
    useFrame(() => void frames.push(name));
    return on;
  }
  await act(async () => {
    await root.configure({ gl: setup!.gl, onCreated: (s) => ((state = s), setup!.onCreated(s)), size: SIZE, dpr: 2, frameloop: "never", orthographic: true });
    root.render(<Page />);
  });
  state!.scene.name = name;
  const w = {
    own,
    frames,
    gl: state!.gl,
    state: state! as RootState,
    /** The canvas seen in its place: the page's, laid over its own, or its own. */
    seen: () => (own.place ? own.place[own.place.length - 1] : own),
    front: async (on: boolean, seen = on) => {
      own.seen = seen;
      await act(async () => around.render(<Tab active={on} />));
    },
    close: async () => {
      await act(async () => void (root.unmount(), around.unmount()));
      await act(async () => new Promise((r) => setTimeout(r, 0)));
    },
  };
  mounted.push(w.close);
  return w;
}
/** A page drawn as `name`, on the page's canvas. */
const drawnAs = (name: string) => `${name} tone ${THREE.ACESFilmicToneMapping} clear 1`;

/** A picture of a molecule in 3D, as a copy makes it. */
const copied = () => render3d.rendered3d([{ ...SAMPLE_3D, turn: SAMPLE_TURN }], STYLE_3D, 20);
function preview() {
  const own = canvas();
  const gl = pictures.previewGl(onPage(own));
  gl.setPixelRatio(2);
  gl.setSize(120, 120);
  return { own, gl, draw: (name: string) => gl.render(scene(name), camera) };
}

describe("a window's WebGL contexts", () => {
  it("are taken away past sixteen, the one used longest ago first (the stand-in's own rule)", () => {
    const made = Array.from({ length: 17 }, () => new FakeRenderer());
    expect(made.map((r) => r.context.lost)).toEqual([true, ...Array<boolean>(16).fill(false)]);
  }, measured(1_200));

  it("are two for twenty workspaces, sixty copies and sixty previews, and none is taken away", async () => {
    const first = await workspace("page 0");
    for (let i = 1; i < 20; i++) {
      const w = await workspace(`page ${i}`);
      for (let k = 0; k < 3; k++) {
        expect(copied()?.whole).toBe(true);
        const p = preview();
        p.draw(`preview ${i}.${k}`);
        expect(p.own.holds).toContain(`preview ${i}.${k} `);
        p.gl.dispose();
        p.gl.forceContextLoss();
      }
      expect(w.seen().holds).not.toBe("");
      await w.front(false);
    }
    expect(win.contexts).toHaveLength(2);
    expect(win.live).toBe(2);
    await first.front(true);
    expect(first.seen().holds).toBe(drawnAs("page 0"));
  });

  it("are made in two places alone: no canvas of Meno's asks for one of its own", () => {
    const sources = import.meta.glob<string>("/src/**/*.{ts,tsx}", { eager: true, query: "?raw", import: "default" });
    const made = Object.entries(sources).filter(([path]) => !/\.test\.|\/src\/test\//.test(path));
    const where = (what: RegExp) => made.filter(([, text]) => what.test(text)).map(([path]) => path.split("/").pop());
    expect(where(/new THREE\.WebGLRenderer\(|new WebGLRenderer\(/)).toEqual(["pageRenderer.ts", "pictureRenderer.ts"]);
    expect(where(/getContext\(\s*["'](webgl|experimental)/)).toEqual(["letterSheet.ts"]);
    // (react-three-fiber makes one for each canvas not given its renderer)
    const canvases = made.flatMap(([, text]) => [...text.matchAll(/<Canvas\n[\s\S]*?\n\s*>\n/g)].map((m) => m[0]));
    expect(canvases).toHaveLength(2);
    for (const c of canvases) expect(c).toMatch(/\bgl=\{\w+\}/);
    expect(where(/<Canvas[ >]/)).toEqual([]);
  });
});

describe("the page's canvas", () => {
  it("goes to the workspace in front, its page drawn before the screen shows it; the one left keeps its picture", async () => {
    const a = await workspace("a");
    const b = await workspace("b", false);
    await a.front(true);
    a.state.advance(0);
    const pageCanvas = a.seen();
    expect(pageCanvas).not.toBe(a.own);
    expect(pageCanvas.holds).toBe(drawnAs("a"));
    // (the one left still seen, beneath the other)
    await a.front(false, true);
    await b.front(true);
    expect(b.seen()).toBe(pageCanvas);
    expect(pageCanvas.holds).toBe(drawnAs("b"));
    expect(a.seen()).toBe(a.own);
    expect(a.own.holds).toBe(drawnAs("a"));
    expect([a.own.width, a.own.height]).toEqual([1600, 1200]);
  });

  it("shows a page just made as empty and white until its first frame, never the page before it", async () => {
    await workspace("a");
    const b = await workspace("b");
    expect(b.seen().holds).toBe("empty #ffffff/1");
  });

  it("leaves no picture on a page not seen, and lets one go once it has faded out", async () => {
    const a = await workspace("a");
    await a.front(false);
    const b = await workspace("b");
    expect(a.own.holds).toBe("");
    vi.useFakeTimers();
    // (left for the other, seen beneath it as it fades out)
    await b.front(false, true);
    await a.front(true);
    expect(b.own.holds).toBe(drawnAs("b"));
    vi.advanceTimersByTime(200);
    expect(b.own.holds).toBe(drawnAs("b"));
    vi.advanceTimersByTime(5000);
    expect([b.own.width, b.own.height]).toEqual([1, 1]);
  });

  it("keeps the picture of one left for as long as it is not in front, where that is asked of it", async () => {
    const a = await workspace("a");
    await a.front(false);
    const b = await workspace("b");
    b.own.within.add(`[${STILL_KEPT}]`);
    vi.useFakeTimers();
    await b.front(false, true);
    await a.front(true);
    vi.advanceTimersByTime(60_000);
    expect(b.own.holds).toBe(drawnAs("b"));
    // (drawn anew as something on it changes, and at another size, the page in front there again after it)
    a.frames.length = 0;
    b.state.scene.name = "b, changed";
    b.gl.setSize(400, 300);
    expect([b.own.width, b.own.style.width]).toEqual([1600, "800px"]);
    b.state.advance(0);
    expect(b.own.holds).toBe(drawnAs("b, changed"));
    expect([b.own.width, b.own.height, b.own.style.width, b.own.style.left]).toEqual([800, 600, "400px", "50%"]);
    await Promise.resolve();
    expect([a.seen().holds, a.frames.length]).toEqual([drawnAs("a"), 1]);
    b.state.scene.name = "b";
    await a.front(false, true);
    await b.front(true);
    expect([b.own.width, b.own.height, b.own.style.width, b.own.style.left]).toEqual([1, 1, "400px", ""]);
  });

  it("draws nothing for a workspace behind, but for its pictures drawn into targets", async () => {
    const a = await workspace("a");
    const b = await workspace("b");
    b.state.advance(0);
    a.gl.render(scene("a behind"), camera);
    a.gl.clear();
    expect(b.seen().holds).toBe(drawnAs("b"));
    const target = {} as THREE.WebGLRenderTarget;
    a.gl.shadowMap.enabled = true;
    a.gl.shadowMap.autoUpdate = true;
    a.gl.setRenderTarget(target);
    a.gl.render(scene("a's sheet"), camera);
    a.gl.setRenderTarget(null);
    expect((win.contexts[0].canvas as unknown as { holds: string }).holds).toBe(drawnAs("b"));
    b.gl.render(scene("b again"), camera);
    expect(b.seen().holds).toBe(drawnAs("b again"));
  });

  it("is made another size as it is next drawn, not blank until then", async () => {
    const a = await workspace("a");
    a.state.advance(0);
    a.gl.setSize(500, 400);
    expect(a.own.style.width).toBe("500px");
    expect(a.seen().holds).toBe(drawnAs("a"));
    a.state.advance(0);
    expect([a.seen().width, a.seen().height, a.seen().style.width]).toEqual([1000, 800, "500px"]);
    expect(a.seen().holds).toBe(drawnAs("a"));
  });

  it("is let go of with the last workspace, and taken up by the next", async () => {
    const a = await workspace("a");
    const pageCanvas = a.seen();
    await a.close();
    expect(pageCanvas.place).toBeNull();
    expect(pageCanvas.width).toBe(1);
    const b = await workspace("b");
    expect(b.seen()).toBe(pageCanvas);
    expect(win.contexts).toHaveLength(1);
  });
});

describe("a context taken away", () => {
  it("is made again for the page: in its place, the same workspaces drawn again, their shadows cast anew", async () => {
    const a = await workspace("a");
    const b = await workspace("b");
    a.gl.shadowMap.needsUpdate = b.gl.shadowMap.needsUpdate = false;
    b.state.advance(0);
    const was = b.seen();
    const { gl, camera: seenBy, scene: drawn } = b.state;
    win.contexts[0].take();
    expect(b.seen()).not.toBe(was);
    expect(win.live).toBe(1);
    expect([a.gl.shadowMap.needsUpdate, b.gl.shadowMap.needsUpdate]).toEqual([true, true]);
    b.state.advance(0);
    expect(b.seen().holds).toBe(drawnAs("b"));
    // (nothing of the workspace made anew: its view, its scene and what it draws with the same)
    const now = b.state;
    expect([now.gl === gl, now.camera === seenBy, now.scene === drawn]).toEqual([true, true, true]);
    await a.front(true);
    expect(a.seen().holds).toBe(drawnAs("a"));
  });

  it("is tried for again until it can be had", async () => {
    const a = await workspace("a");
    vi.useFakeTimers();
    win.refusing = true;
    win.contexts[0].take();
    vi.advanceTimersByTime(3000);
    a.state.advance(0);
    expect(a.seen().holds).toBe("");
    win.refusing = false;
    vi.advanceTimersByTime(8000);
    a.state.advance(0);
    expect(a.seen().holds).toBe(drawnAs("a"));
  });

  it("not heard of yet, is made again as a workspace comes to the front", async () => {
    const a = await workspace("a");
    const b = await workspace("b");
    win.contexts[0].take(true);
    await a.front(true);
    expect(a.seen().holds).toBe(drawnAs("a"));
    void b;
  });

  it("tells those whose pictures only the graphics card held", async () => {
    const a = await workspace("a");
    const view = shared.viewOf(a.gl)!;
    const heard = vi.fn();
    const stop = view.onRenewed(heard);
    win.contexts[0].take();
    expect([heard.mock.calls.length, view.renewals]).toEqual([1, 1]);
    stop();
    win.contexts[1].take();
    expect([heard.mock.calls.length, view.renewals]).toEqual([1, 2]);
  });

  it("while a picture is drawn: the picture is drawn again, whole", async () => {
    copied();
    const drew = vi.spyOn(FakeRenderer.prototype, "render");
    let taken = false;
    drew.mockImplementationOnce(function (this: FakeRenderer) {
      taken = true;
      this.context.take(true);
    });
    const made = copied();
    expect(taken).toBe(true);
    expect(made?.whole).toBe(true);
    expect((made!.canvas as unknown as FakeCanvas).holds).not.toBe("");
    expect(win.contexts).toHaveLength(2);
    drew.mockRestore();
  });
});

describe("what is drawn with the pictures' renderer", () => {
  it("is each its own: size, colours and shadows, whoever drew in between", () => {
    const p = preview();
    const picture = pictures.pictureGl();
    const g = picture.gl;
    p.gl.toneMapping = THREE.ACESFilmicToneMapping;
    p.gl.setClearColor(0xff0000, 0.5);
    p.gl.shadowMap.enabled = true;
    p.gl.shadowMap.autoUpdate = false;
    p.gl.shadowMap.needsUpdate = true;
    g.setSize(1000, 700, false);
    g.render(scene("picture"), camera);
    const real = win.contexts[0].canvas;
    expect([real.width, real.height, real.holds]).toEqual([1000, 700, `picture tone ${THREE.NoToneMapping} clear 0`]);
    // (its shadow still to be cast: the picture's drawing did not take it)
    expect(p.gl.shadowMap.needsUpdate).toBe(true);
    p.draw("preview");
    expect(p.gl.shadowMap.needsUpdate).toBe(false);
    expect(win.contexts[0].casts).toEqual(["preview"]);
    expect(p.own.holds).toBe(`preview tone ${THREE.ACESFilmicToneMapping} clear 0.5`);
    expect([p.own.width, p.own.height]).toEqual([240, 240]);
    // (the canvas left as large as the picture has it: the preview in a corner of it)
    expect([real.width, real.height]).toEqual([1000, 700]);
    g.render(scene("picture"), camera);
    expect(real.holds).toBe(`picture tone ${THREE.NoToneMapping} clear 0`);
    expect(g.getSize(new THREE.Vector2()).toArray()).toEqual([1000, 700]);
    expect(p.gl.getClearColor(new THREE.Color()).getHex()).toBe(0xff0000);
    picture.done();
  });

  it("draws a preview in its corner alone, and a picture after it on all of the canvas", () => {
    const made: FakeRenderer[] = [];
    const drew = vi.spyOn(FakeRenderer.prototype, "render").mockImplementation(function (this: FakeRenderer) {
      made.push(this);
      const own = this as unknown as { viewport: number[]; scissor: number[]; scissored: boolean };
      this.drewIn = { viewport: own.viewport, scissor: own.scissored ? own.scissor : null };
    });
    const { gl } = pictures.pictureGl();
    gl.setSize(1000, 700, false);
    gl.render(scene("picture"), camera);
    preview().draw("preview");
    expect(made[0].drewIn).toEqual({ viewport: [0, 0, 240, 240], scissor: [0, 0, 240, 240] });
    gl.render(scene("picture"), camera);
    expect(made[0].drewIn).toEqual({ viewport: [0, 0, 1000, 700], scissor: null });
    drew.mockRestore();
  });

  it("is one large picture after another, in the order asked for, a failed one holding up none; the canvas small once all are drawn", async () => {
    const said: string[] = [];
    const slow = (name: string, ms: number, fails = false) =>
      pictures.inPictureTurn(async () => {
        said.push(`${name} begun`);
        await new Promise((r) => setTimeout(r, ms));
        const { gl, done } = pictures.pictureGl();
        gl.setSize(500, 500, false);
        gl.render(scene(name), camera);
        done();
        said.push(`${name} done`);
        if (fails) throw new Error(name);
        return name;
      });
    const all = await Promise.allSettled([slow("one", 20), slow("two", 5, true), slow("three", 1)]);
    expect(said).toEqual(["one begun", "one done", "two begun", "two done", "three begun", "three done"]);
    expect(all.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    expect(win.contexts).toHaveLength(1);
    expect(win.contexts[0].canvas.width).toBe(1);
  });

  it("is drawn in the upper left corner of a canvas held open, which is made no other size by a smaller picture, nor once all are drawn - until it is let go of", async () => {
    const shut = pictures.picturesHeldOpen(1400);
    const real = win.contexts[0].canvas;
    const sizes: number[][] = [];
    const drew = vi.spyOn(FakeRenderer.prototype, "setDrawingBufferSize");
    let drewIn: FakeRenderer["drewIn"] = null;
    const render = vi.spyOn(FakeRenderer.prototype, "render").mockImplementation(function (this: FakeRenderer) {
      const own = this as unknown as { viewport: number[]; scissor: number[]; scissored: boolean };
      drewIn = { viewport: own.viewport, scissor: own.scissored ? own.scissor : null };
    });
    const picture = (w: number, h: number) =>
      pictures.inPictureTurn(async () => {
        const { gl, done } = pictures.pictureGl();
        gl.setSize(w, h, false);
        gl.render(scene("picture"), camera);
        done();
        sizes.push([real.width, real.height]);
      });
    await picture(500, 300);
    // (from the bottom up, as the graphics card counts: the canvas's first rows)
    expect(drewIn).toEqual({ viewport: [0, 1100, 500, 300], scissor: [0, 1100, 500, 300] });
    await picture(900, 200);
    expect(drew).not.toHaveBeenCalled();
    // (a larger one: as much larger as it needs)
    await picture(1600, 200);
    expect(drewIn).toEqual({ viewport: [0, 1200, 1600, 200], scissor: [0, 1200, 1600, 200] });
    expect(sizes).toEqual([[1400, 1400], [1400, 1400], [1600, 1400]]);
    render.mockRestore();
    drew.mockRestore();
    shut();
    shut();
    expect(real.width).toBe(1);
    const again = pictures.picturesHeldOpen(10);
    again();
    expect(real.width).toBe(1);
  });

  it("draws nothing of a copy no longer wanted by the time its turn comes", async () => {
    const { solidsDrawnInSteps } = render3d;
    const { pictureMarks } = await import("./utils/molecule3d");
    const m = { ...SAMPLE_3D, turn: SAMPLE_TURN };
    const layout = { zoom: 20, solids: pictureMarks(m, STYLE_3D) };
    await solidsDrawnInSteps([m], layout, STYLE_3D, 96);
    const before = win.canvases;
    await solidsDrawnInSteps([m], layout, STYLE_3D, 96);
    const forOne = win.canvases - before;
    let wanted = true;
    const first = solidsDrawnInSteps([m], layout, STYLE_3D, 96);
    const second = solidsDrawnInSteps([m], layout, STYLE_3D, 96, undefined, () => !wanted);
    const third = solidsDrawnInSteps([m], layout, STYLE_3D, 96);
    wanted = false;
    expect(await second).toBeNull();
    expect((await first)?.canvas.width).toBeGreaterThan(10);
    expect((await third)?.canvas.width).toBeGreaterThan(10);
    expect(win.canvases - before).toBe(3 * forOne);
    expect(win.contexts).toHaveLength(1);
  });
});

describe("the shadows' map on the pages", () => {
  const lit = () => <KeyLight3D intensity={1} shadows={1} />;
  const maps = () => win.contexts[0].shadowMaps.size;

  it("is one for every workspace open, not one for each, and is given back with the last", async () => {
    const all = [];
    for (let i = 0; i < 12; i++) {
      for (const w of all) await w.front(false);
      all.push(await workspace(`page ${i}`, true, lit()));
      all[i].state.advance(i);
    }
    expect(maps()).toBe(1);
    for (const w of all.slice(1)) await w.close();
    expect(maps()).toBe(1);
    await all[0].front(true);
    expect(maps()).toBe(1);
    await all[0].close();
    expect(maps()).toBe(0);
    // (and is made again for the next)
    const next = await workspace("next", true, lit());
    next.state.advance(1);
    expect(maps()).toBe(1);
  });

  it("holds the shadows of the page in front: cast there as it comes, before it is seen, and no more while it stays", async () => {
    const a = await workspace("a", true, lit());
    a.state.advance(1);
    await a.front(false);
    const b = await workspace("b", true, lit());
    b.state.advance(1);
    const { casts } = win.contexts[0];
    expect(casts[casts.length - 1]).toBe("b");
    await b.front(false);
    await a.front(true);
    expect(casts[casts.length - 1]).toBe("a");
    const many = casts.length;
    a.state.advance(2);
    a.state.advance(3);
    expect(casts.length).toBe(many);
  });

  it("is not a picture's or a preview's: a light there keeps a map of its own, and gives it back", async () => {
    const page = await workspace("page", true, lit());
    page.state.advance(1);
    const { gl } = preview();
    const own = canvas();
    const root = createRoot(onPage(own));
    let state: RootState | null = null;
    await act(async () => {
      await root.configure({ gl, onCreated: (s) => void (state = s), size: SIZE, frameloop: "never", orthographic: true });
      root.render(lit());
    });
    state!.advance(1);
    expect(win.contexts.map((c) => c.shadowMaps.size)).toEqual([1, 1]);
    await act(async () => void root.unmount());
    await act(async () => new Promise((r) => setTimeout(r, 0)));
    expect(win.contexts.map((c) => c.shadowMaps.size)).toEqual([1, 0]);
  });
});
