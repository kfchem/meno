/**
 * A molecule's frames chip, drawn with no workspace around it: Settings'
 * 3D preview and its style cards draw a molecule alone, outside any
 * workspace's store - the chip is drawn there all the same, and asks
 * nothing of a store (0.1.23: the 3D section stopped, "useEditorStore must
 * be used within EditorProvider").
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "@react-three/fiber";
import { renderToString } from "react-dom/server";
import { useFramesChip } from "./useFramesChip";
import { EditorProvider } from "../store";
import { createWorkspaceDocument } from "../document";
import { pagePx } from "../pageGl/units";
import { framesChipAt } from "../utils/molecule3d";

// (the page's hits, which ask the canvas where the pointer is: none here - drawn as on the server, no canvas)
vi.mock("../pageGl/PageHits", async (real) => ({ ...(await real<object>()), useHitAt: () => () => null }));

function Chip({ seen }: { seen: () => void }) {
  useFramesChip({ chipKey: "m1", id: 1, facts: { count: 3, frame: 0, energies: [-1, -1.1, -1.2] }, frame: 0, open: false, onFrame: () => {} });
  seen();
  return null;
}

describe("a molecule's frames chip", () => {
  it("is drawn with no workspace around it - Settings' 3D preview - asking nothing of a store", () => {
    let seen = 0;
    expect(() => renderToString(<Chip seen={() => seen++} />)).not.toThrow();
    expect(seen).toBe(1);
  });

  it("is drawn in a workspace as ever", () => {
    let seen = 0;
    renderToString(
      <EditorProvider tabId="t" document={createWorkspaceDocument()}>
        <Chip seen={() => seen++} />
      </EditorProvider>,
    );
    expect(seen).toBe(1);
  });
});

describe("a chip opened near the lower edge of what is in view", () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each([undefined, -0.4])("rises as it opens by the room it has then, keeps by its molecule as the view moves, and hangs as ever once shut - a set's foot under it: %s", async (setFoot) => {
    // (frames as long after each other as an opening takes; the presses and keys of a window)
    const heard = new Map<string, (e: unknown) => void>();
    let t = performance.now();
    const frames: ((t: number) => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => frames.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("window", { addEventListener: (k: string, f: (e: unknown) => void) => heard.set(k, f), removeEventListener: () => {}, setTimeout: () => 0, clearTimeout: () => {} });
    const none = () => undefined;
    const gl = { render: none, getPixelRatio: () => 1, setPixelRatio: none, setSize: none, domElement: {}, shadowMap: {}, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
    const root = createRoot({ style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement);
    await act(async () => root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true }));
    let chip!: ReturnType<typeof useFramesChip>;
    const One = () => {
      chip = useFramesChip({ chipKey: "m1", id: 1, facts: { count: 3, frame: 0, energies: [-1, -1.1, -1.2] }, frame: 0, open: false, onFrame: () => {}, setFoot });
      return null;
    };
    await act(async () => void root.render(<One />));
    const settle = async () => {
      for (let i = 0; i < 40 && frames.length; i++) await act(async () => void ((t += 50), frames.splice(0).forEach((f) => f(t))));
    };
    // (its molecule's lowest point at the page's 0; opened, it goes from there to under its set, where it is in one)
    const goes = framesChipAt(0, setFoot);
    if (setFoot != null) expect(goes).toBeLessThan(setFoot);
    /** Where its foot is, hung at `y`, with `under` of the page in view below where it goes: from there. */
    const foot = (under: number, y = goes) => chip.draw({ x: 0, y }, { zoom: 100, dpr: 1, seen: { x0: -9, x1: 9, y0: goes - under, y1: 9 } }).box.y0 - goes;
    await settle();
    const shut = foot(0.6);
    await act(async () => chip.on.down?.("m1", "chip", {} as never));
    foot(0.6, 0);
    await settle();
    const low = foot(0.6);
    expect(low).toBeGreaterThan(-0.6);
    // (the view moved: the chip where it opened, by its molecule)
    expect(foot(5)).toBe(low);
    // (what goes under it on the page follows it up)
    const { box } = chip.draw({ x: 0, y: goes }, { zoom: 100, dpr: 1, seen: null });
    await act(async () => void root.render(<One />));
    expect(chip.heightPx).toBeLessThan((box.y1 - box.y0) / pagePx(1));
    // (shut, and opened again with room for it: hung as ever)
    await act(async () => heard.get("keydown")!({ key: "Escape", preventDefault: none }));
    await settle();
    expect(foot(5)).toBeCloseTo(shut, 9);
    await act(async () => chip.on.down?.("m1", "chip", {} as never));
    foot(5, 0);
    await settle();
    expect(foot(5)).toBeLessThan(low);
    await act(async () => void root.unmount());
  });
});

describe("a chip hidden from its menu", () => {
  afterEach(() => vi.unstubAllGlobals());
  /** A chip hidden or not, in use, and what it is then: drawn with no canvas, its first frame come. */
  const shownAs = async (facts: Parameters<typeof useFramesChip>[0]["facts"]) => {
    let t = performance.now();
    const frames: ((t: number) => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => frames.push(f));
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {}, setTimeout: () => 0, clearTimeout: () => {} });
    const none = () => undefined;
    const gl = { render: none, getPixelRatio: () => 1, setPixelRatio: none, setSize: none, domElement: {}, shadowMap: {}, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
    const root = createRoot({ style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement);
    await act(async () => root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true }));
    let chip!: ReturnType<typeof useFramesChip>;
    const One = ({ hidden }: { hidden: boolean }) => {
      chip = useFramesChip({ chipKey: "m1", id: 1, hidden, facts, frame: 0, open: true, onFrame: () => {} });
      return null;
    };
    return {
      render: (hidden: boolean) => act(async () => void root.render(<One hidden={hidden} />)),
      step: () => act(async () => void ((t += 50), frames.splice(0).forEach((f) => f(t)))),
      now: () => chip,
      end: () => act(async () => void root.unmount()),
    };
  };

  it.each([
    ["a set's", { count: 3, frame: 0, energies: [-1, -1.1, -1.2] }, "whole"],
    ["a single geometry's", { count: 1, frame: 0, title: "aspirin" }, "going"],
  ] as const)("%s is not drawn, though its molecule is pointed at and it is itself; it goes and comes eased, and shut", async (_, facts, eased) => {
    const c = await shownAs(facts as never);
    await c.render(false);
    for (let i = 0; i < 20; i++) await c.step();
    await act(async () => {
      c.now().on.hover?.("m1", "chip", true);
      c.now().on.down?.("m1", "chip", {} as never);
    });
    for (let i = 0; i < 20; i++) await c.step();
    expect(c.now().drawn).toBe(true);
    await c.render(true);
    expect([c.now().drawn, c.now().eased]).toEqual([false, eased]);
    for (let i = 0; i < 20; i++) await c.step();
    expect([c.now().drawn, c.now().zoomed]).toEqual([false, false]);
    await c.render(false);
    expect([c.now().drawn, c.now().zoomed, c.now().eased]).toEqual([true, false, eased]);
    await c.end();
  });
});
