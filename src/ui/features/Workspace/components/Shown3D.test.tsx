/**
 * A molecule in 3D shown and turned outside the page (./Shown3D): any molecule, by the preview's camera or the page's, drawn with the
 * pictures' one renderer - and no store reached by what it adds to the view it draws with. Drawn in a stand-in for a window's
 * canvases (src/test/fakeWebGL): what a pixel comes out as is not seen here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactNode } from "react";
import { createRoot, extend, type RootState } from "@react-three/fiber";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { FakeCanvas, FakeRenderer, FakeWindow } from "../../../../test/fakeWebGL";
import { reached, runsOn, shellOrStore, SRC } from "../../../../testing/importsReached";
import { measured } from "../../../../testing/timeouts";
import { framedAt } from "../../StyleEditor/framing";
import { SAMPLE_3D, SAMPLE_TURN } from "../../StyleEditor/sample3d";
import type { Molecule3D } from "../store/types";
import { coastFrame, coastFrom } from "../utils/coast";
import { ballSegmentsFor, pxPerWorld } from "../utils/largeDrawing";
import { solidOf } from "../utils/molecule3d";
import { boxFitted, EYE_HEIGHT } from "../utils/page";

/** What the canvas was last asked to be: it is made here with no page round it. */
type Asked = { children: ReactNode; gl: never; camera: never; orthographic?: boolean; style?: object; onCreated: (s: RootState) => void };
const canvas = vi.hoisted(() => ({ asked: null as unknown }));
vi.mock("@react-three/fiber", async (original) => ({ ...(await original<typeof import("@react-three/fiber")>()), Canvas: (props: unknown) => ((canvas.asked = props), null) }));
vi.mock("three", async (original) => ({ ...(await original<typeof import("three")>()), WebGLRenderer: (await import("../../../../test/fakeWebGL")).FakeRenderer }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// (as the canvas itself does)
extend(THREE as never);

let win: FakeWindow;
let Shown3D: (typeof import("./Shown3D"))["default"];
let Preview3D: (typeof import("../../StyleEditor/Preview3D"))["default"];
const mounted: (() => Promise<void>)[] = [];

beforeEach(async () => {
  win = new FakeWindow();
  // (and a canvas letters are drawn on, as far as the atoms' numbers write there)
  const write = () => undefined;
  const createElement = () => {
    const made = win.document.createElement();
    const of = made.getContext.bind(made);
    made.getContext = (type) => (type === "2d" ? Object.assign(of(type) as object, { clearRect: write, fillText: write, measureText: () => ({ actualBoundingBoxAscent: 1, actualBoundingBoxDescent: 0 }) }) : of(type));
    return made;
  };
  vi.stubGlobal("document", { createElement });
  vi.resetModules();
  Shown3D = (await import("./Shown3D")).default;
  Preview3D = (await import("../../StyleEditor/Preview3D")).default;
  // (once they are read: what they ask of a whole browser as they are, they go without)
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
  // (the frames are drawn by hand)
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Water, off the page's middle and lifted over it: not the preview's sample. */
const WATER: Molecule3D = {
  id: 7,
  atoms: [
    { el: "O", x: 0, y: 0.066, z: 0 },
    { el: "H", x: 0.757, y: -0.52, z: 0 },
    { el: "H", x: -0.757, y: -0.52, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  at: { x: 40, y: -25, z: 9 },
};
const SIZE = { width: 360, height: 300, top: 0, left: 0 };
/** The room kept round an orthographic view, a side. */
const ROOM = 4;

/** `make`'s molecule on a canvas of its own, `size` large. */
async function shown(make: () => ReactNode, size = SIZE) {
  const own = Object.assign(new FakeCanvas(win), {
    clientWidth: size.width,
    dataset: {} as { cursor?: string },
    setPointerCapture: () => undefined,
    getBoundingClientRect: () => ({ ...size, right: size.width, bottom: size.height }),
  });
  const around = createRoot(new FakeCanvas(win) as unknown as HTMLCanvasElement);
  const draw = (what: ReactNode) => act(async () => around.render(what));
  await act(async () => void (await around.configure({ gl: new FakeRenderer({ canvas: new FakeCanvas(new FakeWindow()) }) as never, size, frameloop: "never" })));
  await draw(make());
  const root = createRoot(own as unknown as HTMLCanvasElement);
  const asked = () => canvas.asked as Asked;
  let state!: RootState;
  const configure = (at: typeof size) =>
    root.configure({ gl: asked().gl, camera: asked().camera, orthographic: asked().orthographic, onCreated: (s) => ((state = s), asked().onCreated(s)), size: at, dpr: 2, frameloop: "never" });
  await act(async () => {
    await configure(size);
    root.render(asked().children);
  });
  let clock = 0;
  // (what is drawn placed for good, as the renderer itself does as it draws)
  const frame = (ms = 1000 / 60) =>
    act(async () => {
      state.advance((clock += ms / 1000));
      state.scene.updateMatrixWorld();
      state.camera.updateMatrixWorld();
    });
  await frame();
  mounted.push(async () => {
    await act(async () => void (root.unmount(), around.unmount()));
    await act(async () => new Promise((r) => setTimeout(r, 0)));
  });
  const press = (type: string, x: number, y: number, timeStamp: number) => {
    const e = new Event(type);
    for (const [k, v] of Object.entries({ clientX: x, clientY: y, button: 0, pointerId: 1, timeStamp })) Object.defineProperty(e, k, { value: v });
    own.dispatchEvent(e);
  };
  return {
    own,
    press,
    frame,
    asked,
    camera: () => state.camera,
    /** Drawn as `make` says now. */
    again: async (now: ReactNode) => {
      await draw(now);
      await act(async () => root.render(asked().children));
    },
    resize: (at: typeof size) => act(async () => void (await configure(at))),
    /** The atoms' balls as drawn, and how the molecule is turned. */
    balls: () => {
      let found: THREE.InstancedMesh | null = null;
      state.scene.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!found && mesh.isInstancedMesh && mesh.visible && mesh.geometry.type === "SphereGeometry") found = mesh;
      });
      return found! as THREE.InstancedMesh;
    },
  };
}
const turnOf = (o: THREE.Object3D) => (o.updateWorldMatrix(true, false), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(o.matrixWorld)));
const middleOf = (o: THREE.Object3D) => (o.updateWorldMatrix(true, false), new THREE.Vector3().setFromMatrixPosition(o.matrixWorld));
const flat = (look: "primary" | "secondary" = "primary", more: object = {}) => <Shown3D m={WATER} style={STYLE_3D} look={look} view={{ kind: "orthographic" }} {...more} />;
const fitFor = (look: "primary" | "secondary", size = SIZE) => {
  const reach = solidOf(WATER, STYLE_3D).reach[look];
  return (Math.min(size.width, size.height) - 2 * ROOM) / (2 * reach);
};

describe("a molecule shown by the page's kind of camera", () => {
  it("is seen from straight above by an orthographic camera, in the middle wherever it lies on a page, as large as fits however it is turned", async () => {
    const w = await shown(flat);
    const cam = w.camera() as THREE.OrthographicCamera;
    expect(cam.isOrthographicCamera).toBe(true);
    expect(cam.position.toArray()).toEqual([0, 0, EYE_HEIGHT]);
    expect(cam.zoom).toBeCloseTo(fitFor("primary"), 6);
    const at = middleOf(w.balls());
    expect([at.x, at.y]).toEqual([0, 0]);
  }, measured(1_900));

  it("comes to no more than the most it is given", async () => {
    const w = await shown(() => flat("primary", { view: { kind: "orthographic", mostZoom: 5 } }));
    expect((w.camera() as THREE.OrthographicCamera).zoom).toBe(5);
  });

  it("goes to another look's fit, not at once, and to another size's at once", async () => {
    const w = await shown(flat);
    const cam = w.camera() as THREE.OrthographicCamera;
    const [from, to] = [fitFor("primary"), fitFor("secondary")];
    expect(to).toBeLessThan(from);
    await w.again(flat("secondary"));
    await w.frame();
    expect(cam.zoom).toBeLessThan(from);
    expect(cam.zoom).toBeGreaterThan(to);
    for (let i = 0; i < 120; i++) await w.frame();
    expect(cam.zoom).toBeCloseTo(to, 6);
    const small = { ...SIZE, width: 120, height: 200 };
    await w.resize(small);
    await w.frame();
    expect(cam.zoom).toBeCloseTo(fitFor("secondary", small), 6);
  });

  it("gives its balls the segments of their size on the screen, not those of a pixel", async () => {
    const w = await shown(flat);
    const biggest = Math.max(...solidOf(WATER, STYLE_3D).radii.primary);
    const across = 2 * biggest * pxPerWorld(w.camera(), SIZE.height, 1) * 2;
    expect(ballSegmentsFor(across, STYLE_3D.ballSegments)).toBeGreaterThan(8);
    expect((w.balls().geometry as THREE.SphereGeometry).parameters.widthSegments).toBe(ballSegmentsFor(across, STYLE_3D.ballSegments));
  });

  it("is as large as it is told, or as what it is in", async () => {
    const told = await shown(() => flat("primary", { size: { width: 360, height: 300 } }));
    expect(told.asked().style).toEqual({ width: 360, height: 300 });
    const untold = await shown(flat);
    expect(untold.asked().style).toBeUndefined();
  });
});

describe("a molecule shown, turned by hand", () => {
  it("turns at the style's speed, and coasts as the style says once let go", async () => {
    const w = await shown(flat);
    expect(turnOf(w.balls()).angleTo(new THREE.Quaternion())).toBeCloseTo(0, 6);
    let now = 5000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    w.press("pointerdown", 100, 100, 5000);
    expect(w.own.dataset.cursor).toBe("turn");
    w.press("pointermove", 110, 100, 5016);
    expect(w.own.dataset.cursor).toBe("turning");
    await w.frame();
    // (turns too small for the view to go over to them eased: each drawn as it is)
    const perPx = STYLE_3D.turnPerHalfWidth / (SIZE.width / 2);
    const upright = new THREE.Vector3(0, 1, 0);
    expect(turnOf(w.balls()).angleTo(new THREE.Quaternion().setFromAxisAngle(upright, 10 * perPx))).toBeCloseTo(0, 5);
    now = 5020;
    w.press("pointerup", 110, 100, 5020);
    const coast = coastFrom(upright, (10 * perPx) / 0.016, 5016, 5020, 5020)!;
    now = 5036;
    await w.frame();
    const on = coastFrame(coast, 5036, STYLE_3D.turnDamping).angle;
    expect(on).toBeGreaterThan(0);
    expect(turnOf(w.balls()).angleTo(new THREE.Quaternion().setFromAxisAngle(upright, 10 * perPx + on))).toBeCloseTo(0, 5);
  });

  it("is clicked, not turned, by a press that goes nowhere", async () => {
    const onTap = vi.fn();
    const w = await shown(() => flat("primary", { onTap }));
    w.press("pointerdown", 100, 100, 0);
    w.press("pointermove", 102, 101, 10);
    w.press("pointerup", 102, 101, 20);
    await w.frame();
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(turnOf(w.balls()).angleTo(new THREE.Quaternion())).toBeCloseTo(0, 6);
  });

  it("turned by a press on it alone, is left as it is by one beside it", async () => {
    const w = await shown(() => flat("primary", { turnOn: "molecule" }));
    // (grown to its size, as it comes)
    for (let i = 0; i < 120; i++) await w.frame();
    const drag = (x: number, y: number, t: number) => (w.press("pointerdown", x, y, t), w.press("pointermove", x + 12, y, t + 16), w.press("pointerup", x + 12, y, t + 500));
    drag(3, 3, 1000);
    await w.frame();
    expect(turnOf(w.balls()).angleTo(new THREE.Quaternion())).toBeCloseTo(0, 6);
    // (its oxygen, where it is on the screen: ball 0)
    const at = new THREE.Matrix4();
    w.balls().getMatrixAt(0, at);
    const o = new THREE.Vector3().setFromMatrixPosition(at).applyMatrix4(w.balls().matrixWorld).project(w.camera());
    drag(((o.x + 1) / 2) * SIZE.width, ((1 - o.y) / 2) * SIZE.height, 3000);
    await w.frame();
    expect(turnOf(w.balls()).angleTo(new THREE.Quaternion())).toBeCloseTo((12 * STYLE_3D.turnPerHalfWidth) / (SIZE.width / 2), 5);
  });
});

describe("Settings' preview", () => {
  it("shows its sample as it is first turned, by its own camera as far off as fits, filling what it is in", async () => {
    const w = await shown(() => <Preview3D style={STYLE_3D} look="primary" />);
    const cam = w.camera() as THREE.PerspectiveCamera;
    const reach = solidOf(SAMPLE_3D, STYLE_3D).reach;
    expect([cam.isPerspectiveCamera, cam.fov, cam.near, cam.far]).toEqual([true, 30, 0.1, reach.secondary * 16]);
    expect(cam.position.toArray()).toEqual([0, 0, framedAt(reach.primary)]);
    expect(turnOf(w.balls()).angleTo(new THREE.Quaternion(...SAMPLE_TURN))).toBeCloseTo(0, 6);
    expect(w.asked().style).toBeUndefined();
  });

  it("shares its one renderer with every other molecule shown", async () => {
    const all = [await shown(() => <Preview3D style={STYLE_3D} look="primary" />), await shown(flat), await shown(flat)];
    for (const w of all) expect(w.own.holds).not.toBe("");
    expect(win.contexts).toHaveLength(1);
  });
});

describe("the page's fit", () => {
  it("is the zoom a box fits the room at, the tighter way, never past the most, and the box's middle", () => {
    const box = { x0: -10, y0: 0, x1: 30, y1: 10 };
    expect(boxFitted(box, { across: 400, down: 300 }, 100)).toEqual({ zoom: 10, cx: 10, cy: 5 });
    expect(boxFitted(box, { across: 4000, down: 300 }, 100)).toEqual({ zoom: 30, cx: 10, cy: 5 });
    expect(boxFitted(box, { across: 400, down: 300 }, 7).zoom).toBe(7);
  });
});

it("a molecule shown reaches no store and no shell by anything of its own: only by the view and the light it is drawn with", { timeout: measured(3_000) }, () => {
  const here = "ui/features/Workspace/components";
  const own = runsOn(readFileSync(join(SRC, here, "Shown3D.tsx"), "utf8")).filter((s) => s.startsWith("."));
  const drawnWith = ["./KeyLight3D", "./Molecule3DView"];
  expect(own).toEqual(expect.arrayContaining(drawnWith));
  const others = own.filter((s) => !drawnWith.includes(s));
  expect(others.length).toBeGreaterThan(5);
  for (const spec of others) {
    const { apart, lost } = reached(`${join(here, spec).split("\\").join("/")}.ts`, shellOrStore);
    expect(apart).toEqual([]);
    expect(lost).toEqual([]);
  }
});
